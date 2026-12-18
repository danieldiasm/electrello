import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { EventEmitter } from 'events'
import ffmpegStaticPath from 'ffmpeg-static'

const JPEG_SOI = Buffer.from([0xff, 0xd8])
const JPEG_EOI = Buffer.from([0xff, 0xd9])
const MAX_STDIN_BACKLOG_BYTES = 512 * 1024
const MAX_STDOUT_BUFFER_BYTES = 2 * 1024 * 1024
const MAX_PRE_SPS_PACKETS = 50

function resolveFfmpegPath(): string {
  if (ffmpegStaticPath) {
    return ffmpegStaticPath.replace('app.asar', 'app.asar.unpacked')
  }
  return 'ffmpeg'
}

/**
 * Finds the start index of an Annex-B H.264 SPS NAL unit (type 7) preceded by
 * a 3-byte (00 00 01) or 4-byte (00 00 00 01) start code.
 */
function findSpsOffset(packet: Buffer): number {
  for (let i = 0; i < packet.length - 3; i += 1) {
    if (packet[i] === 0 && packet[i + 1] === 0 && packet[i + 2] === 1) {
      const nalType = packet[i + 3] & 0x1f
      if (nalType === 7) {
        return i > 0 && packet[i - 1] === 0 ? i - 1 : i
      }
    }
  }
  return -1
}

/**
 * Decodes a raw Annex-B H.264 stream (Ryze Tello UDP :11111) into discrete
 * JPEG frames using `ffmpeg-static` configured for low-latency FPV playback.
 *
 * Emits:
 *  - 'frame' (jpeg: Buffer)
 *  - 'log'   (message: string)
 */
export class H264Decoder extends EventEmitter {
  private proc: ChildProcessWithoutNullStreams | null = null
  private stdoutBuffer: Buffer = Buffer.alloc(0)
  private running = false
  private syncedToSps = false
  private preSpsPackets = 0
  private emittedFirstFrame = false

  start(): void {
    if (this.running) return

    const binary = resolveFfmpegPath()
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-flags',
      'low_delay',
      '-err_detect',
      'ignore_err',
      '-thread_type',
      'slice',
      '-probesize',
      '16384',
      '-analyzeduration',
      '0',
      '-f',
      'h264',
      '-i',
      'pipe:0',
      '-fps_mode',
      'passthrough',
      '-f',
      'mjpeg',
      '-q:v',
      '5',
      '-flush_packets',
      '1',
      '-an',
      'pipe:1'
    ]

    const proc = spawn(binary, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    })

    this.proc = proc
    this.stdoutBuffer = Buffer.alloc(0)
    this.running = true
    this.syncedToSps = false
    this.preSpsPackets = 0
    this.emittedFirstFrame = false

    proc.stdin.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code !== 'EPIPE' && err.code !== 'EOF' && this.running) {
        this.emit('log', `H.264 decoder stdin error: ${err.message}`)
      }
    })

    proc.stdout.on('data', (chunk: Buffer) => {
      this.handleStdoutChunk(chunk)
    })

    proc.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim()
      if (text) {
        this.emit('log', `ffmpeg: ${text}`)
      }
    })

    proc.on('error', (err) => {
      this.emit('log', `Failed to start H.264 decoder (${binary}): ${err.message}`)
      this.stop()
    })

    proc.on('exit', (code, signal) => {
      if (this.proc === proc) {
        this.proc = null
        this.running = false
        this.stdoutBuffer = Buffer.alloc(0)
        if (code !== null && code !== 0 && signal === null) {
          this.emit('log', `H.264 decoder exited with code ${code}.`)
        }
      }
    })
  }

  pushPacket(packet: Buffer): void {
    const proc = this.proc
    if (!this.running || !proc || !proc.stdin.writable || proc.stdin.destroyed) {
      return
    }
    if (proc.stdin.writableLength > MAX_STDIN_BACKLOG_BYTES) {
      return
    }

    if (!this.syncedToSps) {
      const spsOffset = findSpsOffset(packet)
      if (spsOffset >= 0) {
        this.syncedToSps = true
        proc.stdin.write(spsOffset > 0 ? packet.subarray(spsOffset) : packet)
        return
      }
      this.preSpsPackets += 1
      if (this.preSpsPackets < MAX_PRE_SPS_PACKETS) {
        return
      }
      this.syncedToSps = true
    }

    proc.stdin.write(packet)
  }

  stop(): void {
    this.running = false
    this.syncedToSps = false
    this.preSpsPackets = 0
    this.emittedFirstFrame = false
    this.stdoutBuffer = Buffer.alloc(0)

    const proc = this.proc
    this.proc = null
    if (!proc) return

    try {
      if (!proc.stdin.destroyed) {
        proc.stdin.end()
      }
    } catch {
      // Ignore shutdown stream errors.
    }

    try {
      proc.kill('SIGTERM')
    } catch {
      // Ignore already exited process.
    }

    const forceKillTimer = setTimeout(() => {
      if (proc.exitCode === null && !proc.killed) {
        try {
          proc.kill('SIGKILL')
        } catch {
          // Ignore.
        }
      }
    }, 1000)
    forceKillTimer.unref()
  }

  private handleStdoutChunk(chunk: Buffer): void {
    if (!this.running) return

    this.stdoutBuffer =
      this.stdoutBuffer.length === 0
        ? chunk
        : Buffer.concat([this.stdoutBuffer, chunk])

    if (this.stdoutBuffer.length > MAX_STDOUT_BUFFER_BYTES) {
      const lastSoi = this.stdoutBuffer.lastIndexOf(JPEG_SOI)
      this.stdoutBuffer =
        lastSoi >= 0
          ? Buffer.from(this.stdoutBuffer.subarray(lastSoi))
          : Buffer.alloc(0)
    }

    let latestFrame: Buffer | null = null
    let searchFrom = 0

    while (searchFrom < this.stdoutBuffer.length) {
      const soi = this.stdoutBuffer.indexOf(JPEG_SOI, searchFrom)
      if (soi === -1) {
        // Retain the final byte in case 0xFF sits right on the chunk boundary.
        searchFrom = Math.max(0, this.stdoutBuffer.length - 1)
        break
      }

      const eoi = this.stdoutBuffer.indexOf(JPEG_EOI, soi + 2)
      if (eoi === -1) {
        // Incomplete JPEG starting at `soi`; wait for more stdout bytes.
        searchFrom = soi
        break
      }

      latestFrame = Buffer.from(this.stdoutBuffer.subarray(soi, eoi + 2))
      searchFrom = eoi + 2
    }

    if (searchFrom > 0) {
      this.stdoutBuffer =
        searchFrom >= this.stdoutBuffer.length
          ? Buffer.alloc(0)
          : Buffer.from(this.stdoutBuffer.subarray(searchFrom))
    }

    if (latestFrame) {
      if (!this.emittedFirstFrame) {
        this.emittedFirstFrame = true
        this.emit('log', 'Live H.264 video stream locked and decoding.')
      }
      this.emit('frame', latestFrame)
    }
  }
}

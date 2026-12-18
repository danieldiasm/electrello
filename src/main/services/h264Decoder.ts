import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { EventEmitter } from 'events'
import ffmpegStaticPath from 'ffmpeg-static'
import type { VideoResolution } from '@shared/types'

const JPEG_SOI = Buffer.from([0xff, 0xd8])
const JPEG_EOI = Buffer.from([0xff, 0xd9])
const H264_AUD = Buffer.from([0x00, 0x00, 0x00, 0x01, 0x09, 0xf0])

const TELLO_UDP_CHUNK_SIZE = 1460
const MAX_FRAME_ASSEMBLY_BYTES = 256 * 1024
const MAX_STDIN_BACKLOG_BYTES = 512 * 1024
const MAX_STDOUT_BUFFER_BYTES = 2 * 1024 * 1024
const MAX_PRE_SPS_FRAMES = 45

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

function buildVideoFilter(resolution: VideoResolution): string {
  switch (resolution) {
    case '640x480':
      return 'scale=640:480,format=yuvj420p'
    case '480x360':
      return 'scale=480:360,format=yuvj420p'
    case '960x720':
    default:
      return 'format=yuvj420p'
  }
}

/**
 * Decodes Ryze Tello's raw Annex-B H.264 UDP stream (port 11111) into discrete
 * JPEG frames using `ffmpeg-static`.
 *
 * Reassembles Tello's 1460-byte UDP datagrams into complete access units,
 * appends an H.264 AUD delimiter to force immediate picture flush, and
 * extracts only the newest complete JPEG frame per chunk to prevent lag.
 */
export class H264Decoder extends EventEmitter {
  private proc: ChildProcessWithoutNullStreams | null = null
  private stdoutBuffer: Buffer = Buffer.alloc(0)
  private frameChunks: Buffer[] = []
  private frameBytes = 0
  private running = false
  private syncedToSps = false
  private preSpsFrames = 0
  private emittedFirstFrame = false
  private resolution: VideoResolution = '960x720'

  start(resolution: VideoResolution = this.resolution): void {
    this.resolution = resolution
    if (this.running) return

    const binary = resolveFfmpegPath()
    const args = [
      '-hide_banner',
      '-loglevel',
      'fatal',
      '-flags',
      'low_delay',
      '-err_detect',
      'ignore_err',
      '-threads',
      '1',
      '-probesize',
      '131072',
      '-analyzeduration',
      '500000',
      '-f',
      'h264',
      '-i',
      'pipe:0',
      '-fps_mode',
      'passthrough',
      '-vf',
      buildVideoFilter(this.resolution),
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
    this.frameChunks = []
    this.frameBytes = 0
    this.running = true
    this.syncedToSps = false
    this.preSpsFrames = 0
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

  restart(resolution: VideoResolution = this.resolution): void {
    this.stop()
    this.start(resolution)
  }

  pushPacket(packet: Buffer): void {
    if (!this.running || !this.proc) return

    this.frameChunks.push(packet)
    this.frameBytes += packet.length

    // Ryze Tello splits each H.264 frame into 1460-byte UDP packets ending
    // with a packet shorter than 1460 bytes. Flush when frame completes or cap hits.
    if (
      packet.length < TELLO_UDP_CHUNK_SIZE ||
      this.frameBytes >= MAX_FRAME_ASSEMBLY_BYTES
    ) {
      const completeFrame =
        this.frameChunks.length === 1
          ? this.frameChunks[0]
          : Buffer.concat(this.frameChunks, this.frameBytes)
      this.frameChunks = []
      this.frameBytes = 0
      this.writeFrameToFfmpeg(completeFrame)
    }
  }

  stop(): void {
    this.running = false
    this.syncedToSps = false
    this.preSpsFrames = 0
    this.emittedFirstFrame = false
    this.stdoutBuffer = Buffer.alloc(0)
    this.frameChunks = []
    this.frameBytes = 0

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

  private writeFrameToFfmpeg(frame: Buffer): void {
    const proc = this.proc
    if (!this.running || !proc || !proc.stdin.writable || proc.stdin.destroyed) {
      return
    }

    const spsOffset = findSpsOffset(frame)

    if (!this.syncedToSps) {
      if (spsOffset >= 0) {
        this.syncedToSps = true
        const aligned = spsOffset > 0 ? frame.subarray(spsOffset) : frame
        proc.stdin.write(Buffer.concat([aligned, H264_AUD]))
        return
      }
      this.preSpsFrames += 1
      if (this.preSpsFrames < MAX_PRE_SPS_FRAMES) {
        return
      }
      this.syncedToSps = true
    }

    // If stdin is backed up, drop non-keyframe P-frames rather than buffering lag.
    if (
      spsOffset < 0 &&
      proc.stdin.writableLength > MAX_STDIN_BACKLOG_BYTES
    ) {
      return
    }

    proc.stdin.write(Buffer.concat([frame, H264_AUD]))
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
        searchFrom = Math.max(0, this.stdoutBuffer.length - 1)
        break
      }

      const eoi = this.stdoutBuffer.indexOf(JPEG_EOI, soi + 2)
      if (eoi === -1) {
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

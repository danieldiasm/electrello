import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { EventEmitter } from 'events'
import fs from 'fs'
import os from 'os'
import path from 'path'
import ffmpegStaticPath from 'ffmpeg-static'

const MAX_RECORDER_BACKLOG_BYTES = 2 * 1024 * 1024

function resolveFfmpegPath(): string {
  if (ffmpegStaticPath) {
    return ffmpegStaticPath.replace('app.asar', 'app.asar.unpacked')
  }
  return 'ffmpeg'
}

function escapeDrawtextPath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/:/g, '\\:')
}

function findMonospaceFont(): string | null {
  const candidates =
    process.platform === 'win32'
      ? [
          'C:/Windows/Fonts/consolab.ttf',
          'C:/Windows/Fonts/courbd.ttf',
          'C:/Windows/Fonts/lucon.ttf',
          'C:/Windows/Fonts/consola.ttf'
        ]
      : process.platform === 'darwin'
        ? [
            '/System/Library/Fonts/Menlo.ttc',
            '/System/Library/Fonts/Courier.dfont',
            '/Library/Fonts/Courier New Bold.ttf'
          ]
        : [
            '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf',
            '/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf',
            '/usr/share/fonts/truetype/freefont/FreeMonoBold.ttf'
          ]

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate
    }
  }
  return null
}

function buildQuartzOsdFilter(osdFilePath: string, reload: boolean): string {
  const fontPath = findMonospaceFont()
  const fontOpt = fontPath
    ? `fontfile='${escapeDrawtextPath(fontPath)}':`
    : ''
  // Classic 90s camera quartz-orange date/telemetry stamp (#ff7b1a)
  return (
    `drawtext=${fontOpt}` +
    `textfile='${escapeDrawtextPath(osdFilePath)}':` +
    `expansion=none:${reload ? 'reload=1:' : ''}` +
    `fontcolor=0xff7b1a@0.95:` +
    `fontsize=h/26:line_spacing=6:` +
    `shadowcolor=0x381000@0.95:shadowx=2:shadowy=2:` +
    `x=18:y=h-th-16`
  )
}

/**
 * Burns the 90s quartz-orange telemetry & date/time stamp onto a single JPEG
 * buffer using `ffmpeg-static`. Falls back cleanly to the original JPEG on error.
 */
export function burnOsdOnJpeg(
  jpeg: Buffer,
  telemetryText: string
): Promise<Buffer> {
  return new Promise((resolve) => {
    const osdFile = path.join(
      os.tmpdir(),
      `electrello-photo-osd-${Date.now()}-${process.pid}.txt`
    )
    const cleanup = (): void => {
      try {
        fs.unlinkSync(osdFile)
      } catch {
        // Ignore cleanup errors.
      }
    }

    try {
      fs.writeFileSync(osdFile, telemetryText, 'utf8')
    } catch {
      resolve(jpeg)
      return
    }

    const binary = resolveFfmpegPath()
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'mjpeg',
      '-i',
      'pipe:0',
      '-vf',
      buildQuartzOsdFilter(osdFile, false),
      '-frames:v',
      '1',
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-q:v',
      '2',
      'pipe:1'
    ]

    const proc = spawn(binary, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    })

    const outChunks: Buffer[] = []
    let settled = false
    const finish = (result: Buffer): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      cleanup()
      resolve(result)
    }

    const timer = setTimeout(() => {
      try {
        proc.kill('SIGKILL')
      } catch {
        // Ignore.
      }
      finish(jpeg)
    }, 3000)
    timer.unref()

    proc.stdout.on('data', (chunk: Buffer) => outChunks.push(chunk))
    proc.stdin.on('error', () => {
      // Ignore EPIPE on early exit.
    })
    proc.on('error', () => finish(jpeg))
    proc.on('exit', (code) => {
      if (code === 0 && outChunks.length > 0) {
        finish(Buffer.concat(outChunks))
      } else {
        finish(jpeg)
      }
    })

    proc.stdin.end(jpeg)
  })
}

export interface VideoRecorderStartOptions {
  burnTelemetry?: boolean
  initialTelemetryText?: string
}

/**
 * Records incoming decoded JPEG frames to a real-time H.264 MP4 file using
 * `ffmpeg-static`. Uses wall-clock timestamps so playback stays at 1.0x speed
 * even if wireless FPS fluctuates, and optionally burns a 90s quartz-orange
 * telemetry & date/time stamp directly into the MP4 via `drawtext`.
 */
export class VideoRecorder extends EventEmitter {
  private proc: ChildProcessWithoutNullStreams | null = null
  private outputPath: string | null = null
  private osdTextPath: string | null = null
  private lastOsdText = ''
  private active = false
  private frameCount = 0

  isRecording(): boolean {
    return this.active
  }

  getOutputPath(): string | null {
    return this.outputPath
  }

  start(outputPath: string, options: VideoRecorderStartOptions = {}): void {
    if (this.active) return

    const binary = resolveFfmpegPath()
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-use_wallclock_as_timestamps',
      '1',
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-i',
      'pipe:0'
    ]

    if (options.burnTelemetry) {
      const osdFile = path.join(
        os.tmpdir(),
        `electrello-osd-${Date.now()}-${process.pid}.txt`
      )
      const initialText = options.initialTelemetryText ?? ''
      try {
        fs.writeFileSync(osdFile, initialText, 'utf8')
        this.osdTextPath = osdFile
        this.lastOsdText = initialText
        args.push('-vf', buildQuartzOsdFilter(osdFile, true))
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        this.emit('log', `Could not initialize recording OSD overlay: ${msg}`)
      }
    }

    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      '-fps_mode',
      'vfr',
      '-movflags',
      '+faststart',
      '-y',
      outputPath
    )

    const proc = spawn(binary, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    })

    this.proc = proc
    this.outputPath = outputPath
    this.active = true
    this.frameCount = 0

    proc.stdin.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code !== 'EPIPE' && err.code !== 'EOF' && this.active) {
        this.emit('log', `Recorder stdin error: ${err.message}`)
      }
    })

    proc.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim()
      if (text) {
        this.emit('log', `recorder: ${text}`)
      }
    })

    proc.on('error', (err) => {
      this.emit('log', `Failed to start video recorder: ${err.message}`)
      this.active = false
      this.proc = null
      this.cleanupOsdFile()
    })

    proc.on('exit', () => {
      if (this.proc === proc) {
        this.proc = null
        this.active = false
      }
    })
  }

  updateTelemetryText(text: string): void {
    if (!this.active || !this.osdTextPath || text === this.lastOsdText) {
      return
    }
    this.lastOsdText = text
    try {
      fs.writeFileSync(this.osdTextPath, text, 'utf8')
    } catch {
      // Ignore transient file read/write contention while ffmpeg reloads.
    }
  }

  pushFrame(jpegFrame: Buffer): void {
    const proc = this.proc
    if (!this.active || !proc || !proc.stdin.writable || proc.stdin.destroyed) {
      return
    }
    if (proc.stdin.writableLength > MAX_RECORDER_BACKLOG_BYTES) {
      return
    }
    this.frameCount += 1
    proc.stdin.write(jpegFrame)
  }

  stop(): Promise<{ path: string | null; frames: number }> {
    const proc = this.proc
    const savedPath = this.outputPath
    const frames = this.frameCount

    this.active = false
    this.proc = null
    this.outputPath = null
    this.frameCount = 0

    if (!proc) {
      this.cleanupOsdFile()
      return Promise.resolve({ path: savedPath, frames })
    }

    return new Promise((resolve) => {
      let settled = false
      const finish = (): void => {
        if (settled) return
        settled = true
        clearTimeout(killTimer)
        this.cleanupOsdFile()
        resolve({ path: savedPath, frames })
      }

      proc.once('exit', finish)
      proc.once('error', finish)

      try {
        if (!proc.stdin.destroyed) {
          proc.stdin.end()
        }
      } catch {
        // Ignore stream shutdown errors.
      }

      const killTimer = setTimeout(() => {
        try {
          proc.kill('SIGKILL')
        } catch {
          // Ignore.
        }
        finish()
      }, 4000)
      killTimer.unref()
    })
  }

  private cleanupOsdFile(): void {
    const file = this.osdTextPath
    this.osdTextPath = null
    this.lastOsdText = ''
    if (!file) return
    try {
      fs.unlinkSync(file)
    } catch {
      // Ignore if already removed.
    }
  }
}

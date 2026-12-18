import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { EventEmitter } from 'events'
import ffmpegStaticPath from 'ffmpeg-static'

const MAX_RECORDER_BACKLOG_BYTES = 2 * 1024 * 1024

function resolveFfmpegPath(): string {
  if (ffmpegStaticPath) {
    return ffmpegStaticPath.replace('app.asar', 'app.asar.unpacked')
  }
  return 'ffmpeg'
}

/**
 * Records incoming decoded JPEG frames to a real-time H.264 MP4 file using
 * `ffmpeg-static`. Uses wall-clock timestamps so playback stays at 1.0x speed
 * even if wireless FPS fluctuates.
 */
export class VideoRecorder extends EventEmitter {
  private proc: ChildProcessWithoutNullStreams | null = null
  private outputPath: string | null = null
  private active = false
  private frameCount = 0

  isRecording(): boolean {
    return this.active
  }

  getOutputPath(): string | null {
    return this.outputPath
  }

  start(outputPath: string): void {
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
      'pipe:0',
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
    ]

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
    })

    proc.on('exit', () => {
      if (this.proc === proc) {
        this.proc = null
        this.active = false
      }
    })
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
      return Promise.resolve({ path: savedPath, frames })
    }

    return new Promise((resolve) => {
      let settled = false
      const finish = (): void => {
        if (settled) return
        settled = true
        clearTimeout(killTimer)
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
}

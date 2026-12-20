import dgram from 'dgram'
import { EventEmitter } from 'events'
import { promises as fs } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import type {
  CommandResult,
  RcControlInput,
  TelloCommand,
  TelloMode,
  TelloState,
  TelloTelemetry,
  VideoResolution
} from '@shared/types'
import { H264Decoder } from './h264Decoder'
import { burnOsdOnJpeg, VideoRecorder } from './videoRecorder'

const DEFAULT_TELLO_HOST = '192.168.10.1'
const DEFAULT_COMMAND_PORT = 8889
const DEFAULT_STATE_PORT = 8890
const DEFAULT_VIDEO_PORT = 11111

const CONNECT_TIMEOUT_MS = 4000
const COMMAND_TIMEOUT_MS = 7000
const KEEPALIVE_INTERVAL_MS = 10000
const STATE_EMIT_MIN_INTERVAL_MS = 65
const SIM_TICK_MS = 100

const EMPTY_TELEMETRY: TelloTelemetry = {
  battery: null,
  heightCm: null,
  tempC: null,
  flightTimeSec: null,
  pitch: 0,
  roll: 0,
  yaw: 0,
  accelG: null
}

const ZERO_RC: RcControlInput = {
  leftRight: 0,
  forwardBackward: 0,
  upDown: 0,
  yaw: 0
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function clampRc(value: number): number {
  return clamp(Math.round(value), -100, 100)
}

function formatMediaTimestamp(): string {
  const now = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

function formatRecordingOsdStamp(telemetry: TelloTelemetry): string {
  const now = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  const yy = String(now.getFullYear()).slice(-2)
  const dateStamp = `'${yy} ${pad(now.getMonth() + 1)} ${pad(now.getDate())}  ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`

  const bat = telemetry.battery != null ? `${telemetry.battery}%` : '--%'
  const alt =
    telemetry.heightCm != null
      ? `${(telemetry.heightCm / 100).toFixed(1)}M`
      : '---M'
  const tmp = telemetry.tempC != null ? `${telemetry.tempC}C` : '--C'
  const hdg = String(((Math.round(telemetry.yaw) % 360) + 360) % 360).padStart(
    3,
    '0'
  )
  const p = `${telemetry.pitch >= 0 ? '+' : ''}${Math.round(telemetry.pitch)}`
  const r = `${telemetry.roll >= 0 ? '+' : ''}${Math.round(telemetry.roll)}`

  return `BAT ${bat}  ALT ${alt}  TMP ${tmp}  HDG ${hdg}  P${p} R${r}\n${dateStamp}`
}

function wrapAngle180(deg: number): number {
  let wrapped = ((deg + 180) % 360 + 360) % 360 - 180
  if (wrapped === -180) wrapped = 180
  return wrapped
}

/**
 * Parses a Ryze Tello UDP state packet from port 8890:
 * `pitch:0;roll:0;yaw:0;vgx:0;vgy:0;vgz:0;templ:60;temph:62;tof:10;h:0;bat:85;baro:123.45;time:0;...`
 */
function parseTelloStatePacket(
  raw: string,
  prev: TelloTelemetry
): TelloTelemetry {
  const fields: Record<string, number> = {}
  for (const token of raw.trim().split(';')) {
    if (!token) continue
    const sep = token.indexOf(':')
    if (sep <= 0) continue
    const key = token.slice(0, sep).trim()
    const num = Number(token.slice(sep + 1).trim())
    if (!Number.isNaN(num)) {
      fields[key] = num
    }
  }

  let tempC = prev.tempC
  if (fields.templ !== undefined && fields.temph !== undefined) {
    tempC = Math.round((fields.templ + fields.temph) / 2)
  } else if (fields.temph !== undefined) {
    tempC = Math.round(fields.temph)
  } else if (fields.templ !== undefined) {
    tempC = Math.round(fields.templ)
  }

  let accelG = prev.accelG
  if (
    fields.agx !== undefined &&
    fields.agy !== undefined &&
    fields.agz !== undefined
  ) {
    const magG = Math.hypot(fields.agx, fields.agy, fields.agz) / 1000
    accelG = Math.round(magG * 100) / 100
  }

  return {
    battery: fields.bat !== undefined ? Math.round(fields.bat) : prev.battery,
    heightCm: fields.h !== undefined ? Math.round(fields.h) : prev.heightCm,
    tempC,
    flightTimeSec:
      fields.time !== undefined ? Math.round(fields.time) : prev.flightTimeSec,
    pitch: fields.pitch !== undefined ? fields.pitch : prev.pitch,
    roll: fields.roll !== undefined ? fields.roll : prev.roll,
    yaw: fields.yaw !== undefined ? fields.yaw : prev.yaw,
    accelG
  }
}

function bindUdpSocket(
  socket: dgram.Socket,
  port: number,
  address: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (err: Error): void => {
      socket.off('listening', onListening)
      reject(err)
    }
    const onListening = (): void => {
      socket.off('error', onError)
      resolve()
    }
    socket.once('error', onError)
    socket.once('listening', onListening)
    socket.bind({ port, address })
  })
}

function closeSocketQuietly(socket: dgram.Socket | null): void {
  if (!socket) return
  try {
    socket.removeAllListeners()
    socket.close()
  } catch {
    // Ignore already-closed sockets.
  }
}

interface PendingCommand {
  command: string
  resolve: (response: string) => void
  reject: (err: Error) => void
  timer: NodeJS.Timeout
}

/**
 * Communicates with a Ryze Tello drone over UDP (Live Mode) or runs a
 * self-contained 10 Hz physics/telemetry simulator (Simulation Mode).
 */
export class TelloService extends EventEmitter {
  private state: TelloState = {
    mode: 'live',
    status: 'disconnected',
    host: DEFAULT_TELLO_HOST,
    commandPort: DEFAULT_COMMAND_PORT,
    statePort: DEFAULT_STATE_PORT,
    videoPort: DEFAULT_VIDEO_PORT,
    localAddress: null,
    interfaceName: null,
    streaming: false,
    videoResolution: '960x720',
    recording: false,
    recordTelemetryOverlay: true,
    photoTelemetryOverlay: true,
    videoPacketsPerSec: 0,
    videoFps: 0,
    inAir: false,
    telemetry: { ...EMPTY_TELEMETRY },
    lastError: null
  }

  // Live UDP resources
  private commandSocket: dgram.Socket | null = null
  private stateSocket: dgram.Socket | null = null
  private videoSocket: dgram.Socket | null = null
  private videoDecoder: H264Decoder | null = null
  private videoRecorder: VideoRecorder | null = null
  private recorderOsdTimer: NodeJS.Timeout | null = null
  private lastVideoFrame: Buffer | null = null
  private pendingCommand: PendingCommand | null = null
  private keepaliveTimer: NodeJS.Timeout | null = null
  private videoStatsTimer: NodeJS.Timeout | null = null
  private videoPacketsInWindow = 0
  private videoFramesInWindow = 0
  private videoStallSeconds = 0
  private videoDrySeconds = 0
  private lastActivityMs = 0
  private lastStateEmitMs = 0

  // Simulation resources
  private simTimer: NodeJS.Timeout | null = null
  private simRc: RcControlInput = { ...ZERO_RC }
  private simTargetHeightCm = 0
  private simLanding = false
  private simBatteryFloat = 95
  private simTempFloat = 41
  private simFlightTimeFloat = 0
  private simImpactTicks = 0

  getState(): TelloState {
    return {
      ...this.state,
      telemetry: { ...this.state.telemetry }
    }
  }

  async setMode(mode: TelloMode): Promise<TelloState> {
    if (this.state.mode === mode) {
      return this.getState()
    }

    if (this.state.status !== 'disconnected') {
      await this.disconnect()
    }

    this.setState({
      mode,
      status: 'disconnected',
      streaming: false,
      recording: false,
      videoPacketsPerSec: 0,
      videoFps: 0,
      inAir: false,
      telemetry: { ...EMPTY_TELEMETRY },
      lastError: null
    })

    this.emitLog(
      mode === 'live'
        ? 'Switched to Live Mode (real Ryze Tello UDP sockets).'
        : 'Switched to Simulation Mode (virtual Tello telemetry & flight loop).'
    )

    return this.getState()
  }

  setInterface(
    localAddress: string | null,
    interfaceName: string | null = null
  ): TelloState {
    this.setState({
      localAddress,
      interfaceName
    })
    this.emitLog(
      localAddress
        ? `Selected Tello network adapter: ${interfaceName ?? 'Custom'} (${localAddress})`
        : 'Selected Tello network adapter: Auto (OS default routing)'
    )
    return this.getState()
  }

  async setVideoResolution(resolution: VideoResolution): Promise<TelloState> {
    if (this.state.videoResolution === resolution) {
      return this.getState()
    }

    if (this.state.recording) {
      await this.stopRecording()
    }

    this.setState({ videoResolution: resolution })
    this.emitLog(`Video output resolution set to ${resolution}.`)

    if (this.state.mode === 'live' && this.state.streaming && this.videoDecoder) {
      this.videoDecoder.restart(resolution)
    }

    return this.getState()
  }

  setRecordTelemetryOverlay(enabled: boolean): TelloState {
    if (this.state.recordTelemetryOverlay === enabled) {
      return this.getState()
    }
    this.setState({ recordTelemetryOverlay: enabled })
    this.emitLog(
      enabled
        ? 'Recording telemetry OSD burn-in enabled (quartz orange).'
        : 'Recording telemetry OSD burn-in disabled.'
    )
    return this.getState()
  }

  setPhotoTelemetryOverlay(enabled: boolean): TelloState {
    if (this.state.photoTelemetryOverlay === enabled) {
      return this.getState()
    }
    this.setState({ photoTelemetryOverlay: enabled })
    this.emitLog(
      enabled
        ? 'Photo telemetry OSD burn-in enabled (quartz orange).'
        : 'Photo telemetry OSD burn-in disabled.'
    )
    return this.getState()
  }

  async startRecording(): Promise<CommandResult> {
    if (this.state.recording) {
      return { ok: true, message: 'Recording already active.' }
    }
    if (this.state.status !== 'connected' || !this.state.streaming) {
      const message = 'Start the video stream before recording.'
      this.emitLog(message)
      return { ok: false, message }
    }
    if (this.state.mode !== 'live') {
      const message = 'MP4 video recording is available in Live mode.'
      this.emitLog(message)
      return { ok: false, message }
    }

    try {
      const dir = join(app.getPath('videos'), 'Electrello')
      await fs.mkdir(dir, { recursive: true })
      const outputPath = join(
        dir,
        `electrello-${formatMediaTimestamp()}-${this.state.videoResolution}.mp4`
      )

      const burnTelemetry = this.state.recordTelemetryOverlay
      const recorder = new VideoRecorder()
      recorder.on('log', (msg: string) => this.emitLog(msg))
      recorder.start(outputPath, {
        burnTelemetry,
        initialTelemetryText: burnTelemetry
          ? formatRecordingOsdStamp(this.state.telemetry)
          : undefined
      })
      this.videoRecorder = recorder

      if (burnTelemetry) {
        if (this.recorderOsdTimer) clearInterval(this.recorderOsdTimer)
        this.recorderOsdTimer = setInterval(() => {
          this.videoRecorder?.updateTelemetryText(
            formatRecordingOsdStamp(this.state.telemetry)
          )
        }, 250)
      }

      if (this.lastVideoFrame) {
        recorder.pushFrame(this.lastVideoFrame)
      }

      this.setState({ recording: true })
      this.emitLog(
        `Recording started${burnTelemetry ? ' (with telemetry OSD)' : ''} -> ${outputPath}`
      )
      return { ok: true, message: `Recording to ${outputPath}` }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.emitLog(`Failed to start recording: ${message}`)
      return { ok: false, message }
    }
  }

  async stopRecording(): Promise<CommandResult> {
    if (this.recorderOsdTimer) {
      clearInterval(this.recorderOsdTimer)
      this.recorderOsdTimer = null
    }
    const recorder = this.videoRecorder
    this.videoRecorder = null

    if (!recorder) {
      if (this.state.recording) {
        this.setState({ recording: false })
      }
      return { ok: true, message: 'Not recording.' }
    }

    this.setState({ recording: false })
    const { path: savedPath, frames } = await recorder.stop()
    recorder.removeAllListeners()

    if (savedPath) {
      const message = `Saved recording (${frames} frames): ${savedPath}`
      this.emitLog(message)
      return { ok: true, message }
    }

    return { ok: true, message: 'Recording stopped.' }
  }

  async takePhoto(fallbackJpeg?: Uint8Array): Promise<CommandResult> {
    const jpeg =
      this.state.mode === 'live'
        ? this.lastVideoFrame
        : fallbackJpeg
          ? Buffer.from(fallbackJpeg)
          : null

    if (!jpeg || jpeg.length === 0) {
      const message =
        'No video frame available yet — start the video feed before taking a photo.'
      this.emitLog(message)
      return { ok: false, message }
    }

    try {
      const dir = join(app.getPath('pictures'), 'Electrello')
      await fs.mkdir(dir, { recursive: true })
      const outputPath = join(
        dir,
        `electrello-${formatMediaTimestamp()}.jpg`
      )
      const outputBytes = this.state.photoTelemetryOverlay
        ? await burnOsdOnJpeg(jpeg, formatRecordingOsdStamp(this.state.telemetry))
        : jpeg
      await fs.writeFile(outputPath, outputBytes)
      const message = `Photo saved${this.state.photoTelemetryOverlay ? ' (with OSD)' : ''}: ${outputPath}`
      this.emitLog(message)
      return { ok: true, message }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.emitLog(`Failed to save photo: ${message}`)
      return { ok: false, message }
    }
  }

  async connect(): Promise<CommandResult> {
    if (this.state.status === 'connected') {
      return { ok: true, message: 'Already connected.' }
    }
    if (this.state.status === 'connecting') {
      return { ok: false, message: 'Connection already in progress.' }
    }

    if (this.state.mode === 'simulation') {
      return this.connectSimulation()
    }

    return this.connectLive()
  }

  async disconnect(): Promise<CommandResult> {
    const wasConnected = this.state.status !== 'disconnected'
    const wasLive = this.state.mode === 'live'

    if (this.state.recording) {
      await this.stopRecording()
    }

    if (wasLive && this.state.status === 'connected' && this.state.streaming) {
      // Best-effort streamoff before closing sockets.
      this.sendRawUdp('streamoff')
    }

    this.teardownLive()
    this.teardownSimulation()

    this.setState({
      status: 'disconnected',
      streaming: false,
      recording: false,
      videoPacketsPerSec: 0,
      videoFps: 0,
      inAir: false,
      telemetry: { ...EMPTY_TELEMETRY },
      lastError: null
    })

    if (wasConnected) {
      this.emitLog(
        wasLive ? 'Disconnected from Ryze Tello.' : 'Simulation stopped.'
      )
    }

    return { ok: true, message: 'Disconnected.' }
  }

  async sendCommand(command: TelloCommand): Promise<CommandResult> {
    if (this.state.status !== 'connected') {
      const message = `Ignored "${command}": Tello is not connected.`
      this.emitLog(message)
      return { ok: false, message }
    }

    if (this.state.mode === 'simulation') {
      return this.handleSimulationCommand(command)
    }

    return this.handleLiveCommand(command)
  }

  async sendRc(input: RcControlInput): Promise<CommandResult> {
    if (this.state.status !== 'connected') {
      return { ok: false, message: 'Tello is not connected.' }
    }

    const rc: RcControlInput = {
      leftRight: clampRc(input.leftRight),
      forwardBackward: clampRc(input.forwardBackward),
      upDown: clampRc(input.upDown),
      yaw: clampRc(input.yaw)
    }

    if (this.state.mode === 'simulation') {
      this.simRc = rc
      return {
        ok: true,
        message: `[sim] rc ${rc.leftRight} ${rc.forwardBackward} ${rc.upDown} ${rc.yaw}`
      }
    }

    const packet = `rc ${rc.leftRight} ${rc.forwardBackward} ${rc.upDown} ${rc.yaw}`
    this.sendRawUdp(packet)
    return { ok: true, message: packet }
  }

  dispose(): void {
    this.teardownLive()
    this.teardownSimulation()
    this.removeAllListeners()
  }

  // ===========================================================================
  // Live UDP Implementation
  // ===========================================================================

  private async connectLive(): Promise<CommandResult> {
    const bindAddress = this.state.localAddress ?? '0.0.0.0'
    const bindLabel = this.state.localAddress
      ? `${this.state.interfaceName ?? 'NIC'} (${this.state.localAddress})`
      : 'auto routing (0.0.0.0)'

    this.setState({
      status: 'connecting',
      lastError: null,
      telemetry: { ...EMPTY_TELEMETRY },
      streaming: false,
      videoPacketsPerSec: 0,
      videoFps: 0,
      inAir: false
    })
    this.emitLog(
      `Connecting to Tello at ${this.state.host}:${this.state.commandPort} via ${bindLabel}...`
    )

    try {
      const cmdSock = dgram.createSocket({ type: 'udp4', reuseAddr: true })
      this.commandSocket = cmdSock

      try {
        await bindUdpSocket(cmdSock, this.state.commandPort, bindAddress)
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code
        if (code === 'EADDRINUSE') {
          await bindUdpSocket(cmdSock, 0, bindAddress)
        } else {
          throw err
        }
      }

      cmdSock.on('message', (msg) => {
        const text = msg.toString('utf8').trim()
        if (this.pendingCommand) {
          const pending = this.pendingCommand
          this.pendingCommand = null
          clearTimeout(pending.timer)
          pending.resolve(text)
        }
      })

      cmdSock.on('error', (err) => {
        this.emitLog(`Command UDP socket error: ${err.message}`)
      })

      const reply = await this.sendUdpCommandWithResponse(
        'command',
        CONNECT_TIMEOUT_MS
      )

      if (reply.toLowerCase() !== 'ok') {
        throw new Error(`Unexpected Tello handshake reply: "${reply}"`)
      }

      await this.startStateListener(bindAddress)
      this.startKeepalive()

      this.setState({
        status: 'connected',
        lastError: null
      })
      this.emitLog(
        `Connected to Ryze Tello (${this.state.host}:${this.state.commandPort}) — SDK mode active.`
      )
      return { ok: true, message: 'Connected to Ryze Tello.' }
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err)
      const friendly = rawMessage.includes('Timed out')
        ? `No response from Tello at ${this.state.host}:${this.state.commandPort} via ${bindLabel}. Make sure the drone is powered on and Wi-Fi is connected.`
        : `Connection failed (${bindLabel}): ${rawMessage}`

      this.teardownLive()
      this.setState({
        status: 'error',
        streaming: false,
        videoPacketsPerSec: 0,
        videoFps: 0,
        inAir: false,
        lastError: friendly
      })
      this.emitLog(friendly)
      return { ok: false, message: friendly }
    }
  }

  private async startStateListener(bindAddress: string): Promise<void> {
    const stateSock = dgram.createSocket({ type: 'udp4', reuseAddr: true })
    this.stateSocket = stateSock

    try {
      await bindUdpSocket(stateSock, this.state.statePort, bindAddress)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.emitLog(
        `Warning: could not bind telemetry port ${this.state.statePort} (${message}).`
      )
      closeSocketQuietly(stateSock)
      this.stateSocket = null
      return
    }

    stateSock.on('message', (msg) => {
      const parsed = parseTelloStatePacket(
        msg.toString('utf8'),
        this.state.telemetry
      )
      this.state.telemetry = parsed
      this.state.inAir = (parsed.heightCm ?? 0) > 10

      const now = Date.now()
      if (now - this.lastStateEmitMs >= STATE_EMIT_MIN_INTERVAL_MS) {
        this.lastStateEmitMs = now
        this.emit('state-changed', this.getState())
      }
    })

    stateSock.on('error', (err) => {
      this.emitLog(`Telemetry UDP socket error: ${err.message}`)
    })
  }

  private async startVideoListener(): Promise<void> {
    if (this.videoSocket) return
    const bindAddress = this.state.localAddress ?? '0.0.0.0'
    const sock = dgram.createSocket({
      type: 'udp4',
      reuseAddr: true,
      recvBufferSize: 2 * 1024 * 1024
    })
    this.videoSocket = sock
    this.videoPacketsInWindow = 0
    this.videoFramesInWindow = 0
    this.videoStallSeconds = 0
    this.videoDrySeconds = 0

    try {
      await bindUdpSocket(sock, this.state.videoPort, bindAddress)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.emitLog(
        `Warning: could not bind video UDP port ${this.state.videoPort} (${message}).`
      )
      closeSocketQuietly(sock)
      this.videoSocket = null
      return
    }

    const decoder = new H264Decoder()
    this.videoDecoder = decoder
    decoder.on('frame', (jpeg: Buffer) => {
      this.videoFramesInWindow += 1
      this.lastVideoFrame = jpeg
      this.videoRecorder?.pushFrame(jpeg)
      this.emit('video-frame', new Uint8Array(jpeg))
    })
    decoder.on('log', (message: string) => {
      this.emitLog(message)
    })
    decoder.start(this.state.videoResolution)

    sock.on('message', (msg) => {
      this.videoPacketsInWindow += 1
      decoder.pushPacket(msg)
    })

    sock.on('error', (err) => {
      this.emitLog(`Video UDP socket error: ${err.message}`)
    })

    this.videoStatsTimer = setInterval(() => {
      const pktRate = this.videoPacketsInWindow
      const fps = this.videoFramesInWindow
      this.videoPacketsInWindow = 0
      this.videoFramesInWindow = 0

      if (
        this.state.videoPacketsPerSec !== pktRate ||
        this.state.videoFps !== fps
      ) {
        this.setState({ videoPacketsPerSec: pktRate, videoFps: fps })
      }

      if (!this.state.streaming || this.state.mode !== 'live') {
        this.videoStallSeconds = 0
        this.videoDrySeconds = 0
        return
      }

      // Watchdog 1: UDP packets arriving but decoder stalled at 0 FPS -> restart decoder.
      if (pktRate > 5 && fps === 0) {
        this.videoStallSeconds += 1
        this.videoDrySeconds = 0
        if (this.videoStallSeconds >= 2) {
          this.videoStallSeconds = 0
          this.emitLog(
            `Video decoder stalled (${pktRate} pkt/s, 0 FPS) — restarting H.264 decoder...`
          )
          this.videoDecoder?.restart()
        }
      } else if (pktRate === 0) {
        // Watchdog 2: No UDP video packets arriving -> nudge Tello with streamon.
        this.videoStallSeconds = 0
        this.videoDrySeconds += 1
        if (this.videoDrySeconds >= 4) {
          this.videoDrySeconds = 0
          this.emitLog(
            `No video packets on UDP :${this.state.videoPort} — re-sending streamon...`
          )
          this.sendRawUdp('streamon')
        }
      } else {
        this.videoStallSeconds = 0
        this.videoDrySeconds = 0
      }
    }, 1000)
  }

  private stopVideoListener(): void {
    if (this.videoStatsTimer) {
      clearInterval(this.videoStatsTimer)
      this.videoStatsTimer = null
    }
    if (this.videoRecorder) {
      void this.stopRecording()
    }
    if (this.videoDecoder) {
      this.videoDecoder.stop()
      this.videoDecoder.removeAllListeners()
      this.videoDecoder = null
    }
    closeSocketQuietly(this.videoSocket)
    this.videoSocket = null
    this.lastVideoFrame = null
    this.videoPacketsInWindow = 0
    this.videoFramesInWindow = 0
    this.videoStallSeconds = 0
    this.videoDrySeconds = 0
  }

  private startKeepalive(): void {
    if (this.keepaliveTimer) clearInterval(this.keepaliveTimer)
    this.lastActivityMs = Date.now()

    this.keepaliveTimer = setInterval(() => {
      if (this.state.status !== 'connected' || this.state.mode !== 'live') {
        return
      }
      if (this.pendingCommand) return
      if (Date.now() - this.lastActivityMs >= KEEPALIVE_INTERVAL_MS - 1000) {
        this.sendRawUdp('battery?')
      }
    }, KEEPALIVE_INTERVAL_MS)
  }

  private sendRawUdp(payload: string): void {
    if (!this.commandSocket) return
    const buf = Buffer.from(payload, 'utf8')
    this.lastActivityMs = Date.now()
    this.commandSocket.send(buf, this.state.commandPort, this.state.host, (err) => {
      if (err) {
        this.emitLog(`UDP send error (${payload}): ${err.message}`)
      }
    })
  }

  private sendUdpCommandWithResponse(
    command: string,
    timeoutMs: number
  ): Promise<string> {
    if (!this.commandSocket) {
      return Promise.reject(new Error('Command socket is not open.'))
    }

    if (this.pendingCommand) {
      clearTimeout(this.pendingCommand.timer)
      this.pendingCommand.reject(
        new Error(`Superseded by "${command}"`)
      )
      this.pendingCommand = null
    }

    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pendingCommand?.command === command) {
          this.pendingCommand = null
        }
        reject(new Error(`Timed out waiting for "${command}" reply (${timeoutMs}ms)`))
      }, timeoutMs)

      this.pendingCommand = { command, resolve, reject, timer }
      this.sendRawUdp(command)
    })
  }

  private async handleLiveCommand(command: TelloCommand): Promise<CommandResult> {
    if (command === 'emergency') {
      // Safety first: fire immediately without waiting for response locks.
      this.sendRawUdp('emergency')
      this.setState({ inAir: false })
      this.emitLog('Sent EMERGENCY motor cutoff command!')
      return { ok: true, message: 'Emergency stop sent.' }
    }

    this.emitLog(`Sending command: ${command}`)
    try {
      // Pre-warm UDP :11111 + ffmpeg BEFORE sending streamon so we never miss the first SPS/IDR.
      if (command === 'streamon') {
        await this.startVideoListener()
      }

      const reply = await this.sendUdpCommandWithResponse(
        command,
        COMMAND_TIMEOUT_MS
      )
      const ok = reply.toLowerCase() === 'ok'

      if (ok && command === 'streamon') {
        this.setState({ streaming: true, videoPacketsPerSec: 0, videoFps: 0 })
      } else if (!ok && command === 'streamon') {
        this.stopVideoListener()
      } else if (ok && command === 'streamoff') {
        if (this.state.recording) {
          await this.stopRecording()
        }
        this.stopVideoListener()
        this.setState({
          streaming: false,
          recording: false,
          videoPacketsPerSec: 0,
          videoFps: 0
        })
      } else if (ok && command === 'takeoff') {
        this.setState({ inAir: true })
      } else if (ok && command === 'land') {
        this.setState({ inAir: false })
      }

      const message = `Command "${command}" -> ${reply}`
      this.emitLog(message)
      return { ok, message }
    } catch (err) {
      if (command === 'streamon') {
        this.stopVideoListener()
      }
      const message = err instanceof Error ? err.message : String(err)
      this.emitLog(`Command "${command}" failed: ${message}`)
      return { ok: false, message }
    }
  }

  private teardownLive(): void {
    if (this.pendingCommand) {
      clearTimeout(this.pendingCommand.timer)
      this.pendingCommand = null
    }
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer)
      this.keepaliveTimer = null
    }
    this.stopVideoListener()
    closeSocketQuietly(this.commandSocket)
    closeSocketQuietly(this.stateSocket)
    this.commandSocket = null
    this.stateSocket = null
  }

  // ===========================================================================
  // Simulation Mode Implementation (10 Hz virtual Tello)
  // ===========================================================================

  private connectSimulation(): CommandResult {
    this.teardownLive()
    this.teardownSimulation()

    this.simRc = { ...ZERO_RC }
    this.simTargetHeightCm = 0
    this.simLanding = false
    this.simBatteryFloat = 95
    this.simTempFloat = 41
    this.simFlightTimeFloat = 0

    this.setState({
      status: 'connected',
      streaming: false,
      videoPacketsPerSec: 0,
      videoFps: 0,
      inAir: false,
      lastError: null,
      telemetry: {
        battery: 95,
        heightCm: 0,
        tempC: 41,
        flightTimeSec: 0,
        pitch: 0,
        roll: 0,
        yaw: 0,
        accelG: 1.0
      }
    })

    this.emitLog(
      'Simulation started — press Takeoff to fly using your joystick or HUD controls.'
    )

    this.simTimer = setInterval(() => this.stepSimulation(), SIM_TICK_MS)
    return { ok: true, message: 'Simulation connected.' }
  }

  private handleSimulationCommand(command: TelloCommand): CommandResult {
    switch (command) {
      case 'takeoff':
        this.simLanding = false
        this.simTargetHeightCm = Math.max(80, this.state.telemetry.heightCm ?? 0)
        this.setState({ inAir: true })
        this.emitLog('[sim] Takeoff — climbing to 80 cm hover.')
        return { ok: true, message: 'Simulated takeoff.' }

      case 'land':
        this.simLanding = true
        this.simTargetHeightCm = 0
        this.emitLog('[sim] Landing — descending smoothly.')
        return { ok: true, message: 'Simulated landing.' }

      case 'emergency': {
        const wasAirborne = this.state.inAir && (this.state.telemetry.heightCm ?? 0) > 20
        this.simLanding = false
        this.simTargetHeightCm = 0
        this.simRc = { ...ZERO_RC }
        this.simImpactTicks = wasAirborne ? 4 : 0
        this.setState({
          inAir: false,
          telemetry: {
            ...this.state.telemetry,
            heightCm: 0,
            pitch: 0,
            roll: 0,
            accelG: wasAirborne ? 3.5 : 1.0
          }
        })
        this.emitLog('[sim] EMERGENCY STOP — motors cut immediately.')
        return { ok: true, message: 'Simulated emergency stop.' }
      }

      case 'streamon':
        this.setState({ streaming: true, videoPacketsPerSec: 30, videoFps: 30 })
        this.emitLog('[sim] Synthetic cockpit camera feed enabled.')
        return { ok: true, message: 'Simulated stream started.' }

      case 'streamoff':
        this.setState({ streaming: false, videoPacketsPerSec: 0, videoFps: 0 })
        this.emitLog('[sim] Synthetic cockpit camera feed stopped.')
        return { ok: true, message: 'Simulated stream stopped.' }

      default:
        this.emitLog(`[sim] Command "${command}" -> ok`)
        return { ok: true, message: 'ok' }
    }
  }

  private stepSimulation(): void {
    const dt = SIM_TICK_MS / 1000
    const prev = this.state.telemetry
    let height = prev.heightCm ?? 0
    let pitch = prev.pitch
    let roll = prev.roll
    let yaw = prev.yaw
    let inAir = this.state.inAir

    if (inAir) {
      this.simFlightTimeFloat += dt
      this.simBatteryFloat = Math.max(5, this.simBatteryFloat - dt * 0.08)
      this.simTempFloat = Math.min(64, this.simTempFloat + dt * 0.12)

      if (this.simLanding) {
        height = Math.max(0, height - 65 * dt)
        pitch += (0 - pitch) * 0.3
        roll += (0 - roll) * 0.3
        if (height <= 1) {
          height = 0
          inAir = false
          this.simLanding = false
          this.emitLog('[sim] Touchdown complete.')
        }
      } else {
        if (this.simRc.upDown !== 0) {
          this.simTargetHeightCm = clamp(
            height + this.simRc.upDown * 1.4 * dt,
            20,
            500
          )
        }
        const heightDelta = this.simTargetHeightCm - height
        height = clamp(height + clamp(heightDelta, -90 * dt, 90 * dt), 0, 500)

        const targetPitch = -(this.simRc.forwardBackward / 100) * 26
        const targetRoll = (this.simRc.leftRight / 100) * 32
        pitch += (targetPitch - pitch) * 0.35
        roll += (targetRoll - roll) * 0.35
        yaw = wrapAngle180(yaw + this.simRc.yaw * 1.1 * dt)
      }
    } else {
      this.simTempFloat = Math.max(38, this.simTempFloat - dt * 0.08)
      pitch += (0 - pitch) * 0.4
      roll += (0 - roll) * 0.4
    }

    const accelG = this.simImpactTicks > 0 ? 3.5 : 1.0
    if (this.simImpactTicks > 0) {
      this.simImpactTicks -= 1
    }

    this.state = {
      ...this.state,
      inAir,
      telemetry: {
        battery: Math.round(this.simBatteryFloat),
        heightCm: Math.round(height),
        tempC: Math.round(this.simTempFloat),
        flightTimeSec: Math.floor(this.simFlightTimeFloat),
        pitch: Math.round(pitch * 10) / 10,
        roll: Math.round(roll * 10) / 10,
        yaw: Math.round(yaw * 10) / 10,
        accelG
      }
    }

    this.emit('state-changed', this.getState())
  }

  private teardownSimulation(): void {
    if (this.simTimer) {
      clearInterval(this.simTimer)
      this.simTimer = null
    }
    this.simRc = { ...ZERO_RC }
    this.simLanding = false
    this.simTargetHeightCm = 0
  }

  // ===========================================================================
  // Helpers
  // ===========================================================================

  private setState(patch: Partial<TelloState>): void {
    this.state = {
      ...this.state,
      ...patch
    }
    this.emit('state-changed', this.getState())
  }

  private emitLog(message: string): void {
    this.emit('log', message)
  }
}

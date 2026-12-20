export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export type TelloMode = 'live' | 'simulation'

export type VideoResolution = '960x720' | '640x480' | '480x360'

export interface TelloTelemetry {
  battery: number | null
  heightCm: number | null
  tempC: number | null
  flightTimeSec: number | null
  pitch: number
  roll: number
  yaw: number
  /** Total acceleration magnitude in G (from Tello agx/agy/agz); ~1.0g normal, >=2.5g impact. */
  accelG: number | null
}

export interface NetworkInterfaceOption {
  name: string
  address: string
  netmask: string
  cidr: string | null
  mac: string
  isTelloSubnet: boolean
}

export interface TelloState {
  mode: TelloMode
  status: ConnectionStatus
  host: string
  commandPort: number
  statePort: number
  videoPort: number
  localAddress: string | null
  interfaceName: string | null
  streaming: boolean
  videoResolution: VideoResolution
  recording: boolean
  recordTelemetryOverlay: boolean
  photoTelemetryOverlay: boolean
  videoPacketsPerSec: number
  videoFps: number
  inAir: boolean
  telemetry: TelloTelemetry
  lastError: string | null
}

/**
 * Normalized Ryze Tello RC axes matching the Tello SDK `rc a b c d` command.
 * Each axis is clamped to [-100, 100].
 */
export interface RcControlInput {
  leftRight: number
  forwardBackward: number
  upDown: number
  yaw: number
}

export type RcAxisKey = keyof RcControlInput

/**
 * - 'centered': raw [-1, 1] with neutral at 0 -> mapped to [-100, 100]
 * - 'slider':   raw [-1, 1] resting at one end (-1) -> mapped to [0, 100]
 */
export type AxisInputMode = 'centered' | 'slider'

export interface AxisBinding {
  axisIndex: number | null
  invert: boolean
  deadzone: number
  sensitivity: number
  mode: AxisInputMode
}

export type ButtonActionKey =
  | 'rotateLeftSlow'
  | 'rotateRightSlow'
  | 'slowMode'
  | 'toggleStream'
  | 'toggleRecord'
  | 'takePhoto'
  | 'toggleNightMode'
  | 'takeoff'
  | 'land'
  | 'emergency'

export interface ButtonBindings {
  rotateLeftSlow: number | null
  rotateRightSlow: number | null
  slowMode: number | null
  toggleStream: number | null
  toggleRecord: number | null
  takePhoto: number | null
  toggleNightMode: number | null
  takeoff: number | null
  land: number | null
  emergency: number | null
}

export interface ControllerConfig {
  preferredDeviceId: string | null
  axes: Record<RcAxisKey, AxisBinding>
  buttons: ButtonBindings
  /** Slow rotation yaw output (10..80) used by slow rotation buttons. */
  slowRotationSpeed: number
  /** Multiplier (0.1..0.8) applied to stick axes when slowMode button is held. */
  slowModeScale: number
}

export interface GamepadDeviceInfo {
  index: number
  id: string
  axesCount: number
  buttonsCount: number
  mapping: string
}

export interface JoystickState {
  connected: boolean
  name: string | null
  axes: RcControlInput
  deadzone: number
}

export type TelloCommand =
  | 'command'
  | 'takeoff'
  | 'land'
  | 'emergency'
  | 'streamon'
  | 'streamoff'

export interface CommandResult {
  ok: boolean
  message: string
}

export interface AppInfo {
  name: string
  version: string
  electron: string
  chrome: string
  node: string
}

export interface LogEntry {
  id: string
  timestamp: string
  source: 'system' | 'tello' | 'joystick'
  message: string
}

export type AudioCueKey =
  | 'lowBattery'
  | 'highTemp'
  | 'excessiveTilt'
  | 'crashDetected'
  | 'recordToggle'
  | 'photoCapture'

export interface AudioCueConfig {
  enabled: boolean
  /** Custom absolute audio file path on disk, or null to use the bundled aviation sound. */
  filePath: string | null
}

export interface AudioThresholds {
  lowBatteryPct: number
  highTempC: number
  maxTiltDeg: number
  crashAccelG: number
}

export interface AudioCustomizationConfig {
  masterVolume: number
  cues: Record<AudioCueKey, AudioCueConfig>
  thresholds: AudioThresholds
}

export interface AudioFilePayload {
  ok: boolean
  data?: Uint8Array
  mimeType?: string
  error?: string
}

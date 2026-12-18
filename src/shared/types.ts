export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export interface TelloTelemetry {
  battery: number | null
  heightCm: number | null
  tempC: number | null
  flightTimeSec: number | null
  pitch: number
  roll: number
  yaw: number
}

export interface TelloState {
  status: ConnectionStatus
  host: string
  commandPort: number
  statePort: number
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

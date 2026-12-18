import type {
  AppInfo,
  CommandResult,
  JoystickState,
  LogEntry,
  RcControlInput,
  TelloCommand,
  TelloState
} from './types'

export const IPC_CHANNELS = {
  APP_INFO: 'app:info',
  TELLO_GET_STATE: 'tello:get-state',
  TELLO_CONNECT: 'tello:connect',
  TELLO_DISCONNECT: 'tello:disconnect',
  TELLO_SEND_COMMAND: 'tello:send-command',
  TELLO_SEND_RC: 'tello:send-rc',
  TELLO_STATE_CHANGED: 'tello:state-changed',
  JOYSTICK_GET_STATE: 'joystick:get-state',
  JOYSTICK_UPDATE_STATE: 'joystick:update-state',
  JOYSTICK_STATE_CHANGED: 'joystick:state-changed',
  LOG_ENTRY: 'log:entry'
} as const

export type Unsubscribe = () => void

export interface ElectrelloApi {
  app: {
    getInfo: () => Promise<AppInfo>
  }
  tello: {
    getState: () => Promise<TelloState>
    connect: () => Promise<CommandResult>
    disconnect: () => Promise<CommandResult>
    sendCommand: (command: TelloCommand) => Promise<CommandResult>
    sendRc: (input: RcControlInput) => Promise<CommandResult>
    onStateChange: (listener: (state: TelloState) => void) => Unsubscribe
  }
  joystick: {
    getState: () => Promise<JoystickState>
    updateState: (state: Partial<JoystickState>) => Promise<JoystickState>
    onStateChange: (listener: (state: JoystickState) => void) => Unsubscribe
  }
  logs: {
    onEntry: (listener: (entry: LogEntry) => void) => Unsubscribe
  }
}

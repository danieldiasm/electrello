import type {
  AppInfo,
  AudioFilePayload,
  CommandResult,
  JoystickState,
  LogEntry,
  NetworkInterfaceOption,
  RcControlInput,
  TelloCommand,
  TelloMode,
  TelloState,
  VideoResolution
} from './types'

export const IPC_CHANNELS = {
  APP_INFO: 'app:info',
  AUDIO_PICK_FILE: 'audio:pick-file',
  AUDIO_READ_FILE: 'audio:read-file',
  NETWORK_LIST_INTERFACES: 'network:list-interfaces',
  TELLO_GET_STATE: 'tello:get-state',
  TELLO_SET_MODE: 'tello:set-mode',
  TELLO_SET_INTERFACE: 'tello:set-interface',
  TELLO_SET_VIDEO_RESOLUTION: 'tello:set-video-resolution',
  TELLO_SET_RECORD_OSD: 'tello:set-record-osd',
  TELLO_SET_PHOTO_OSD: 'tello:set-photo-osd',
  TELLO_START_RECORDING: 'tello:start-recording',
  TELLO_STOP_RECORDING: 'tello:stop-recording',
  TELLO_TAKE_PHOTO: 'tello:take-photo',
  TELLO_CONNECT: 'tello:connect',
  TELLO_DISCONNECT: 'tello:disconnect',
  TELLO_SEND_COMMAND: 'tello:send-command',
  TELLO_SEND_RC: 'tello:send-rc',
  TELLO_STATE_CHANGED: 'tello:state-changed',
  TELLO_VIDEO_FRAME: 'tello:video-frame',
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
  audio: {
    pickFile: () => Promise<string | null>
    readFile: (filePath: string) => Promise<AudioFilePayload>
  }
  network: {
    listInterfaces: () => Promise<NetworkInterfaceOption[]>
  }
  tello: {
    getState: () => Promise<TelloState>
    setMode: (mode: TelloMode) => Promise<TelloState>
    setInterface: (
      localAddress: string | null,
      interfaceName?: string | null
    ) => Promise<TelloState>
    setVideoResolution: (resolution: VideoResolution) => Promise<TelloState>
    setRecordTelemetryOverlay: (enabled: boolean) => Promise<TelloState>
    setPhotoTelemetryOverlay: (enabled: boolean) => Promise<TelloState>
    startRecording: () => Promise<CommandResult>
    stopRecording: () => Promise<CommandResult>
    takePhoto: (fallbackJpeg?: Uint8Array) => Promise<CommandResult>
    connect: () => Promise<CommandResult>
    disconnect: () => Promise<CommandResult>
    sendCommand: (command: TelloCommand) => Promise<CommandResult>
    sendRc: (input: RcControlInput) => Promise<CommandResult>
    onStateChange: (listener: (state: TelloState) => void) => Unsubscribe
    onVideoFrame: (listener: (jpegFrame: Uint8Array) => void) => Unsubscribe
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

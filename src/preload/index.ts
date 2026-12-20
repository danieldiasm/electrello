import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS, type ElectrelloApi } from '@shared/ipc'
import type {
  JoystickState,
  LogEntry,
  RcControlInput,
  TelloCommand,
  TelloMode,
  TelloState,
  VideoResolution
} from '@shared/types'

const api: ElectrelloApi = {
  app: {
    getInfo: () => ipcRenderer.invoke(IPC_CHANNELS.APP_INFO)
  },
  audio: {
    pickFile: () => ipcRenderer.invoke(IPC_CHANNELS.AUDIO_PICK_FILE),
    readFile: (filePath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.AUDIO_READ_FILE, filePath)
  },
  network: {
    listInterfaces: () =>
      ipcRenderer.invoke(IPC_CHANNELS.NETWORK_LIST_INTERFACES)
  },
  tello: {
    getState: () => ipcRenderer.invoke(IPC_CHANNELS.TELLO_GET_STATE),
    setMode: (mode: TelloMode) =>
      ipcRenderer.invoke(IPC_CHANNELS.TELLO_SET_MODE, mode),
    setInterface: (localAddress: string | null, interfaceName?: string | null) =>
      ipcRenderer.invoke(
        IPC_CHANNELS.TELLO_SET_INTERFACE,
        localAddress,
        interfaceName ?? null
      ),
    setVideoResolution: (resolution: VideoResolution) =>
      ipcRenderer.invoke(IPC_CHANNELS.TELLO_SET_VIDEO_RESOLUTION, resolution),
    setRecordTelemetryOverlay: (enabled: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.TELLO_SET_RECORD_OSD, enabled),
    setPhotoTelemetryOverlay: (enabled: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.TELLO_SET_PHOTO_OSD, enabled),
    startRecording: () =>
      ipcRenderer.invoke(IPC_CHANNELS.TELLO_START_RECORDING),
    stopRecording: () => ipcRenderer.invoke(IPC_CHANNELS.TELLO_STOP_RECORDING),
    takePhoto: (fallbackJpeg?: Uint8Array) =>
      ipcRenderer.invoke(IPC_CHANNELS.TELLO_TAKE_PHOTO, fallbackJpeg),
    connect: () => ipcRenderer.invoke(IPC_CHANNELS.TELLO_CONNECT),
    disconnect: () => ipcRenderer.invoke(IPC_CHANNELS.TELLO_DISCONNECT),
    sendCommand: (command: TelloCommand) =>
      ipcRenderer.invoke(IPC_CHANNELS.TELLO_SEND_COMMAND, command),
    sendRc: (input: RcControlInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.TELLO_SEND_RC, input),
    onStateChange: (listener: (state: TelloState) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, state: TelloState): void => {
        listener(state)
      }
      ipcRenderer.on(IPC_CHANNELS.TELLO_STATE_CHANGED, handler)
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.TELLO_STATE_CHANGED, handler)
      }
    },
    onVideoFrame: (listener: (jpegFrame: Uint8Array) => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        frame: Uint8Array
      ): void => {
        listener(frame)
      }
      ipcRenderer.on(IPC_CHANNELS.TELLO_VIDEO_FRAME, handler)
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.TELLO_VIDEO_FRAME, handler)
      }
    }
  },
  joystick: {
    getState: () => ipcRenderer.invoke(IPC_CHANNELS.JOYSTICK_GET_STATE),
    updateState: (patch: Partial<JoystickState>) =>
      ipcRenderer.invoke(IPC_CHANNELS.JOYSTICK_UPDATE_STATE, patch),
    onStateChange: (listener: (state: JoystickState) => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        state: JoystickState
      ): void => {
        listener(state)
      }
      ipcRenderer.on(IPC_CHANNELS.JOYSTICK_STATE_CHANGED, handler)
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.JOYSTICK_STATE_CHANGED, handler)
      }
    }
  },
  logs: {
    onEntry: (listener: (entry: LogEntry) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, entry: LogEntry): void => {
        listener(entry)
      }
      ipcRenderer.on(IPC_CHANNELS.LOG_ENTRY, handler)
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.LOG_ENTRY, handler)
      }
    }
  }
}

contextBridge.exposeInMainWorld('electrello', api)

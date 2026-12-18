import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS, type ElectrelloApi } from '@shared/ipc'
import type {
  JoystickState,
  LogEntry,
  RcControlInput,
  TelloCommand,
  TelloState
} from '@shared/types'

const api: ElectrelloApi = {
  app: {
    getInfo: () => ipcRenderer.invoke(IPC_CHANNELS.APP_INFO)
  },
  tello: {
    getState: () => ipcRenderer.invoke(IPC_CHANNELS.TELLO_GET_STATE),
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

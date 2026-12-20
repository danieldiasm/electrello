import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { promises as fs } from 'fs'
import { extname } from 'path'
import { IPC_CHANNELS } from '@shared/ipc'
import type {
  AppInfo,
  AudioFilePayload,
  JoystickState,
  LogEntry,
  RcControlInput,
  TelloCommand,
  TelloMode,
  TelloState,
  VideoResolution
} from '@shared/types'
import { JoystickService } from '../services/joystickService'
import { listNetworkInterfaces } from '../services/networkService'
import { TelloService } from '../services/telloService'

let logSequence = 0

function createLogEntry(
  source: LogEntry['source'],
  message: string
): LogEntry {
  logSequence += 1
  return {
    id: `${Date.now()}-${logSequence}`,
    timestamp: new Date().toISOString(),
    source,
    message
  }
}

function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(channel, payload)
    }
  }
}

const MAX_AUDIO_FILE_BYTES = 20 * 1024 * 1024

function audioMimeFromPath(filePath: string): string {
  switch (extname(filePath).toLowerCase()) {
    case '.wav':
      return 'audio/wav'
    case '.mp3':
      return 'audio/mpeg'
    case '.ogg':
      return 'audio/ogg'
    case '.m4a':
    case '.aac':
      return 'audio/mp4'
    case '.flac':
      return 'audio/flac'
    case '.webm':
      return 'audio/webm'
    default:
      return 'application/octet-stream'
  }
}

export interface IpcContext {
  telloService: TelloService
  joystickService: JoystickService
}

export function registerIpcHandlers({
  telloService,
  joystickService
}: IpcContext): () => void {
  ipcMain.handle(IPC_CHANNELS.APP_INFO, (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  }))

  ipcMain.handle(IPC_CHANNELS.AUDIO_PICK_FILE, async (): Promise<string | null> => {
    const win = BrowserWindow.getFocusedWindow()
    const options: Electron.OpenDialogOptions = {
      title: 'Select Cockpit Audio Alert File',
      properties: ['openFile'],
      filters: [
        {
          name: 'Audio Files',
          extensions: ['wav', 'mp3', 'ogg', 'm4a', 'flac', 'aac', 'webm']
        },
        { name: 'All Files', extensions: ['*'] }
      ]
    }
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    return result.filePaths[0]
  })

  ipcMain.handle(
    IPC_CHANNELS.AUDIO_READ_FILE,
    async (_event, filePath: string): Promise<AudioFilePayload> => {
      if (!filePath || typeof filePath !== 'string') {
        return { ok: false, error: 'Invalid audio file path.' }
      }
      try {
        const stat = await fs.stat(filePath)
        if (!stat.isFile()) {
          return { ok: false, error: 'Path is not a file.' }
        }
        if (stat.size > MAX_AUDIO_FILE_BYTES) {
          return { ok: false, error: 'Audio file exceeds 20 MB limit.' }
        }
        const buf = await fs.readFile(filePath)
        return {
          ok: true,
          data: new Uint8Array(buf),
          mimeType: audioMimeFromPath(filePath)
        }
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err)
        }
      }
    }
  )

  ipcMain.handle(IPC_CHANNELS.NETWORK_LIST_INTERFACES, () =>
    listNetworkInterfaces()
  )

  ipcMain.handle(IPC_CHANNELS.TELLO_GET_STATE, () => telloService.getState())
  ipcMain.handle(
    IPC_CHANNELS.TELLO_SET_MODE,
    (_event, mode: TelloMode) => telloService.setMode(mode)
  )
  ipcMain.handle(
    IPC_CHANNELS.TELLO_SET_INTERFACE,
    (_event, localAddress: string | null, interfaceName?: string | null) =>
      telloService.setInterface(localAddress, interfaceName ?? null)
  )
  ipcMain.handle(
    IPC_CHANNELS.TELLO_SET_VIDEO_RESOLUTION,
    (_event, resolution: VideoResolution) =>
      telloService.setVideoResolution(resolution)
  )
  ipcMain.handle(
    IPC_CHANNELS.TELLO_SET_RECORD_OSD,
    (_event, enabled: boolean) =>
      telloService.setRecordTelemetryOverlay(enabled)
  )
  ipcMain.handle(
    IPC_CHANNELS.TELLO_SET_PHOTO_OSD,
    (_event, enabled: boolean) =>
      telloService.setPhotoTelemetryOverlay(enabled)
  )
  ipcMain.handle(IPC_CHANNELS.TELLO_START_RECORDING, () =>
    telloService.startRecording()
  )
  ipcMain.handle(IPC_CHANNELS.TELLO_STOP_RECORDING, () =>
    telloService.stopRecording()
  )
  ipcMain.handle(
    IPC_CHANNELS.TELLO_TAKE_PHOTO,
    (_event, fallbackJpeg?: Uint8Array) =>
      telloService.takePhoto(fallbackJpeg)
  )
  ipcMain.handle(IPC_CHANNELS.TELLO_CONNECT, () => telloService.connect())
  ipcMain.handle(IPC_CHANNELS.TELLO_DISCONNECT, () => telloService.disconnect())
  ipcMain.handle(
    IPC_CHANNELS.TELLO_SEND_COMMAND,
    (_event, command: TelloCommand) => telloService.sendCommand(command)
  )
  ipcMain.handle(
    IPC_CHANNELS.TELLO_SEND_RC,
    (_event, input: RcControlInput) => telloService.sendRc(input)
  )

  ipcMain.handle(IPC_CHANNELS.JOYSTICK_GET_STATE, () =>
    joystickService.getState()
  )
  ipcMain.handle(
    IPC_CHANNELS.JOYSTICK_UPDATE_STATE,
    (_event, patch: Partial<JoystickState>) => joystickService.updateState(patch)
  )

  const onTelloState = (state: TelloState): void => {
    broadcast(IPC_CHANNELS.TELLO_STATE_CHANGED, state)
  }
  const onTelloLog = (message: string): void => {
    broadcast(IPC_CHANNELS.LOG_ENTRY, createLogEntry('tello', message))
  }
  const onTelloVideoFrame = (frame: Uint8Array): void => {
    broadcast(IPC_CHANNELS.TELLO_VIDEO_FRAME, frame)
  }
  const onJoystickState = (state: JoystickState): void => {
    broadcast(IPC_CHANNELS.JOYSTICK_STATE_CHANGED, state)
  }
  const onJoystickLog = (message: string): void => {
    broadcast(IPC_CHANNELS.LOG_ENTRY, createLogEntry('joystick', message))
  }

  telloService.on('state-changed', onTelloState)
  telloService.on('log', onTelloLog)
  telloService.on('video-frame', onTelloVideoFrame)
  joystickService.on('state-changed', onJoystickState)
  joystickService.on('log', onJoystickLog)

  return () => {
    telloService.off('state-changed', onTelloState)
    telloService.off('log', onTelloLog)
    telloService.off('video-frame', onTelloVideoFrame)
    joystickService.off('state-changed', onJoystickState)
    joystickService.off('log', onJoystickLog)

    ipcMain.removeHandler(IPC_CHANNELS.APP_INFO)
    ipcMain.removeHandler(IPC_CHANNELS.AUDIO_PICK_FILE)
    ipcMain.removeHandler(IPC_CHANNELS.AUDIO_READ_FILE)
    ipcMain.removeHandler(IPC_CHANNELS.NETWORK_LIST_INTERFACES)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_GET_STATE)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_SET_MODE)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_SET_INTERFACE)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_SET_VIDEO_RESOLUTION)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_SET_RECORD_OSD)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_SET_PHOTO_OSD)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_START_RECORDING)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_STOP_RECORDING)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_TAKE_PHOTO)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_CONNECT)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_DISCONNECT)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_SEND_COMMAND)
    ipcMain.removeHandler(IPC_CHANNELS.TELLO_SEND_RC)
    ipcMain.removeHandler(IPC_CHANNELS.JOYSTICK_GET_STATE)
    ipcMain.removeHandler(IPC_CHANNELS.JOYSTICK_UPDATE_STATE)
  }
}

import { useCallback, useEffect, useState } from 'react'
import type {
  AppInfo,
  JoystickState,
  LogEntry,
  NetworkInterfaceOption,
  TelloCommand,
  TelloMode,
  TelloState,
  VideoResolution
} from '@shared/types'

const MAX_LOGS = 50
const INTERFACE_STORAGE_KEY = 'electrello.telloInterfaceName.v1'
const VIDEO_RES_STORAGE_KEY = 'electrello.videoResolution.v1'
const RECORD_OSD_STORAGE_KEY = 'electrello.recordTelemetryOverlay.v1'
const PHOTO_OSD_STORAGE_KEY = 'electrello.photoTelemetryOverlay.v1'

function loadSavedBoolean(key: string): boolean | null {
  try {
    const val = window.localStorage.getItem(key)
    if (val === 'true') return true
    if (val === 'false') return false
  } catch {
    // Ignore storage issues.
  }
  return null
}

function saveBoolean(key: string, enabled: boolean): void {
  try {
    window.localStorage.setItem(key, String(enabled))
  } catch {
    // Ignore storage issues.
  }
}

function loadSavedVideoResolution(): VideoResolution | null {
  try {
    const val = window.localStorage.getItem(VIDEO_RES_STORAGE_KEY)
    if (val === '960x720' || val === '640x480' || val === '480x360') {
      return val
    }
  } catch {
    // Ignore storage issues.
  }
  return null
}

function saveVideoResolution(res: VideoResolution): void {
  try {
    window.localStorage.setItem(VIDEO_RES_STORAGE_KEY, res)
  } catch {
    // Ignore storage issues.
  }
}

function loadSavedInterfaceName(): string | null {
  try {
    return window.localStorage.getItem(INTERFACE_STORAGE_KEY)
  } catch {
    return null
  }
}

function saveInterfaceName(name: string | null): void {
  try {
    if (name) {
      window.localStorage.setItem(INTERFACE_STORAGE_KEY, name)
    } else {
      window.localStorage.removeItem(INTERFACE_STORAGE_KEY)
    }
  } catch {
    // Ignore storage issues.
  }
}

export function useElectrello() {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null)
  const [tello, setTello] = useState<TelloState | null>(null)
  const [joystick, setJoystick] = useState<JoystickState | null>(null)
  const [networkInterfaces, setNetworkInterfaces] = useState<
    NetworkInterfaceOption[]
  >([])
  const [logs, setLogs] = useState<LogEntry[]>([])

  useEffect(() => {
    let mounted = true

    Promise.all([
      window.electrello.app.getInfo(),
      window.electrello.tello.getState(),
      window.electrello.joystick.getState(),
      window.electrello.network.listInterfaces()
    ]).then(([info, telloState, joystickState, interfaces]) => {
      if (!mounted) return
      setAppInfo(info)
      setTello(telloState)
      setJoystick(joystickState)
      setNetworkInterfaces(interfaces)

      // Restore previously selected adapter if it is currently active.
      if (!telloState.localAddress) {
        const savedName = loadSavedInterfaceName()
        const match = savedName
          ? interfaces.find((nic) => nic.name === savedName)
          : undefined
        if (match) {
          void window.electrello.tello
            .setInterface(match.address, match.name)
            .then((updated) => {
              if (mounted) setTello(updated)
            })
        }
      }

      const savedRes = loadSavedVideoResolution()
      if (savedRes && savedRes !== telloState.videoResolution) {
        void window.electrello.tello
          .setVideoResolution(savedRes)
          .then((updated) => {
            if (mounted) setTello(updated)
          })
      }

      const savedOsd = loadSavedBoolean(RECORD_OSD_STORAGE_KEY)
      if (savedOsd !== null && savedOsd !== telloState.recordTelemetryOverlay) {
        void window.electrello.tello
          .setRecordTelemetryOverlay(savedOsd)
          .then((updated) => {
            if (mounted) setTello(updated)
          })
      }

      const savedPhotoOsd = loadSavedBoolean(PHOTO_OSD_STORAGE_KEY)
      if (
        savedPhotoOsd !== null &&
        savedPhotoOsd !== telloState.photoTelemetryOverlay
      ) {
        void window.electrello.tello
          .setPhotoTelemetryOverlay(savedPhotoOsd)
          .then((updated) => {
            if (mounted) setTello(updated)
          })
      }
    })

    const unsubTello = window.electrello.tello.onStateChange(setTello)
    const unsubJoystick = window.electrello.joystick.onStateChange(setJoystick)
    const unsubLogs = window.electrello.logs.onEntry((entry) => {
      setLogs((prev) => [entry, ...prev].slice(0, MAX_LOGS))
    })

    return () => {
      mounted = false
      unsubTello()
      unsubJoystick()
      unsubLogs()
    }
  }, [])

  const setTelloMode = useCallback(async (mode: TelloMode) => {
    const updated = await window.electrello.tello.setMode(mode)
    setTello(updated)
    return updated
  }, [])

  const connectTello = useCallback(() => window.electrello.tello.connect(), [])
  const disconnectTello = useCallback(
    () => window.electrello.tello.disconnect(),
    []
  )
  const sendCommand = useCallback(
    (command: TelloCommand) => window.electrello.tello.sendCommand(command),
    []
  )

  const setVideoResolution = useCallback(async (resolution: VideoResolution) => {
    saveVideoResolution(resolution)
    const updated = await window.electrello.tello.setVideoResolution(resolution)
    setTello(updated)
    return updated
  }, [])

  const setRecordTelemetryOverlay = useCallback(async (enabled: boolean) => {
    saveBoolean(RECORD_OSD_STORAGE_KEY, enabled)
    const updated = await window.electrello.tello.setRecordTelemetryOverlay(
      enabled
    )
    setTello(updated)
    return updated
  }, [])

  const setPhotoTelemetryOverlay = useCallback(async (enabled: boolean) => {
    saveBoolean(PHOTO_OSD_STORAGE_KEY, enabled)
    const updated = await window.electrello.tello.setPhotoTelemetryOverlay(
      enabled
    )
    setTello(updated)
    return updated
  }, [])

  const startRecording = useCallback(
    () => window.electrello.tello.startRecording(),
    []
  )
  const stopRecording = useCallback(
    () => window.electrello.tello.stopRecording(),
    []
  )
  const takePhoto = useCallback(
    (fallbackJpeg?: Uint8Array) => window.electrello.tello.takePhoto(fallbackJpeg),
    []
  )

  const refreshNetworkInterfaces = useCallback(async () => {
    const interfaces = await window.electrello.network.listInterfaces()
    setNetworkInterfaces(interfaces)
    return interfaces
  }, [])

  const selectNetworkInterface = useCallback(
    async (address: string | null, name: string | null) => {
      saveInterfaceName(name)
      const updated = await window.electrello.tello.setInterface(address, name)
      setTello(updated)
      return updated
    },
    []
  )

  return {
    appInfo,
    tello,
    joystick,
    networkInterfaces,
    logs,
    setTelloMode,
    connectTello,
    disconnectTello,
    sendCommand,
    setVideoResolution,
    setRecordTelemetryOverlay,
    setPhotoTelemetryOverlay,
    startRecording,
    stopRecording,
    takePhoto,
    refreshNetworkInterfaces,
    selectNetworkInterface
  }
}

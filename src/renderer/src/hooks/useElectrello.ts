import { useCallback, useEffect, useState } from 'react'
import type {
  AppInfo,
  JoystickState,
  LogEntry,
  NetworkInterfaceOption,
  TelloCommand,
  TelloMode,
  TelloState
} from '@shared/types'

const MAX_LOGS = 50
const INTERFACE_STORAGE_KEY = 'electrello.telloInterfaceName.v1'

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
    refreshNetworkInterfaces,
    selectNetworkInterface
  }
}

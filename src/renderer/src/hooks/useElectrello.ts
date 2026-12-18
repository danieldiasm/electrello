import { useCallback, useEffect, useState } from 'react'
import type {
  AppInfo,
  JoystickState,
  LogEntry,
  TelloCommand,
  TelloState
} from '@shared/types'

const MAX_LOGS = 50

export function useElectrello() {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null)
  const [tello, setTello] = useState<TelloState | null>(null)
  const [joystick, setJoystick] = useState<JoystickState | null>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])

  useEffect(() => {
    let mounted = true

    Promise.all([
      window.electrello.app.getInfo(),
      window.electrello.tello.getState(),
      window.electrello.joystick.getState()
    ]).then(([info, telloState, joystickState]) => {
      if (!mounted) return
      setAppInfo(info)
      setTello(telloState)
      setJoystick(joystickState)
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

  const connectTello = useCallback(() => window.electrello.tello.connect(), [])
  const disconnectTello = useCallback(
    () => window.electrello.tello.disconnect(),
    []
  )
  const sendCommand = useCallback(
    (command: TelloCommand) => window.electrello.tello.sendCommand(command),
    []
  )

  return {
    appInfo,
    tello,
    joystick,
    logs,
    connectTello,
    disconnectTello,
    sendCommand
  }
}

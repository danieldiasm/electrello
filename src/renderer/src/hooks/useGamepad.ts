import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  AxisBinding,
  ButtonActionKey,
  ControllerConfig,
  GamepadDeviceInfo,
  RcAxisKey,
  RcControlInput,
  TelloCommand
} from '@shared/types'
import {
  computeRcInput,
  DEFAULT_CONTROLLER_CONFIG,
  isRcNeutral,
  loadControllerConfig,
  rcEquals,
  saveControllerConfig,
  ZERO_RC
} from '../utils/gamepadMapping'

export type LearnTarget =
  | { kind: 'axis'; key: RcAxisKey }
  | { kind: 'button'; key: ButtonActionKey }
  | null

export interface RawButtonSnapshot {
  pressed: boolean
  value: number
}

interface UseGamepadOptions {
  telloConnected: boolean
  onFlightCommand?: (command: TelloCommand) => void
  onToggleStream?: () => void
  onToggleRecord?: () => void
  onTakePhoto?: () => void
  onToggleNightMode?: () => void
}

const IPC_SYNC_INTERVAL_MS = 50
const LEARN_AXIS_DELTA_THRESHOLD = 0.35

function readConnectedDevices(): GamepadDeviceInfo[] {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) {
    return []
  }
  const pads = navigator.getGamepads()
  const list: GamepadDeviceInfo[] = []
  for (const pad of pads) {
    if (!pad || !pad.connected) continue
    list.push({
      index: pad.index,
      id: pad.id,
      axesCount: pad.axes.length,
      buttonsCount: pad.buttons.length,
      mapping: pad.mapping || 'raw'
    })
  }
  return list
}

function devicesEqual(
  a: readonly GamepadDeviceInfo[],
  b: readonly GamepadDeviceInfo[]
): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (
      a[i].index !== b[i].index ||
      a[i].id !== b[i].id ||
      a[i].axesCount !== b[i].axesCount ||
      a[i].buttonsCount !== b[i].buttonsCount
    ) {
      return false
    }
  }
  return true
}

export function useGamepad({
  telloConnected,
  onFlightCommand,
  onToggleStream,
  onToggleRecord,
  onTakePhoto,
  onToggleNightMode
}: UseGamepadOptions) {
  const [config, setConfig] = useState<ControllerConfig>(() =>
    loadControllerConfig()
  )
  const [devices, setDevices] = useState<GamepadDeviceInfo[]>(() =>
    readConnectedDevices()
  )
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [rawAxes, setRawAxes] = useState<number[]>([])
  const [rawButtons, setRawButtons] = useState<RawButtonSnapshot[]>([])
  const [mappedRc, setMappedRc] = useState<RcControlInput>(ZERO_RC)
  const [slowModeActive, setSlowModeActive] = useState(false)
  const [slowRotateDirection, setSlowRotateDirection] = useState<-1 | 0 | 1>(0)
  const [learnTarget, setLearnTarget] = useState<LearnTarget>(null)

  const configRef = useRef(config)
  configRef.current = config

  const selectedIndexRef = useRef(selectedIndex)
  selectedIndexRef.current = selectedIndex

  const telloConnectedRef = useRef(telloConnected)
  telloConnectedRef.current = telloConnected

  const onFlightCommandRef = useRef(onFlightCommand)
  onFlightCommandRef.current = onFlightCommand

  const onToggleStreamRef = useRef(onToggleStream)
  onToggleStreamRef.current = onToggleStream

  const onToggleRecordRef = useRef(onToggleRecord)
  onToggleRecordRef.current = onToggleRecord

  const onTakePhotoRef = useRef(onTakePhoto)
  onTakePhotoRef.current = onTakePhoto

  const onToggleNightModeRef = useRef(onToggleNightMode)
  onToggleNightModeRef.current = onToggleNightMode

  const slowModeActiveRef = useRef(slowModeActive)
  slowModeActiveRef.current = slowModeActive

  const learnTargetRef = useRef<LearnTarget>(learnTarget)
  learnTargetRef.current = learnTarget

  const learnBaselineAxesRef = useRef<number[]>([])
  const learnBaselineButtonsRef = useRef<boolean[]>([])
  const latestRawAxesRef = useRef<number[]>([])
  const latestPressedButtonsRef = useRef<boolean[]>([])
  const prevPressedButtonsRef = useRef<boolean[]>([])
  const devicesRef = useRef<GamepadDeviceInfo[]>(devices)
  const userDeselectedRef = useRef(false)

  // Track last synced values to avoid spamming IPC.
  const lastIpcSyncTimeRef = useRef(0)
  const lastSyncedConnectedRef = useRef<boolean | null>(null)
  const lastSyncedNameRef = useRef<string | null>(null)
  const lastSyncedRcRef = useRef<RcControlInput>(ZERO_RC)
  const lastSentNonZeroRcRef = useRef(false)

  useEffect(() => {
    saveControllerConfig(config)
  }, [config])

  const selectDevice = useCallback((index: number | null) => {
    setSelectedIndex(index)
    setLearnTarget(null)
    prevPressedButtonsRef.current = []

    if (index === null) {
      userDeselectedRef.current = true
      setConfig((prev) => ({ ...prev, preferredDeviceId: null }))
      return
    }

    userDeselectedRef.current = false
    const match = devicesRef.current.find((d) => d.index === index)
    if (match) {
      setConfig((prev) => ({ ...prev, preferredDeviceId: match.id }))
    }
  }, [])

  const updateAxisBinding = useCallback(
    (key: RcAxisKey, patch: Partial<AxisBinding>) => {
      setConfig((prev) => ({
        ...prev,
        axes: {
          ...prev.axes,
          [key]: {
            ...prev.axes[key],
            ...patch
          }
        }
      }))
    },
    []
  )

  const updateButtonBinding = useCallback(
    (key: ButtonActionKey, buttonIndex: number | null) => {
      setConfig((prev) => ({
        ...prev,
        buttons: {
          ...prev.buttons,
          [key]: buttonIndex
        }
      }))
    },
    []
  )

  const updateTuning = useCallback(
    (patch: Partial<Pick<ControllerConfig, 'slowRotationSpeed' | 'slowModeScale'>>) => {
      setConfig((prev) => ({ ...prev, ...patch }))
    },
    []
  )

  const resetConfig = useCallback(() => {
    setLearnTarget(null)
    setConfig((prev) => ({
      ...structuredClone(DEFAULT_CONTROLLER_CONFIG),
      preferredDeviceId: prev.preferredDeviceId
    }))
  }, [])

  const startLearnAxis = useCallback((key: RcAxisKey) => {
    learnBaselineAxesRef.current = [...latestRawAxesRef.current]
    setLearnTarget({ kind: 'axis', key })
  }, [])

  const startLearnButton = useCallback((key: ButtonActionKey) => {
    learnBaselineButtonsRef.current = [...latestPressedButtonsRef.current]
    setLearnTarget({ kind: 'button', key })
  }, [])

  const toggleSlowMode = useCallback(() => {
    slowModeActiveRef.current = !slowModeActiveRef.current
    setSlowModeActive(slowModeActiveRef.current)
  }, [])

  const cancelLearn = useCallback(() => {
    setLearnTarget(null)
  }, [])

  const refreshDevices = useCallback(() => {
    const next = readConnectedDevices()
    if (!devicesEqual(devicesRef.current, next)) {
      devicesRef.current = next
      setDevices(next)
    }
  }, [])

  // Auto-select preferred or first available device when devices change.
  useEffect(() => {
    const currentStillConnected =
      selectedIndex !== null && devices.some((d) => d.index === selectedIndex)

    if (currentStillConnected) return

    if (devices.length === 0) {
      if (selectedIndex !== null) {
        setSelectedIndex(null)
        setLearnTarget(null)
      }
      return
    }

    if (userDeselectedRef.current) return

    const preferred = config.preferredDeviceId
      ? devices.find((d) => d.id === config.preferredDeviceId)
      : undefined
    const target = preferred ?? devices[0]
    setSelectedIndex(target.index)
    prevPressedButtonsRef.current = []
  }, [devices, selectedIndex, config.preferredDeviceId])

  useEffect(() => {
    const onConnect = (): void => refreshDevices()
    const onDisconnect = (): void => refreshDevices()

    window.addEventListener('gamepadconnected', onConnect)
    window.addEventListener('gamepaddisconnected', onDisconnect)

    let rafId = 0

    const poll = (now: number): void => {
      const nextDevices = readConnectedDevices()
      if (!devicesEqual(devicesRef.current, nextDevices)) {
        devicesRef.current = nextDevices
        setDevices(nextDevices)
      }

      const activeIndex = selectedIndexRef.current
      const pads = navigator.getGamepads ? navigator.getGamepads() : []
      const pad =
        activeIndex !== null && pads[activeIndex]?.connected
          ? pads[activeIndex]
          : null

      if (!pad) {
        latestRawAxesRef.current = []
        latestPressedButtonsRef.current = []
        prevPressedButtonsRef.current = []

        setRawAxes((prev) => (prev.length === 0 ? prev : []))
        setRawButtons((prev) => (prev.length === 0 ? prev : []))
        setMappedRc((prev) => (rcEquals(prev, ZERO_RC) ? prev : ZERO_RC))
        setSlowRotateDirection((prev) => (prev === 0 ? prev : 0))

        if (lastSyncedConnectedRef.current !== false) {
          lastSyncedConnectedRef.current = false
          lastSyncedNameRef.current = null
          lastSyncedRcRef.current = ZERO_RC
          void window.electrello.joystick.updateState({
            connected: false,
            name: null,
            axes: ZERO_RC
          })
          if (telloConnectedRef.current && lastSentNonZeroRcRef.current) {
            lastSentNonZeroRcRef.current = false
            void window.electrello.tello.sendRc(ZERO_RC)
          }
        }

        rafId = window.requestAnimationFrame(poll)
        return
      }

      const axes = Array.from(pad.axes, (v) => Number(v.toFixed(3)))
      const buttons: RawButtonSnapshot[] = pad.buttons.map((b) => ({
        pressed: b.pressed,
        value: Number(b.value.toFixed(3))
      }))
      const pressedFlags = buttons.map((b) => b.pressed)

      latestRawAxesRef.current = axes
      latestPressedButtonsRef.current = pressedFlags

      // Handle Learn Mode using delta from baseline so latched switches & off-center sliders don't false-trigger.
      const currentLearn = learnTargetRef.current
      if (currentLearn) {
        if (currentLearn.kind === 'axis') {
          let bestIndex = -1
          let bestDelta = LEARN_AXIS_DELTA_THRESHOLD
          for (let i = 0; i < axes.length; i += 1) {
            const baseline = learnBaselineAxesRef.current[i] ?? 0
            const delta = Math.abs(axes[i] - baseline)
            if (delta > bestDelta) {
              bestDelta = delta
              bestIndex = i
            }
          }
          if (bestIndex !== -1) {
            const targetKey = currentLearn.key
            setLearnTarget(null)
            setConfig((prev) => ({
              ...prev,
              axes: {
                ...prev.axes,
                [targetKey]: {
                  ...prev.axes[targetKey],
                  axisIndex: bestIndex
                }
              }
            }))
          }
        } else if (currentLearn.kind === 'button') {
          for (let i = 0; i < pressedFlags.length; i += 1) {
            if (pressedFlags[i] && !learnBaselineButtonsRef.current[i]) {
              const targetKey = currentLearn.key
              setLearnTarget(null)
              setConfig((prev) => ({
                ...prev,
                buttons: {
                  ...prev.buttons,
                  [targetKey]: i
                }
              }))
              break
            }
          }
        }
      } else {
        // Trigger edge-detected flight commands when not in Learn Mode.
        const cfgButtons = configRef.current.buttons
        const prevButtons = prevPressedButtonsRef.current
        const commandMap: Array<[keyof typeof cfgButtons, TelloCommand]> = [
          ['takeoff', 'takeoff'],
          ['land', 'land'],
          ['emergency', 'emergency']
        ]
        for (const [actionKey, cmd] of commandMap) {
          const idx = cfgButtons[actionKey]
          if (idx !== null && pressedFlags[idx] && !prevButtons[idx]) {
            onFlightCommandRef.current?.(cmd)
          }
        }
        const slowIdx = cfgButtons.slowMode
        if (slowIdx !== null && pressedFlags[slowIdx] && !prevButtons[slowIdx]) {
          slowModeActiveRef.current = !slowModeActiveRef.current
          setSlowModeActive(slowModeActiveRef.current)
        }
        const streamIdx = cfgButtons.toggleStream
        if (streamIdx !== null && pressedFlags[streamIdx] && !prevButtons[streamIdx]) {
          onToggleStreamRef.current?.()
        }
        const recordIdx = cfgButtons.toggleRecord
        if (recordIdx !== null && pressedFlags[recordIdx] && !prevButtons[recordIdx]) {
          onToggleRecordRef.current?.()
        }
        const photoIdx = cfgButtons.takePhoto
        if (photoIdx !== null && pressedFlags[photoIdx] && !prevButtons[photoIdx]) {
          onTakePhotoRef.current?.()
        }
        const nightIdx = cfgButtons.toggleNightMode
        if (nightIdx !== null && pressedFlags[nightIdx] && !prevButtons[nightIdx]) {
          onToggleNightModeRef.current?.()
        }
      }

      prevPressedButtonsRef.current = pressedFlags

      const { rc, slowRotateDirection: slowDir } = computeRcInput(
        axes,
        pressedFlags,
        configRef.current,
        slowModeActiveRef.current
      )

      setRawAxes(axes)
      setRawButtons(buttons)
      setMappedRc((prev) => (rcEquals(prev, rc) ? prev : rc))
      setSlowRotateDirection((prev) => (prev === slowDir ? prev : slowDir))

      // Sync joystick state to main process at ~20Hz or on connection/neutral changes.
      const deviceChanged =
        lastSyncedConnectedRef.current !== true ||
        lastSyncedNameRef.current !== pad.id
      const rcChanged = !rcEquals(lastSyncedRcRef.current, rc)
      const dueForSync = now - lastIpcSyncTimeRef.current >= IPC_SYNC_INTERVAL_MS

      if (deviceChanged || (rcChanged && dueForSync)) {
        lastIpcSyncTimeRef.current = now
        lastSyncedConnectedRef.current = true
        lastSyncedNameRef.current = pad.id
        lastSyncedRcRef.current = rc

        void window.electrello.joystick.updateState({
          connected: true,
          name: pad.id,
          axes: rc,
          deadzone: configRef.current.axes.leftRight.deadzone
        })

        if (telloConnectedRef.current) {
          const neutral = isRcNeutral(rc)
          if (!neutral || lastSentNonZeroRcRef.current) {
            lastSentNonZeroRcRef.current = !neutral
            void window.electrello.tello.sendRc(rc)
          }
        }
      }

      rafId = window.requestAnimationFrame(poll)
    }

    rafId = window.requestAnimationFrame(poll)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('gamepadconnected', onConnect)
      window.removeEventListener('gamepaddisconnected', onDisconnect)
    }
  }, [refreshDevices])

  const selectedDevice =
    devices.find((d) => d.index === selectedIndex) ?? null

  return {
    config,
    devices,
    selectedIndex,
    selectedDevice,
    rawAxes,
    rawButtons,
    mappedRc,
    slowModeActive,
    slowRotateDirection,
    learnTarget,
    selectDevice,
    refreshDevices,
    updateAxisBinding,
    updateButtonBinding,
    updateTuning,
    resetConfig,
    toggleSlowMode,
    startLearnAxis,
    startLearnButton,
    cancelLearn
  }
}

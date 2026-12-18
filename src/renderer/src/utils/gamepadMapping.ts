import type {
  AxisBinding,
  ControllerConfig,
  RcAxisKey,
  RcControlInput
} from '@shared/types'

const STORAGE_KEY = 'electrello.controllerConfig.v1'

export const ZERO_RC: RcControlInput = {
  leftRight: 0,
  forwardBackward: 0,
  upDown: 0,
  yaw: 0
}

export const DEFAULT_CONTROLLER_CONFIG: ControllerConfig = {
  preferredDeviceId: null,
  axes: {
    leftRight: {
      axisIndex: 0,
      invert: false,
      deadzone: 0.08,
      sensitivity: 1,
      mode: 'centered'
    },
    forwardBackward: {
      axisIndex: 1,
      invert: true,
      deadzone: 0.08,
      sensitivity: 1,
      mode: 'centered'
    },
    yaw: {
      axisIndex: 5,
      invert: false,
      deadzone: 0.1,
      sensitivity: 1,
      mode: 'centered'
    },
    upDown: {
      axisIndex: 2,
      invert: true,
      deadzone: 0.1,
      sensitivity: 1,
      mode: 'centered'
    }
  },
  buttons: {
    rotateLeftSlow: null,
    rotateRightSlow: null,
    slowMode: null,
    toggleStream: null,
    toggleNightMode: null,
    takeoff: null,
    land: null,
    emergency: null
  },
  slowRotationSpeed: 25,
  slowModeScale: 0.35
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function mapAxisValue(
  rawValue: number | undefined,
  binding: AxisBinding
): number {
  if (rawValue === undefined || Number.isNaN(rawValue)) {
    return 0
  }

  const raw = clamp(rawValue, -1, 1)
  const dz = clamp(binding.deadzone, 0, 0.45)
  const sens = clamp(binding.sensitivity, 0.1, 1)

  if (binding.mode === 'slider') {
    const normalized = binding.invert ? (1 - raw) / 2 : (raw + 1) / 2
    if (normalized <= dz) return 0
    const rescaled = (normalized - dz) / (1 - dz)
    return clamp(Math.round(rescaled * sens * 100), 0, 100)
  }

  const signed = binding.invert ? -raw : raw
  const magnitude = Math.abs(signed)
  if (magnitude <= dz) return 0
  const rescaled = ((magnitude - dz) / (1 - dz)) * Math.sign(signed)
  return clamp(Math.round(rescaled * sens * 100), -100, 100)
}

export interface ComputedRcResult {
  rc: RcControlInput
  slowModeActive: boolean
  slowRotateDirection: -1 | 0 | 1
}

export function computeRcInput(
  rawAxes: readonly number[],
  pressedButtons: readonly boolean[],
  config: ControllerConfig
): ComputedRcResult {
  const axisKeys: RcAxisKey[] = ['leftRight', 'forwardBackward', 'upDown', 'yaw']
  const rc: RcControlInput = { ...ZERO_RC }

  for (const key of axisKeys) {
    const binding = config.axes[key]
    const raw = binding.axisIndex !== null ? rawAxes[binding.axisIndex] : undefined
    rc[key] = mapAxisValue(raw, binding)
  }

  const slowModeActive =
    config.buttons.slowMode !== null &&
    Boolean(pressedButtons[config.buttons.slowMode])

  if (slowModeActive) {
    const scale = clamp(config.slowModeScale, 0.1, 0.8)
    rc.leftRight = Math.round(rc.leftRight * scale)
    rc.forwardBackward = Math.round(rc.forwardBackward * scale)
    rc.upDown = Math.round(rc.upDown * scale)
    rc.yaw = Math.round(rc.yaw * scale)
  }

  const rotLeft =
    config.buttons.rotateLeftSlow !== null &&
    Boolean(pressedButtons[config.buttons.rotateLeftSlow])
  const rotRight =
    config.buttons.rotateRightSlow !== null &&
    Boolean(pressedButtons[config.buttons.rotateRightSlow])

  let slowRotateDirection: -1 | 0 | 1 = 0
  const slowYaw = clamp(Math.round(config.slowRotationSpeed), 5, 80)

  if (rotLeft && !rotRight) {
    rc.yaw = -slowYaw
    slowRotateDirection = -1
  } else if (rotRight && !rotLeft) {
    rc.yaw = slowYaw
    slowRotateDirection = 1
  }

  return { rc, slowModeActive, slowRotateDirection }
}

export function rcEquals(a: RcControlInput, b: RcControlInput): boolean {
  return (
    a.leftRight === b.leftRight &&
    a.forwardBackward === b.forwardBackward &&
    a.upDown === b.upDown &&
    a.yaw === b.yaw
  )
}

export function isRcNeutral(rc: RcControlInput): boolean {
  return (
    rc.leftRight === 0 &&
    rc.forwardBackward === 0 &&
    rc.upDown === 0 &&
    rc.yaw === 0
  )
}

export function loadControllerConfig(): ControllerConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return structuredClone(DEFAULT_CONTROLLER_CONFIG)
    const parsed = JSON.parse(raw) as Partial<ControllerConfig>
    return {
      preferredDeviceId:
        typeof parsed.preferredDeviceId === 'string'
          ? parsed.preferredDeviceId
          : null,
      axes: {
        leftRight: {
          ...DEFAULT_CONTROLLER_CONFIG.axes.leftRight,
          ...parsed.axes?.leftRight
        },
        forwardBackward: {
          ...DEFAULT_CONTROLLER_CONFIG.axes.forwardBackward,
          ...parsed.axes?.forwardBackward
        },
        upDown: {
          ...DEFAULT_CONTROLLER_CONFIG.axes.upDown,
          ...parsed.axes?.upDown
        },
        yaw: {
          ...DEFAULT_CONTROLLER_CONFIG.axes.yaw,
          ...parsed.axes?.yaw
        }
      },
      buttons: {
        ...DEFAULT_CONTROLLER_CONFIG.buttons,
        ...parsed.buttons
      },
      slowRotationSpeed:
        typeof parsed.slowRotationSpeed === 'number'
          ? clamp(parsed.slowRotationSpeed, 5, 80)
          : DEFAULT_CONTROLLER_CONFIG.slowRotationSpeed,
      slowModeScale:
        typeof parsed.slowModeScale === 'number'
          ? clamp(parsed.slowModeScale, 0.1, 0.8)
          : DEFAULT_CONTROLLER_CONFIG.slowModeScale
    }
  } catch {
    return structuredClone(DEFAULT_CONTROLLER_CONFIG)
  }
}

export function saveControllerConfig(config: ControllerConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
  } catch {
    // Ignore storage quota or serialization issues.
  }
}

import { EventEmitter } from 'events'
import type { JoystickState, RcControlInput } from '@shared/types'

const ZERO_AXES: RcControlInput = {
  leftRight: 0,
  forwardBackward: 0,
  upDown: 0,
  yaw: 0
}

/**
 * Groundwork service for tracking joystick connection and normalized RC axes.
 *
 * TODO: Connect this to either:
 *  - The renderer's Web Gamepad API polling loop via IPC, or
 *  - A native Node HID / SDL controller backend in the main process.
 * Once active, pipe non-zero (and neutral fail-safe) axes to `TelloService.sendRc`.
 */
export class JoystickService extends EventEmitter {
  private state: JoystickState = {
    connected: false,
    name: null,
    axes: { ...ZERO_AXES },
    deadzone: 0.08
  }

  getState(): JoystickState {
    return {
      ...this.state,
      axes: { ...this.state.axes }
    }
  }

  updateState(patch: Partial<JoystickState>): JoystickState {
    const prevConnected = this.state.connected

    this.state = {
      ...this.state,
      ...patch,
      axes: patch.axes ? { ...this.state.axes, ...patch.axes } : this.state.axes
    }

    if (prevConnected !== this.state.connected) {
      this.emit(
        'log',
        this.state.connected
          ? `Joystick connected: ${this.state.name ?? 'Unknown device'}`
          : 'Joystick disconnected.'
      )
    }

    const snapshot = this.getState()
    this.emit('state-changed', snapshot)
    return snapshot
  }

  dispose(): void {
    this.removeAllListeners()
  }
}

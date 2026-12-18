import { EventEmitter } from 'events'
import type {
  CommandResult,
  RcControlInput,
  TelloCommand,
  TelloState
} from '@shared/types'

const DEFAULT_TELLO_HOST = '192.168.10.1'
const DEFAULT_COMMAND_PORT = 8889
const DEFAULT_STATE_PORT = 8890
const DEFAULT_VIDEO_PORT = 11111

function clampRc(value: number): number {
  return Math.max(-100, Math.min(100, Math.round(value)))
}

/**
 * Groundwork service for communicating with the Ryze Tello drone over UDP.
 *
 * TODO: Wire Node's `dgram` UDP sockets:
 *  - Send SDK commands (e.g. `command`, `takeoff`, `land`, `rc a b c d`) to host:8889
 *  - Listen on local port 8890 for telemetry packets and update `state.telemetry`
 */
export class TelloService extends EventEmitter {
  private state: TelloState = {
    status: 'disconnected',
    host: DEFAULT_TELLO_HOST,
    commandPort: DEFAULT_COMMAND_PORT,
    statePort: DEFAULT_STATE_PORT,
    videoPort: DEFAULT_VIDEO_PORT,
    streaming: false,
    telemetry: {
      battery: null,
      heightCm: null,
      tempC: null,
      flightTimeSec: null,
      pitch: 0,
      roll: 0,
      yaw: 0
    },
    lastError: null
  }

  getState(): TelloState {
    return {
      ...this.state,
      telemetry: { ...this.state.telemetry }
    }
  }

  async connect(): Promise<CommandResult> {
    if (this.state.status === 'connected') {
      return { ok: true, message: 'Already connected (stub).' }
    }

    this.setState({ status: 'connecting', lastError: null })
    this.emitLog(
      `Connecting to Tello at ${this.state.host}:${this.state.commandPort} (stub)...`
    )

    // TODO: Open UDP socket, send "command", and await "ok" response.
    this.setState({
      status: 'connected',
      lastError: null
    })
    this.emitLog('Tello service ready in stub mode (no UDP socket bound yet).')

    return { ok: true, message: 'Connected (stub mode).' }
  }

  async disconnect(): Promise<CommandResult> {
    if (this.state.status === 'disconnected') {
      return { ok: true, message: 'Already disconnected.' }
    }

    // TODO: Close UDP command & state sockets cleanly.
    this.setState({
      status: 'disconnected',
      streaming: false,
      lastError: null
    })
    this.emitLog('Disconnected from Tello.')

    return { ok: true, message: 'Disconnected.' }
  }

  async sendCommand(command: TelloCommand): Promise<CommandResult> {
    if (this.state.status !== 'connected') {
      const message = `Ignored "${command}": Tello is not connected.`
      this.emitLog(message)
      return { ok: false, message }
    }

    // TODO: Transmit UTF-8 command packet via UDP to host:commandPort.
    if (command === 'streamon') {
      this.setState({ streaming: true })
    } else if (command === 'streamoff') {
      this.setState({ streaming: false })
    }
    const message = `[stub] Queued command: ${command}`
    this.emitLog(message)
    return { ok: true, message }
  }

  async sendRc(input: RcControlInput): Promise<CommandResult> {
    if (this.state.status !== 'connected') {
      return { ok: false, message: 'Tello is not connected.' }
    }

    const a = clampRc(input.leftRight)
    const b = clampRc(input.forwardBackward)
    const c = clampRc(input.upDown)
    const d = clampRc(input.yaw)

    // TODO: Send `rc ${a} ${b} ${c} ${d}` via UDP without blocking the control loop.
    return { ok: true, message: `[stub] rc ${a} ${b} ${c} ${d}` }
  }

  dispose(): void {
    // TODO: Ensure UDP sockets are closed on app quit.
    this.removeAllListeners()
  }

  private setState(patch: Partial<TelloState>): void {
    this.state = {
      ...this.state,
      ...patch
    }
    this.emit('state-changed', this.getState())
  }

  private emitLog(message: string): void {
    this.emit('log', message)
  }
}

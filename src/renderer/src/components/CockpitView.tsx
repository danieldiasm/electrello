import { useState } from 'react'
import type { RcControlInput, TelloCommand, TelloState } from '@shared/types'
import { ArtificialHorizon } from './ArtificialHorizon'

interface CockpitViewProps {
  tello: TelloState | null
  liveAxes: RcControlInput
  slowModeActive: boolean
  onConnect: () => void
  onDisconnect: () => void
  onSendCommand: (command: TelloCommand) => void
}

export function CockpitView({
  tello,
  liveAxes,
  slowModeActive,
  onConnect,
  onDisconnect,
  onSendCommand
}: CockpitViewProps) {
  const [stickPreview, setStickPreview] = useState(false)

  const isConnected = tello?.status === 'connected'
  const isStreaming = Boolean(tello?.streaming)

  const pitch = stickPreview
    ? (-liveAxes.forwardBackward / 100) * 28
    : (tello?.telemetry.pitch ?? 0)
  const roll = stickPreview
    ? (liveAxes.leftRight / 100) * 35
    : (tello?.telemetry.roll ?? 0)
  const yaw = stickPreview
    ? (liveAxes.yaw / 100) * 90
    : (tello?.telemetry.yaw ?? 0)

  const battery = tello?.telemetry.battery
  const heightCm = tello?.telemetry.heightCm
  const tempC = tello?.telemetry.tempC
  const flightTimeSec = tello?.telemetry.flightTimeSec

  return (
    <div className="cockpit-panel">
      <div className="cockpit-grid">
        {/* Primary Camera Feed Viewport */}
        <section className="cockpit-card cockpit-card--camera">
          <div className="cockpit-card__header">
            <div>
              <h2>Optical Camera Feed</h2>
              <span className="cockpit-sub mono">
                H.264 UDP :{tello?.videoPort ?? 11111}
              </span>
            </div>
            <div className="button-row">
              {!isConnected ? (
                <button
                  type="button"
                  className="cockpit-btn cockpit-btn--accent"
                  onClick={onConnect}
                >
                  Connect Tello
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className={`cockpit-btn ${isStreaming ? 'cockpit-btn--active' : 'cockpit-btn--accent'}`}
                    onClick={() =>
                      onSendCommand(isStreaming ? 'streamoff' : 'streamon')
                    }
                  >
                    {isStreaming ? 'Stop Stream' : 'Start Stream'}
                  </button>
                  <button
                    type="button"
                    className="cockpit-btn"
                    onClick={onDisconnect}
                  >
                    Disconnect
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="camera-viewport">
            <canvas
              className="camera-canvas"
              aria-label="Ryze Tello live camera feed canvas"
            />
            <div className="camera-hud" aria-hidden="true">
              <div className="camera-hud__corners" />
              <div className="camera-hud__reticle" />
              <div className="camera-hud__top-left mono">
                <span
                  className={`hud-dot ${isStreaming ? 'hud-dot--live' : ''}`}
                />
                {isStreaming ? 'VIDEO STREAM ACTIVE (STUB)' : 'VIDEO STANDBY'}
              </div>
              <div className="camera-hud__top-right mono">
                {slowModeActive ? 'SLOW MODE' : 'NORMAL RATE'}
              </div>
            </div>

            <div className="camera-placeholder">
              <strong>
                {isStreaming
                  ? 'Awaiting H.264 frames on UDP :11111'
                  : 'Camera feed standby'}
              </strong>
              <p>
                {isConnected
                  ? 'Toggle Start Stream to send "streamon". Once the UDP H.264 decoder is wired in TelloService, live video will render onto this canvas.'
                  : 'Connect to the Ryze Tello to enable the live video stream and flight commands.'}
              </p>
            </div>
          </div>

          <div className="cockpit-command-strip">
            <button
              type="button"
              className="cockpit-btn"
              disabled={!isConnected}
              onClick={() => onSendCommand('takeoff')}
            >
              Takeoff
            </button>
            <button
              type="button"
              className="cockpit-btn"
              disabled={!isConnected}
              onClick={() => onSendCommand('land')}
            >
              Land
            </button>
            <button
              type="button"
              className="cockpit-btn cockpit-btn--danger"
              disabled={!isConnected}
              onClick={() => onSendCommand('emergency')}
            >
              Emergency Stop
            </button>

            <div className="cockpit-rc-mini mono">
              <span>L/R {liveAxes.leftRight}</span>
              <span>F/B {liveAxes.forwardBackward}</span>
              <span>THR {liveAxes.upDown}</span>
              <span>YAW {liveAxes.yaw}</span>
            </div>
          </div>
        </section>

        {/* Right Instrument Stack: Artificial Horizon + Essential Telemetry */}
        <div className="cockpit-sidebar">
          <section className="cockpit-card">
            <div className="cockpit-card__header">
              <div>
                <h2>Artificial Horizon</h2>
                <span className="cockpit-sub mono">
                  {stickPreview ? 'STICK PREVIEW' : 'TELLO IMU (UDP :8890)'}
                </span>
              </div>
              <button
                type="button"
                className={`cockpit-btn cockpit-btn--sm ${stickPreview ? 'cockpit-btn--active' : ''}`}
                onClick={() => setStickPreview((prev) => !prev)}
                title="Test the artificial horizon with your joystick axes before connecting a real Tello"
              >
                {stickPreview ? 'Use IMU' : 'Stick Preview'}
              </button>
            </div>

            <ArtificialHorizon
              pitch={pitch}
              roll={roll}
              yaw={yaw}
              isPreview={stickPreview}
            />
          </section>

          <section className="cockpit-card">
            <div className="cockpit-card__header">
              <h2>Essential Telemetry</h2>
              <span className="cockpit-sub mono">
                {tello?.status.toUpperCase() ?? 'OFFLINE'}
              </span>
            </div>

            <div className="cockpit-telemetry-grid">
              <div className="cockpit-gauge">
                <span className="cockpit-gauge__label">Battery</span>
                <span
                  className={`cockpit-gauge__value mono ${battery != null && battery <= 20 ? 'cockpit-gauge__value--warn' : ''}`}
                >
                  {battery != null ? `${battery}%` : '—'}
                </span>
              </div>
              <div className="cockpit-gauge">
                <span className="cockpit-gauge__label">Height</span>
                <span className="cockpit-gauge__value mono">
                  {heightCm != null ? `${heightCm} cm` : '—'}
                </span>
              </div>
              <div className="cockpit-gauge">
                <span className="cockpit-gauge__label">Temperature</span>
                <span className="cockpit-gauge__value mono">
                  {tempC != null ? `${tempC} °C` : '—'}
                </span>
              </div>
              <div className="cockpit-gauge">
                <span className="cockpit-gauge__label">Flight Time</span>
                <span className="cockpit-gauge__value mono">
                  {flightTimeSec != null ? `${flightTimeSec} s` : '—'}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

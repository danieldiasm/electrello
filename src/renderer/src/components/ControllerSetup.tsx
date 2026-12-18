import type {
  AxisBinding,
  AxisInputMode,
  ButtonActionKey,
  ControllerConfig,
  GamepadDeviceInfo,
  RcAxisKey,
  RcControlInput
} from '@shared/types'
import type { LearnTarget, RawButtonSnapshot } from '../hooks/useGamepad'

interface ControllerSetupProps {
  config: ControllerConfig
  devices: GamepadDeviceInfo[]
  selectedIndex: number | null
  selectedDevice: GamepadDeviceInfo | null
  rawAxes: number[]
  rawButtons: RawButtonSnapshot[]
  mappedRc: RcControlInput
  slowModeActive: boolean
  slowRotateDirection: -1 | 0 | 1
  learnTarget: LearnTarget
  onSelectDevice: (index: number | null) => void
  onRefreshDevices: () => void
  onUpdateAxis: (key: RcAxisKey, patch: Partial<AxisBinding>) => void
  onUpdateButton: (key: ButtonActionKey, buttonIndex: number | null) => void
  onUpdateTuning: (
    patch: Partial<Pick<ControllerConfig, 'slowRotationSpeed' | 'slowModeScale'>>
  ) => void
  onResetConfig: () => void
  onStartLearnAxis: (key: RcAxisKey) => void
  onStartLearnButton: (key: ButtonActionKey) => void
  onCancelLearn: () => void
}

const AXIS_METADATA: Array<{
  key: RcAxisKey
  label: string
  hint: string
}> = [
  {
    key: 'leftRight',
    label: 'Direction — Left / Right',
    hint: 'Roll / strafe axis (stick X)'
  },
  {
    key: 'forwardBackward',
    label: 'Direction — Forward / Back',
    hint: 'Pitch axis (stick Y)'
  },
  {
    key: 'yaw',
    label: 'Rudder — Yaw Rotation',
    hint: 'Twist grip or rudder axis'
  },
  {
    key: 'upDown',
    label: 'Throttle — Altitude (Up / Down)',
    hint: 'Throttle lever or slider'
  }
]

const BUTTON_METADATA: Array<{
  key: ButtonActionKey
  label: string
  hint: string
}> = [
  {
    key: 'rotateLeftSlow',
    label: 'Rotate Left (Slow CCW)',
    hint: 'Hold for slow counter-clockwise yaw'
  },
  {
    key: 'rotateRightSlow',
    label: 'Rotate Right (Slow CW)',
    hint: 'Hold for slow clockwise yaw'
  },
  {
    key: 'slowMode',
    label: 'Normal / Slow Mode (Toggle)',
    hint: 'Press to switch between Normal (green) and Slow (red) rate'
  },
  {
    key: 'toggleStream',
    label: 'Start / Stop Video Feed',
    hint: 'Press to toggle camera stream on or off'
  },
  {
    key: 'toggleRecord',
    label: 'Start / Stop Recording',
    hint: 'Press to record live video feed to MP4'
  },
  {
    key: 'takePhoto',
    label: 'Take Photo',
    hint: 'Press to snap a JPEG picture from the video feed'
  },
  {
    key: 'toggleNightMode',
    label: 'Cockpit Night Mode',
    hint: 'Press to toggle dark teal & amber backlit dials'
  },
  {
    key: 'takeoff',
    label: 'Takeoff',
    hint: 'Press to send takeoff command'
  },
  {
    key: 'land',
    label: 'Land',
    hint: 'Press to send land command'
  },
  {
    key: 'emergency',
    label: 'Emergency Stop',
    hint: 'Press for immediate motor cutoff'
  }
]

function AxisBar({
  value,
  mode = 'centered'
}: {
  value: number
  mode?: AxisInputMode
}) {
  if (mode === 'slider') {
    const pct = Math.max(0, Math.min(100, value))
    return (
      <div className="axis-bar">
        <div className="axis-bar__fill axis-bar__fill--slider" style={{ width: `${pct}%` }} />
      </div>
    )
  }

  const clamped = Math.max(-100, Math.min(100, value))
  const left = clamped >= 0 ? 50 : 50 + clamped / 2
  const width = Math.abs(clamped) / 2

  return (
    <div className="axis-bar">
      <div className="axis-bar__center" />
      <div
        className="axis-bar__fill"
        style={{ left: `${left}%`, width: `${width}%` }}
      />
    </div>
  )
}

export function ControllerSetup({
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
  onSelectDevice,
  onRefreshDevices,
  onUpdateAxis,
  onUpdateButton,
  onUpdateTuning,
  onResetConfig,
  onStartLearnAxis,
  onStartLearnButton,
  onCancelLearn
}: ControllerSetupProps) {
  const axisOptionCount = Math.max(rawAxes.length, 10)
  const buttonOptionCount = Math.max(rawButtons.length, 24)

  const stickXPercent = 50 + mappedRc.leftRight / 2
  const stickYPercent = 50 - mappedRc.forwardBackward / 2

  return (
    <div className="setup-layout">
      {/* Device Selector */}
      <section className="card card--wide">
        <div className="card-header-row">
          <div>
            <h2>Controller Selection</h2>
            <p className="muted">
              Choose an active USB/Bluetooth controller. Move a stick or press
              any button if your controller doesn&apos;t appear yet.
            </p>
          </div>
          <div className="button-row">
            <button
              type="button"
              className="btn"
              onClick={onRefreshDevices}
            >
              Scan Controllers
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onResetConfig}
            >
              Reset Defaults
            </button>
          </div>
        </div>

        <div className="device-selector-row">
          <label className="field-label" htmlFor="controller-select">
            Active Controller
          </label>
          <select
            id="controller-select"
            className="select-input"
            value={selectedIndex === null ? '' : String(selectedIndex)}
            onChange={(e) => {
              const val = e.target.value
              onSelectDevice(val === '' ? null : Number(val))
            }}
          >
            <option value="">
              {devices.length === 0
                ? 'No controllers detected'
                : 'None (controller disabled)'}
            </option>
            {devices.map((device) => (
              <option key={device.index} value={String(device.index)}>
                [#{device.index}] {device.id} ({device.axesCount} axes,{' '}
                {device.buttonsCount} buttons)
              </option>
            ))}
          </select>
        </div>

        {selectedDevice && (
          <div className="device-meta">
            <span>
              <strong>Detected:</strong> {selectedDevice.id}
            </span>
            <span>
              <strong>Axes:</strong> {selectedDevice.axesCount}
            </span>
            <span>
              <strong>Buttons:</strong> {selectedDevice.buttonsCount}
            </span>
            <span>
              <strong>Mapping:</strong> {selectedDevice.mapping}
            </span>
          </div>
        )}
      </section>

      {/* Mapped RC Visual Preview + Raw Inspector */}
      <section className="card">
        <h2>Mapped Flight Output</h2>
        <div className="flight-preview">
          <div className="stick-pad-wrapper">
            <div className="stick-pad" aria-label="Mapped direction stick preview">
              <div className="stick-pad__crosshair-h" />
              <div className="stick-pad__crosshair-v" />
              <div
                className="stick-pad__dot"
                style={{
                  left: `${stickXPercent}%`,
                  top: `${stickYPercent}%`
                }}
              />
            </div>
            <span className="muted stick-pad-caption">
              L/R {mappedRc.leftRight} · F/B {mappedRc.forwardBackward}
            </span>
          </div>

          <div className="rc-bars-stack">
            <div className="rc-bar-row">
              <div className="rc-bar-label">
                <span>Throttle (Up/Down)</span>
                <span className="mono">{mappedRc.upDown}</span>
              </div>
              <AxisBar value={mappedRc.upDown} mode={config.axes.upDown.mode} />
            </div>

            <div className="rc-bar-row">
              <div className="rc-bar-label">
                <span>Rudder (Yaw)</span>
                <span className="mono">{mappedRc.yaw}</span>
              </div>
              <AxisBar value={mappedRc.yaw} mode="centered" />
            </div>

            <div className="status-pills">
              <span
                className={`pill ${slowModeActive ? 'pill--active' : ''}`}
              >
                Slow Mode: {slowModeActive ? 'ON' : 'OFF'}
              </span>
              <span
                className={`pill ${slowRotateDirection !== 0 ? 'pill--active' : ''}`}
              >
                Slow Rotate:{' '}
                {slowRotateDirection === -1
                  ? 'LEFT'
                  : slowRotateDirection === 1
                    ? 'RIGHT'
                    : 'IDLE'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Live Raw Axes & Buttons Inspector (like joy.cpl) */}
      <section className="card">
        <h2>Live Raw Input Monitor</h2>
        {!selectedDevice ? (
          <p className="muted">
            Select a connected controller above to inspect raw axes and buttons
            in real time.
          </p>
        ) : (
          <div className="raw-monitor">
            <div>
              <h3>Raw Axes ({rawAxes.length})</h3>
              <div className="raw-axes-list">
                {rawAxes.map((value, idx) => (
                  <div key={idx} className="raw-axis-item">
                    <span className="raw-axis-name mono">Axis {idx}</span>
                    <AxisBar value={Math.round(value * 100)} mode="centered" />
                    <span className="raw-axis-val mono">
                      {value.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3>Raw Buttons ({rawButtons.length})</h3>
              <div className="raw-buttons-grid">
                {rawButtons.map((btn, idx) => (
                  <div
                    key={idx}
                    className={`raw-btn-led ${btn.pressed ? 'raw-btn-led--on' : ''}`}
                    title={`Button ${idx + 1} (index ${idx}) · value ${btn.value.toFixed(2)}`}
                  >
                    {idx + 1}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Axis Mapping Configuration */}
      <section className="card card--wide">
        <div className="card-header-row">
          <div>
            <h2>Axis Mapping &amp; Calibration</h2>
            <p className="muted">
              Click <strong>Detect</strong> and move a stick, twist rudder, or
              throttle slider to bind automatically. Use <strong>Slider</strong>{' '}
              mode for levers that rest at one end.
            </p>
          </div>
          {learnTarget?.kind === 'axis' && (
            <button
              type="button"
              className="btn btn--danger"
              onClick={onCancelLearn}
            >
              Cancel Detect
            </button>
          )}
        </div>

        <div className="axis-config-list">
          {AXIS_METADATA.map(({ key, label, hint }) => {
            const binding = config.axes[key]
            const isLearning =
              learnTarget?.kind === 'axis' && learnTarget.key === key
            const rawVal =
              binding.axisIndex !== null ? rawAxes[binding.axisIndex] : undefined
            const outVal = mappedRc[key]

            return (
              <div
                key={key}
                className={`axis-config-row ${isLearning ? 'axis-config-row--learning' : ''}`}
              >
                <div className="axis-config-info">
                  <strong>{label}</strong>
                  <span className="muted">{hint}</span>
                </div>

                <div className="axis-config-controls">
                  <select
                    className="select-input select-input--compact"
                    aria-label={`${label} axis`}
                    value={
                      binding.axisIndex === null
                        ? ''
                        : String(binding.axisIndex)
                    }
                    onChange={(e) => {
                      const val = e.target.value
                      onUpdateAxis(key, {
                        axisIndex: val === '' ? null : Number(val)
                      })
                    }}
                  >
                    <option value="">Unbound</option>
                    {Array.from({ length: axisOptionCount }, (_, idx) => (
                      <option key={idx} value={String(idx)}>
                        Axis {idx}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className={`btn btn--sm ${isLearning ? 'btn--primary' : ''}`}
                    disabled={!selectedDevice}
                    onClick={() =>
                      isLearning ? onCancelLearn() : onStartLearnAxis(key)
                    }
                  >
                    {isLearning ? 'Move axis...' : 'Detect'}
                  </button>

                  <select
                    className="select-input select-input--compact"
                    aria-label={`${label} mode`}
                    value={binding.mode}
                    onChange={(e) =>
                      onUpdateAxis(key, {
                        mode: e.target.value as AxisInputMode
                      })
                    }
                  >
                    <option value="centered">Centered (-100..100)</option>
                    <option value="slider">Slider (0..100)</option>
                  </select>

                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={binding.invert}
                      onChange={(e) =>
                        onUpdateAxis(key, { invert: e.target.checked })
                      }
                    />
                    Invert
                  </label>

                  <label className="range-field">
                    <span>DZ {Math.round(binding.deadzone * 100)}%</span>
                    <input
                      type="range"
                      min={0}
                      max={0.35}
                      step={0.01}
                      value={binding.deadzone}
                      onChange={(e) =>
                        onUpdateAxis(key, {
                          deadzone: Number(e.target.value)
                        })
                      }
                    />
                  </label>

                  <label className="range-field">
                    <span>Scale {Math.round(binding.sensitivity * 100)}%</span>
                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.05}
                      value={binding.sensitivity}
                      onChange={(e) =>
                        onUpdateAxis(key, {
                          sensitivity: Number(e.target.value)
                        })
                      }
                    />
                  </label>
                </div>

                <div className="axis-config-preview">
                  <AxisBar value={outVal} mode={binding.mode} />
                  <span className="mono axis-preview-num">
                    {outVal}
                    {rawVal !== undefined ? ` (${rawVal.toFixed(2)})` : ''}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Button Bindings & Slow-Speed Settings */}
      <section className="card card--wide">
        <div className="card-header-row">
          <div>
            <h2>Buttons &amp; Slow-Speed Controls</h2>
            <p className="muted">
              Bind rotation buttons for gentle yaw adjustments, a precision slow
              mode, and quick flight commands. Button numbers match Windows
              controller test numbering (1-based).
            </p>
          </div>
          {learnTarget?.kind === 'button' && (
            <button
              type="button"
              className="btn btn--danger"
              onClick={onCancelLearn}
            >
              Cancel Detect
            </button>
          )}
        </div>

        <div className="tuning-row">
          <label className="tuning-slider">
            <div className="rc-bar-label">
              <span>Slow Rotation Button Speed</span>
              <span className="mono">{config.slowRotationSpeed}% yaw</span>
            </div>
            <input
              type="range"
              min={5}
              max={60}
              step={1}
              value={config.slowRotationSpeed}
              onChange={(e) =>
                onUpdateTuning({ slowRotationSpeed: Number(e.target.value) })
              }
            />
          </label>

          <label className="tuning-slider">
            <div className="rc-bar-label">
              <span>Precision / Slow Mode Scale</span>
              <span className="mono">
                {Math.round(config.slowModeScale * 100)}% stick speed
              </span>
            </div>
            <input
              type="range"
              min={0.15}
              max={0.75}
              step={0.05}
              value={config.slowModeScale}
              onChange={(e) =>
                onUpdateTuning({ slowModeScale: Number(e.target.value) })
              }
            />
          </label>
        </div>

        <div className="button-bindings-grid">
          {BUTTON_METADATA.map(({ key, label, hint }) => {
            const boundIdx = config.buttons[key]
            const isLearning =
              learnTarget?.kind === 'button' && learnTarget.key === key
            const isPressed =
              boundIdx !== null && Boolean(rawButtons[boundIdx]?.pressed)

            return (
              <div
                key={key}
                className={`button-binding-card ${isLearning ? 'axis-config-row--learning' : ''} ${isPressed ? 'button-binding-card--pressed' : ''}`}
              >
                <div className="button-binding-head">
                  <div>
                    <strong>{label}</strong>
                    <p className="muted">{hint}</p>
                  </div>
                  <span
                    className={`pill ${isPressed ? 'pill--active' : ''}`}
                  >
                    {boundIdx !== null
                      ? isPressed
                        ? `B${boundIdx + 1} ACTIVE`
                        : `B${boundIdx + 1}`
                      : 'Unbound'}
                  </span>
                </div>

                <div className="button-binding-actions">
                  <select
                    className="select-input select-input--compact"
                    aria-label={`${label} button`}
                    value={boundIdx === null ? '' : String(boundIdx)}
                    onChange={(e) => {
                      const val = e.target.value
                      onUpdateButton(key, val === '' ? null : Number(val))
                    }}
                  >
                    <option value="">Unbound</option>
                    {Array.from({ length: buttonOptionCount }, (_, idx) => (
                      <option key={idx} value={String(idx)}>
                        Button {idx + 1} (idx {idx})
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className={`btn btn--sm ${isLearning ? 'btn--primary' : ''}`}
                    disabled={!selectedDevice}
                    onClick={() =>
                      isLearning ? onCancelLearn() : onStartLearnButton(key)
                    }
                  >
                    {isLearning ? 'Press button...' : 'Detect'}
                  </button>

                  {boundIdx !== null && (
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => onUpdateButton(key, null)}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

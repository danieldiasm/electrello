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
import { AircraftSwitch } from './CockpitInstruments'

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
  nightMode: boolean
  onToggleNightMode: () => void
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
  code: string
  label: string
  hint: string
}> = [
  {
    key: 'leftRight',
    code: 'CH-1 ROLL',
    label: 'Direction — Left / Right',
    hint: 'Lateral cyclic / stick X'
  },
  {
    key: 'forwardBackward',
    code: 'CH-2 PITCH',
    label: 'Direction — Forward / Back',
    hint: 'Longitudinal cyclic / stick Y'
  },
  {
    key: 'yaw',
    code: 'CH-3 YAW',
    label: 'Rudder — Yaw Rotation',
    hint: 'Twist grip or rudder pedals'
  },
  {
    key: 'upDown',
    code: 'CH-4 COLL',
    label: 'Throttle — Altitude (Up / Down)',
    hint: 'Collective lever or throttle slider'
  }
]

const BUTTON_METADATA: Array<{
  key: ButtonActionKey
  code: string
  label: string
  hint: string
  danger?: boolean
}> = [
  {
    key: 'rotateLeftSlow',
    code: 'YAW-L',
    label: 'Rotate Left (Slow CCW)',
    hint: 'Hold for slow counter-clockwise yaw'
  },
  {
    key: 'rotateRightSlow',
    code: 'YAW-R',
    label: 'Rotate Right (Slow CW)',
    hint: 'Hold for slow clockwise yaw'
  },
  {
    key: 'slowMode',
    code: 'RATE',
    label: 'Normal / Slow Mode (Toggle)',
    hint: 'Press to switch Normal (green) / Slow (red)'
  },
  {
    key: 'toggleStream',
    code: 'VID',
    label: 'Start / Stop Video Feed',
    hint: 'Press to toggle optical camera stream'
  },
  {
    key: 'toggleRecord',
    code: 'REC',
    label: 'Start / Stop Recording',
    hint: 'Press to record live video feed to MP4'
  },
  {
    key: 'takePhoto',
    code: 'SNAP',
    label: 'Take Photo',
    hint: 'Press to snap JPEG frame to Pictures'
  },
  {
    key: 'toggleNightMode',
    code: 'NVG',
    label: 'Cockpit Night Mode',
    hint: 'Press to toggle dark teal & amber backlight'
  },
  {
    key: 'takeoff',
    code: 'TOFF',
    label: 'Takeoff',
    hint: 'Press to command launch / hover'
  },
  {
    key: 'land',
    code: 'LAND',
    label: 'Land',
    hint: 'Press to command vertical descent'
  },
  {
    key: 'emergency',
    code: 'FIRE',
    label: 'Emergency Stop',
    hint: 'Immediate motor cutoff (guarded action)',
    danger: true
  }
]

function AvionicsBar({
  value,
  mode = 'centered'
}: {
  value: number
  mode?: AxisInputMode
}) {
  if (mode === 'slider') {
    const pct = Math.max(0, Math.min(100, value))
    return (
      <div className="av-bar">
        <div
          className="av-bar__fill av-bar__fill--slider"
          style={{ width: `${pct}%` }}
        />
      </div>
    )
  }

  const clamped = Math.max(-100, Math.min(100, value))
  const left = clamped >= 0 ? 50 : 50 + clamped / 2
  const width = Math.abs(clamped) / 2

  return (
    <div className="av-bar">
      <div className="av-bar__center" />
      <div
        className="av-bar__fill"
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
  nightMode,
  onToggleNightMode,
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

  const stickX = 100 + (mappedRc.leftRight / 100) * 74
  const stickY = 100 - (mappedRc.forwardBackward / 100) * 74

  return (
    <div className="cockpit-panel avionics-setup">
      {/* Top Panel: HOTAS Bus & Master Switches */}
      <section className="cockpit-card">
        <div className="cockpit-card__header">
          <div>
            <h2>HOTAS / Controller Bus</h2>
            <span className="cockpit-sub mono">
              {selectedDevice
                ? `ONLINE · ${selectedDevice.axesCount} AXES · ${selectedDevice.buttonsCount} SWITCHES`
                : 'STANDBY — MOVE STICK OR PRESS ANY BUTTON TO WAKE USB HID'}
            </span>
          </div>

          <div className="cockpit-switch-bank">
            <AircraftSwitch
              label="SCAN"
              subLabel={`${devices.length} BUS`}
              ledColor="cyan"
              active={devices.length > 0}
              title="Re-scan connected USB/Bluetooth game controllers"
              onClick={onRefreshDevices}
            />
            <AircraftSwitch
              label="NIGHT"
              subLabel={nightMode ? 'ON' : 'DAY'}
              ledColor="amber"
              active={nightMode}
              title="Toggle Night Mode (darker Soviet teal + amber backlit instrumentation)"
              onClick={onToggleNightMode}
            />
            <AircraftSwitch
              label="RESET"
              subLabel="DFLT"
              ledColor="amber"
              active={false}
              title="Reset axis and button mappings to factory defaults"
              onClick={onResetConfig}
            />
          </div>
        </div>

        <div className="av-selector-bay">
          <label className="av-bay-label mono" htmlFor="controller-select">
            ACTIVE INPUT UNIT
          </label>
          <select
            id="controller-select"
            className="av-select mono"
            value={selectedIndex === null ? '' : String(selectedIndex)}
            onChange={(e) => {
              const val = e.target.value
              onSelectDevice(val === '' ? null : Number(val))
            }}
          >
            <option value="">
              {devices.length === 0
                ? 'NO CONTROLLERS DETECTED ON HID BUS'
                : 'OFFLINE (CONTROLLER DISABLED)'}
            </option>
            {devices.map((device) => (
              <option key={device.index} value={String(device.index)}>
                [BUS #{device.index}] {device.id} ({device.axesCount} AXES /{' '}
                {device.buttonsCount} BTN)
              </option>
            ))}
          </select>

          {selectedDevice && (
            <div className="av-spec-strip mono">
              <span>ID: {selectedDevice.id}</span>
              <span>MAP: {selectedDevice.mapping.toUpperCase()}</span>
              <span>AXES: {selectedDevice.axesCount}</span>
              <span>BTNS: {selectedDevice.buttonsCount}</span>
            </div>
          )}
        </div>
      </section>

      {/* Middle Row: Jane's MFD Cyclic/Collective Scope + Raw HID Diagnostics */}
      <div className="av-two-col">
        <section className="cockpit-card">
          <div className="cockpit-card__header">
            <div>
              <h2>Flight Control MFD</h2>
              <span className="cockpit-sub mono">
                MAPPED TELLO RC OUTPUT (-100..+100)
              </span>
            </div>
            <div className="av-lamp-strip mono">
              <span
                className={`av-lamp ${!slowModeActive ? 'av-lamp--green' : 'av-lamp--red'}`}
              >
                <span className="av-lamp__dot" />
                {slowModeActive ? 'SLOW RATE' : 'NORM RATE'}
              </span>
              {slowRotateDirection !== 0 && (
                <span className="av-lamp av-lamp--amber">
                  <span className="av-lamp__dot" />
                  TRIM {slowRotateDirection === -1 ? 'CCW' : 'CW'}
                </span>
              )}
            </div>
          </div>

          <div className="av-mfd-layout">
            {/* Jane's CRT / MFD Vector Cyclic Scope */}
            <div className="av-scope-bezel">
              <svg
                viewBox="0 0 200 200"
                className="av-scope-svg"
                role="img"
                aria-label={`Mapped stick position: roll ${mappedRc.leftRight}, pitch ${mappedRc.forwardBackward}`}
              >
                <rect
                  x="2"
                  y="2"
                  width="196"
                  height="196"
                  rx="10"
                  className="av-scope-screen"
                />
                {/* Radar calibration rings */}
                <circle cx="100" cy="100" r="74" className="av-scope-grid" />
                <circle cx="100" cy="100" r="46" className="av-scope-grid" />
                <circle cx="100" cy="100" r="18" className="av-scope-grid" />
                <line x1="20" y1="100" x2="180" y2="100" className="av-scope-grid" />
                <line x1="100" y1="20" x2="100" y2="180" className="av-scope-grid" />

                {/* Vector line from center to stick position */}
                <line
                  x1="100"
                  y1="100"
                  x2={stickX}
                  y2={stickY}
                  className="av-scope-vector"
                />

                {/* Target pip */}
                <circle cx={stickX} cy={stickY} r="7" className="av-scope-pip-ring" />
                <circle cx={stickX} cy={stickY} r="3" className="av-scope-pip" />

                {/* Corner CRT legends */}
                <text x="12" y="18" className="av-scope-text mono">
                  CYCLIC X/Y
                </text>
                <text x="188" y="18" textAnchor="end" className="av-scope-text mono">
                  {slowModeActive ? 'SLOW' : '100%'}
                </text>
                <text x="12" y="190" className="av-scope-text mono">
                  R:{mappedRc.leftRight}
                </text>
                <text x="188" y="190" textAnchor="end" className="av-scope-text mono">
                  P:{mappedRc.forwardBackward}
                </text>
              </svg>
            </div>

            <div className="av-mfd-bars">
              <div className="av-mfd-channel">
                <div className="av-mfd-channel__head mono">
                  <span>ROLL (L/R)</span>
                  <strong>{mappedRc.leftRight}</strong>
                </div>
                <AvionicsBar value={mappedRc.leftRight} mode="centered" />
              </div>

              <div className="av-mfd-channel">
                <div className="av-mfd-channel__head mono">
                  <span>PITCH (F/B)</span>
                  <strong>{mappedRc.forwardBackward}</strong>
                </div>
                <AvionicsBar value={mappedRc.forwardBackward} mode="centered" />
              </div>

              <div className="av-mfd-channel">
                <div className="av-mfd-channel__head mono">
                  <span>THROTTLE (U/D)</span>
                  <strong>{mappedRc.upDown}</strong>
                </div>
                <AvionicsBar
                  value={mappedRc.upDown}
                  mode={config.axes.upDown.mode}
                />
              </div>

              <div className="av-mfd-channel">
                <div className="av-mfd-channel__head mono">
                  <span>RUDDER (YAW)</span>
                  <strong>{mappedRc.yaw}</strong>
                </div>
                <AvionicsBar value={mappedRc.yaw} mode="centered" />
              </div>
            </div>
          </div>
        </section>

        {/* Live Raw HID Telemetry Diagnostics */}
        <section className="cockpit-card">
          <div className="cockpit-card__header">
            <div>
              <h2>Raw HID Diagnostics</h2>
              <span className="cockpit-sub mono">
                {selectedDevice
                  ? `LIVE MONITOR · ${rawAxes.length} AXES · ${rawButtons.length} SWITCHES`
                  : 'NO ACTIVE DEVICE'}
              </span>
            </div>
          </div>

          {!selectedDevice ? (
            <div className="av-empty-bay mono">
              CONNECT &amp; SELECT A CONTROLLER ABOVE TO INSPECT RAW AXES AND
              SWITCH MATRIX.
            </div>
          ) : (
            <div className="av-raw-bay">
              <div className="av-raw-section">
                <span className="av-bay-label mono">
                  ANALOG AXES ({rawAxes.length})
                </span>
                <div className="av-raw-axes">
                  {rawAxes.map((value, idx) => (
                    <div key={idx} className="av-raw-axis-row mono">
                      <span className="av-raw-axis-id">AX-{idx}</span>
                      <AvionicsBar
                        value={Math.round(value * 100)}
                        mode="centered"
                      />
                      <span className="av-raw-axis-val">
                        {value >= 0 ? '+' : ''}
                        {value.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="av-raw-section">
                <span className="av-bay-label mono">
                  SWITCH MATRIX ({rawButtons.length})
                </span>
                <div className="av-led-matrix">
                  {rawButtons.map((btn, idx) => (
                    <div
                      key={idx}
                      className={`av-matrix-lamp mono ${btn.pressed ? 'av-matrix-lamp--on' : ''}`}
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
      </div>

      {/* Axis Mapping & Calibration Console */}
      <section className="cockpit-card">
        <div className="cockpit-card__header">
          <div>
            <h2>Axis Calibration Matrix</h2>
            <span className="cockpit-sub mono">
              PRESS DETECT &amp; MOVE STICK / TWIST / SLIDER TO AUTO-BIND ·
              SLIDER MODE FOR ZERO-AT-END LEVERS
            </span>
          </div>
          {learnTarget?.kind === 'axis' && (
            <button
              type="button"
              className="cockpit-btn cockpit-btn--danger"
              onClick={onCancelLearn}
            >
              ABORT DETECT
            </button>
          )}
        </div>

        <div className="av-axis-list">
          {AXIS_METADATA.map(({ key, code, label, hint }) => {
            const binding = config.axes[key]
            const isLearning =
              learnTarget?.kind === 'axis' && learnTarget.key === key
            const rawVal =
              binding.axisIndex !== null ? rawAxes[binding.axisIndex] : undefined
            const outVal = mappedRc[key]

            return (
              <div
                key={key}
                className={`av-axis-row ${isLearning ? 'av-row--learning' : ''}`}
              >
                <div className="av-axis-title">
                  <span className="av-ch-tag mono">{code}</span>
                  <div>
                    <strong>{label}</strong>
                    <span className="av-row-hint">{hint}</span>
                  </div>
                </div>

                <div className="av-axis-controls">
                  <select
                    className="av-select av-select--sm mono"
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
                    <option value="">UNBOUND</option>
                    {Array.from({ length: axisOptionCount }, (_, idx) => (
                      <option key={idx} value={String(idx)}>
                        AXIS {idx}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className={`av-korry-mini mono ${isLearning ? 'av-korry-mini--armed' : ''}`}
                    disabled={!selectedDevice}
                    onClick={() =>
                      isLearning ? onCancelLearn() : onStartLearnAxis(key)
                    }
                  >
                    <span className="av-korry-mini__led" />
                    {isLearning ? 'MOVE AXIS' : 'DETECT'}
                  </button>

                  <select
                    className="av-select av-select--sm mono"
                    aria-label={`${label} mode`}
                    value={binding.mode}
                    onChange={(e) =>
                      onUpdateAxis(key, {
                        mode: e.target.value as AxisInputMode
                      })
                    }
                  >
                    <option value="centered">CENTER (-100..100)</option>
                    <option value="slider">SLIDER (0..100)</option>
                  </select>

                  <button
                    type="button"
                    className={`av-korry-mini mono ${binding.invert ? 'av-korry-mini--on' : ''}`}
                    aria-pressed={binding.invert}
                    onClick={() =>
                      onUpdateAxis(key, { invert: !binding.invert })
                    }
                  >
                    <span className="av-korry-mini__led" />
                    INV
                  </button>

                  <label className="av-slider-field mono">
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

                  <label className="av-slider-field mono">
                    <span>GAIN {Math.round(binding.sensitivity * 100)}%</span>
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

                <div className="av-axis-meter">
                  <AvionicsBar value={outVal} mode={binding.mode} />
                  <span className="av-meter-readout mono">
                    OUT {outVal}
                    {rawVal !== undefined ? ` · RAW ${rawVal.toFixed(2)}` : ''}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Switch & Command Bindings Console */}
      <section className="cockpit-card">
        <div className="cockpit-card__header">
          <div>
            <h2>Switch &amp; Fire-Control Bindings</h2>
            <span className="cockpit-sub mono">
              1-BASED WINDOWS SWITCH NUMBERING · SLOW TRIM &amp; PRECISION RATE
              TUNING
            </span>
          </div>
          {learnTarget?.kind === 'button' && (
            <button
              type="button"
              className="cockpit-btn cockpit-btn--danger"
              onClick={onCancelLearn}
            >
              ABORT DETECT
            </button>
          )}
        </div>

        <div className="av-tuning-bay">
          <label className="av-tuning-control">
            <div className="av-mfd-channel__head mono">
              <span>SLOW ROTATION BUTTON YAW RATE</span>
              <strong>{config.slowRotationSpeed}% YAW</strong>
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

          <label className="av-tuning-control">
            <div className="av-mfd-channel__head mono">
              <span>SLOW MODE STICK GAIN SCALE</span>
              <strong>{Math.round(config.slowModeScale * 100)}% GAIN</strong>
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

        <div className="av-bindings-grid">
          {BUTTON_METADATA.map(({ key, code, label, hint, danger }) => {
            const boundIdx = config.buttons[key]
            const isLearning =
              learnTarget?.kind === 'button' && learnTarget.key === key
            const isPressed =
              boundIdx !== null && Boolean(rawButtons[boundIdx]?.pressed)

            return (
              <div
                key={key}
                className={`av-binding-module ${danger ? 'av-binding-module--danger' : ''} ${isLearning ? 'av-row--learning' : ''} ${isPressed ? 'av-binding-module--pressed' : ''}`}
              >
                <div className="av-binding-head">
                  <div className="av-binding-meta">
                    <span
                      className={`av-ch-tag mono ${danger ? 'av-ch-tag--danger' : ''}`}
                    >
                      {code}
                    </span>
                    <div>
                      <strong>{label}</strong>
                      <span className="av-row-hint">{hint}</span>
                    </div>
                  </div>
                  <span
                    className={`av-lamp mono ${isPressed ? (danger ? 'av-lamp--red' : 'av-lamp--green') : boundIdx !== null ? 'av-lamp--amber' : ''}`}
                  >
                    <span className="av-lamp__dot" />
                    {boundIdx !== null ? `B${boundIdx + 1}` : 'NONE'}
                  </span>
                </div>

                <div className="av-binding-actions">
                  <select
                    className="av-select av-select--sm mono"
                    aria-label={`${label} button`}
                    value={boundIdx === null ? '' : String(boundIdx)}
                    onChange={(e) => {
                      const val = e.target.value
                      onUpdateButton(key, val === '' ? null : Number(val))
                    }}
                  >
                    <option value="">UNBOUND</option>
                    {Array.from({ length: buttonOptionCount }, (_, idx) => (
                      <option key={idx} value={String(idx)}>
                        BTN {idx + 1} (IDX {idx})
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className={`av-korry-mini mono ${isLearning ? 'av-korry-mini--armed' : ''}`}
                    disabled={!selectedDevice}
                    onClick={() =>
                      isLearning ? onCancelLearn() : onStartLearnButton(key)
                    }
                  >
                    <span className="av-korry-mini__led" />
                    {isLearning ? 'PRESS BTN' : 'DETECT'}
                  </button>

                  {boundIdx !== null && (
                    <button
                      type="button"
                      className="av-korry-mini mono"
                      onClick={() => onUpdateButton(key, null)}
                    >
                      CLR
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

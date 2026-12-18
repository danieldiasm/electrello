import type {
  LogEntry,
  NetworkInterfaceOption,
  RcControlInput,
  TelloCommand,
  TelloMode,
  TelloState
} from '@shared/types'

interface FlightDashboardMpdProps {
  tello: TelloState | null
  networkInterfaces: NetworkInterfaceOption[]
  controllerName: string | null
  liveAxes: RcControlInput
  slowModeActive: boolean
  slowRotateDirection: -1 | 0 | 1
  logs: LogEntry[]
  nightMode: boolean
  onToggleNightMode: () => void
  onSetMode: (mode: TelloMode) => void
  onRefreshNetworkInterfaces: () => void
  onSelectNetworkInterface: (address: string | null, name: string | null) => void
  onConnect: () => void
  onDisconnect: () => void
  onSendCommand: (command: TelloCommand) => void
  onOpenCockpit: () => void
  onOpenControllerSetup: () => void
}

function OsbKey({
  lit = false,
  title,
  onClick,
  disabled = false
}: {
  lit?: boolean
  title?: string
  onClick?: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className={`mpd-osb ${lit ? 'mpd-osb--lit' : ''}`}
      title={title}
      disabled={disabled || !onClick}
      onClick={onClick}
    >
      <span className="mpd-osb__cap" />
      <span className="mpd-osb__pin" aria-hidden="true" />
    </button>
  )
}

/**
 * Faint phosphor wireframe blueprint of a Ryze Tello (top-down + front view)
 * inspired by the AH-64D helicopter blueprint behind the Jane's Longbow 2 MPD.
 */
function TelloBlueprintBg() {
  return (
    <svg
      viewBox="0 0 800 500"
      className="mpd-blueprint"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* Left side: Top-down quadcopter Tello schematic */}
      <g
        transform="translate(215 245)"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        {/* Cross arms */}
        <line x1="-115" y1="-115" x2="115" y2="115" strokeWidth="6" opacity="0.55" />
        <line x1="115" y1="-115" x2="-115" y2="115" strokeWidth="6" opacity="0.55" />
        <line x1="-115" y1="-115" x2="115" y2="115" strokeWidth="1.5" />
        <line x1="115" y1="-115" x2="-115" y2="115" strokeWidth="1.5" />

        {/* Central fuselage shell */}
        <rect x="-34" y="-56" width="68" height="112" rx="18" strokeWidth="2" />
        <rect x="-24" y="-44" width="48" height="88" rx="12" opacity="0.65" />
        {/* Camera nose */}
        <rect x="-14" y="-64" width="28" height="10" rx="3" />
        <circle cx="0" cy="-59" r="3" />
        {/* Battery bay & cooling vents */}
        <line x1="-16" y1="-10" x2="16" y2="-10" />
        <line x1="-16" y1="0" x2="16" y2="0" />
        <line x1="-16" y1="10" x2="16" y2="10" />
        <line x1="-16" y1="20" x2="16" y2="20" />
        {/* Centerline crosshair */}
        <line x1="0" y1="-155" x2="0" y2="155" strokeDasharray="5 5" opacity="0.45" />
        <line x1="-165" y1="0" x2="165" y2="0" strokeDasharray="5 5" opacity="0.45" />

        {/* 4 Prop guards & rotors */}
        {[
          [-115, -115],
          [115, -115],
          [-115, 115],
          [115, 115]
        ].map(([rx, ry], idx) => (
          <g key={idx} transform={`translate(${rx} ${ry})`}>
            <circle cx="0" cy="0" r="64" strokeDasharray="8 4" opacity="0.7" />
            <circle cx="0" cy="0" r="56" strokeWidth="1.6" />
            <circle cx="0" cy="0" r="12" strokeWidth="1.8" />
            <circle cx="0" cy="0" r="4" />
            <line x1="-52" y1="-10" x2="52" y2="10" strokeWidth="2.5" opacity="0.6" />
            <line x1="-10" y1="52" x2="10" y2="-52" strokeWidth="1.2" opacity="0.35" />
          </g>
        ))}
      </g>

      {/* Right side: Front elevation Tello schematic */}
      <g
        transform="translate(575 275)"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        {/* Top rotor blades */}
        <line x1="-165" y1="-56" x2="-35" y2="-56" strokeWidth="2.5" />
        <line x1="35" y1="-56" x2="165" y2="-56" strokeWidth="2.5" />
        <rect x="-108" y="-56" width="16" height="26" rx="3" />
        <rect x="92" y="-56" width="16" height="26" rx="3" />
        {/* Prop guard side arcs */}
        <path d="M -175 -56 L -175 -38 L -108 -30" opacity="0.7" />
        <path d="M 175 -56 L 175 -38 L 108 -30" opacity="0.7" />
        {/* Main body front silhouette */}
        <path d="M -98 -32 L -46 -32 L -36 -46 L 36 -46 L 46 -32 L 98 -32 L 98 -18 L 46 -12 L 36 16 L -36 16 L -46 -12 L -98 -18 Z" strokeWidth="2" />
        {/* Optical camera lens */}
        <circle cx="0" cy="-16" r="16" strokeWidth="2" />
        <circle cx="0" cy="-16" r="10" />
        <circle cx="0" cy="-16" r="4" />
        {/* Status LED + antennas */}
        <rect x="-26" y="-20" width="6" height="8" rx="1" />
        <rect x="20" y="-20" width="6" height="8" rx="1" />
        {/* Landing skids / motor pods */}
        <rect x="-106" y="-30" width="12" height="58" rx="4" />
        <rect x="94" y="-30" width="12" height="58" rx="4" />
        {/* Downward VPS sensors */}
        <circle cx="-14" cy="16" r="4" />
        <circle cx="14" cy="16" r="4" />
        {/* Ground datum & altitude range rays */}
        <line x1="-185" y1="30" x2="185" y2="30" strokeDasharray="6 4" opacity="0.45" />
        <line x1="-14" y1="20" x2="-48" y2="95" strokeDasharray="3 4" opacity="0.35" />
        <line x1="14" y1="20" x2="48" y2="95" strokeDasharray="3 4" opacity="0.35" />
      </g>
    </svg>
  )
}

export function FlightDashboardMpd({
  tello,
  networkInterfaces,
  controllerName,
  liveAxes,
  slowModeActive,
  slowRotateDirection,
  logs,
  nightMode,
  onToggleNightMode,
  onSetMode,
  onRefreshNetworkInterfaces,
  onSelectNetworkInterface,
  onConnect,
  onDisconnect,
  onSendCommand,
  onOpenCockpit,
  onOpenControllerSetup
}: FlightDashboardMpdProps) {
  const mode: TelloMode = tello?.mode ?? 'live'
  const isConnected = tello?.status === 'connected'
  const isConnecting = tello?.status === 'connecting'
  const isLocked = isConnected || isConnecting

  return (
    <div className="mpd-stage">
      <div className="mpd-bezel">
        {/* Top bezel bar: Rotary Knobs + 6 Top OSB buttons */}
        <div className="mpd-bezel-top">
          <button
            type="button"
            className={`mpd-knob-group ${nightMode ? 'mpd-knob-group--night' : ''}`}
            onClick={onToggleNightMode}
            title="Toggle Day / Night CRT illumination"
          >
            <span className="mpd-knob">
              <span className="mpd-knob__notch" />
            </span>
            <span className="mpd-bezel-engraving mono">
              <span>NIGHT</span>
              <small>SYM BRT</small>
            </span>
          </button>

          <div className="mpd-osb-row mpd-osb-row--top">
            <OsbKey
              lit={mode === 'live'}
              disabled={isLocked}
              title="Select Live UDP Mode"
              onClick={() => onSetMode('live')}
            />
            <OsbKey
              lit={mode === 'simulation'}
              disabled={isLocked}
              title="Select Simulation Mode"
              onClick={() => onSetMode('simulation')}
            />
            <OsbKey
              lit={false}
              disabled={mode === 'simulation'}
              title="Refresh Network Adapters"
              onClick={onRefreshNetworkInterfaces}
            />
            <OsbKey
              lit={isConnected}
              title={isConnected ? 'Disconnect Tello' : 'Connect Tello'}
              onClick={isConnected ? onDisconnect : onConnect}
            />
            <OsbKey
              lit={Boolean(tello?.streaming)}
              disabled={!isConnected}
              title="Toggle Video Stream"
              onClick={() =>
                onSendCommand(tello?.streaming ? 'streamoff' : 'streamon')
              }
            />
            <OsbKey
              lit={nightMode}
              title="Toggle Night Mode"
              onClick={onToggleNightMode}
            />
          </div>

          <div className="mpd-knob-group mpd-knob-group--right" aria-hidden="true">
            <span className="mpd-bezel-engraving mono">
              <span>CON</span>
              <small>BRT</small>
            </span>
            <span className="mpd-knob mpd-knob--right">
              <span className="mpd-knob__notch" />
            </span>
          </div>
        </div>

        {/* Middle bezel row: Left OSB bank + CRT Screen + Right OSB bank */}
        <div className="mpd-bezel-middle">
          <div className="mpd-bezel-side mpd-bezel-side--left">
            <div className="mpd-osb-col mpd-osb-col--left">
              <OsbKey
                lit={mode === 'live'}
                disabled={isLocked}
                title="Live UDP Mode"
                onClick={() => onSetMode('live')}
              />
              <OsbKey
                lit={mode === 'simulation'}
                disabled={isLocked}
                title="Simulation Mode"
                onClick={() => onSetMode('simulation')}
              />
              <OsbKey
                lit={tello?.localAddress === null}
                disabled={isLocked || mode === 'simulation'}
                title="Auto Network Routing"
                onClick={() => onSelectNetworkInterface(null, null)}
              />
              <OsbKey
                lit={Boolean(
                  networkInterfaces[0] &&
                    tello?.localAddress === networkInterfaces[0].address
                )}
                disabled={
                  isLocked ||
                  mode === 'simulation' ||
                  !networkInterfaces[0]
                }
                title={
                  networkInterfaces[0]
                    ? `Bind ${networkInterfaces[0].name}`
                    : 'No NIC #1'
                }
                onClick={
                  networkInterfaces[0]
                    ? () =>
                        onSelectNetworkInterface(
                          networkInterfaces[0].address,
                          networkInterfaces[0].name
                        )
                    : undefined
                }
              />
              <OsbKey
                lit={Boolean(
                  networkInterfaces[1] &&
                    tello?.localAddress === networkInterfaces[1].address
                )}
                disabled={
                  isLocked ||
                  mode === 'simulation' ||
                  !networkInterfaces[1]
                }
                title={
                  networkInterfaces[1]
                    ? `Bind ${networkInterfaces[1].name}`
                    : 'No NIC #2'
                }
                onClick={
                  networkInterfaces[1]
                    ? () =>
                        onSelectNetworkInterface(
                          networkInterfaces[1].address,
                          networkInterfaces[1].name
                        )
                    : undefined
                }
              />
              <OsbKey
                lit={false}
                disabled={mode === 'simulation'}
                title="Rescan Network Interfaces"
                onClick={onRefreshNetworkInterfaces}
              />
            </div>

            <div className="mpd-corner-keys">
              <button
                type="button"
                className="mpd-mode-key mono"
                onClick={onOpenControllerSetup}
                title="Open Controller / HOTAS Setup"
              >
                FCR
              </button>
              <button
                type="button"
                className="mpd-mode-key mono"
                disabled={!isConnected}
                onClick={() => onSendCommand('emergency')}
                title="Emergency Motor Cutoff"
              >
                WPN
              </button>
            </div>
          </div>

          {/* Pitch-Black Phosphor CRT Display */}
          <div className="mpd-crt">
            <TelloBlueprintBg />

            <div className="mpd-crt-header mono">
              <span className="mpd-arrow" aria-hidden="true">
                ──▶
              </span>
              <h2 className="mpd-crt-title">FLIGHT DASHBOARD</h2>
              <span className="mpd-arrow" aria-hidden="true">
                ◀──
              </span>
            </div>

            <div className="mpd-vector-frame">
              {/* Decorative inward tick marks matching Longbow 2 CRT frame */}
              <div className="mpd-frame-ticks mpd-frame-ticks--left" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="mpd-frame-ticks mpd-frame-ticks--right" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>

              <div className="mpd-crt-grid mono">
                {/* Left Column: Mode & Network Adapter Radio Lists */}
                <div className="mpd-col">
                  <div className="mpd-section">
                    <div className="mpd-section-title">DATALINK MODE</div>
                    <button
                      type="button"
                      className={`mpd-radio ${mode === 'live' ? 'mpd-radio--active' : ''}`}
                      disabled={isLocked}
                      onClick={() => onSetMode('live')}
                    >
                      <span className="mpd-radio__ring" />
                      <span>LIVE UDP ({tello?.host ?? '192.168.10.1'})</span>
                    </button>
                    <button
                      type="button"
                      className={`mpd-radio ${mode === 'simulation' ? 'mpd-radio--active' : ''}`}
                      disabled={isLocked}
                      onClick={() => onSetMode('simulation')}
                    >
                      <span className="mpd-radio__ring" />
                      <span>SIMULATION (VIRTUAL 10HZ)</span>
                    </button>
                  </div>

                  <div className="mpd-section">
                    <div className="mpd-section-row">
                      <span className="mpd-section-title">NETWORK ADAPTER</span>
                      <button
                        type="button"
                        className="mpd-inline-cmd"
                        disabled={mode === 'simulation'}
                        onClick={onRefreshNetworkInterfaces}
                      >
                        [SCAN NIC]
                      </button>
                    </div>

                    <div className="mpd-nic-list">
                      <button
                        type="button"
                        className={`mpd-radio ${tello?.localAddress === null ? 'mpd-radio--active' : ''}`}
                        disabled={isLocked || mode === 'simulation'}
                        onClick={() => onSelectNetworkInterface(null, null)}
                      >
                        <span className="mpd-radio__ring" />
                        <span>AUTO (OS DEFAULT ROUTING)</span>
                      </button>

                      {networkInterfaces.map((nic) => {
                        const selected = tello?.localAddress === nic.address
                        return (
                          <button
                            key={`${nic.name}-${nic.address}`}
                            type="button"
                            className={`mpd-radio ${selected ? 'mpd-radio--active' : ''} ${nic.isTelloSubnet ? 'mpd-radio--highlight' : ''}`}
                            disabled={isLocked || mode === 'simulation'}
                            onClick={() =>
                              onSelectNetworkInterface(nic.address, nic.name)
                            }
                          >
                            <span className="mpd-radio__ring" />
                            <span>
                              {nic.name.toUpperCase()} — {nic.address}
                              {nic.isTelloSubnet ? ' [TELLO]' : ''}
                            </span>
                          </button>
                        )
                      })}

                      {tello?.localAddress &&
                        !networkInterfaces.some(
                          (nic) => nic.address === tello.localAddress
                        ) && (
                          <div className="mpd-radio mpd-radio--active">
                            <span className="mpd-radio__ring" />
                            <span>
                              {(tello.interfaceName ?? 'NIC').toUpperCase()} —{' '}
                              {tello.localAddress} [OFFLINE]
                            </span>
                          </div>
                        )}
                    </div>
                  </div>

                  <div className="mpd-section">
                    <div className="mpd-section-title">FLIGHT COMMANDS</div>
                    <div className="mpd-cmd-list">
                      <button
                        type="button"
                        className="mpd-radio"
                        disabled={!isConnected}
                        onClick={() => onSendCommand('takeoff')}
                      >
                        <span className="mpd-radio__box">
                          {tello?.inAir ? '■' : ' '}
                        </span>
                        <span>TAKEOFF / LAUNCH</span>
                      </button>
                      <button
                        type="button"
                        className="mpd-radio"
                        disabled={!isConnected}
                        onClick={() => onSendCommand('land')}
                      >
                        <span className="mpd-radio__box">
                          {isConnected && !tello?.inAir ? '■' : ' '}
                        </span>
                        <span>LAND / RECOVER</span>
                      </button>
                      <button
                        type="button"
                        className="mpd-radio mpd-radio--danger"
                        disabled={!isConnected}
                        onClick={() => onSendCommand('emergency')}
                      >
                        <span className="mpd-radio__box">!</span>
                        <span>EMERGENCY MOTOR CUT</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Column: Telemetry, HOTAS Status & Comms Log */}
                <div className="mpd-col">
                  <div className="mpd-section">
                    <div className="mpd-section-row">
                      <span className="mpd-section-title">AIRFRAME TELEMETRY</span>
                      <span className="mpd-status-tag">
                        {mode === 'simulation' ? 'SIM · ' : ''}
                        {(tello?.status ?? 'OFFLINE').toUpperCase()}
                      </span>
                    </div>

                    <div className="mpd-telemetry-rows">
                      <div className="mpd-kv">
                        <span>PORTS</span>
                        <span>
                          CMD {tello?.commandPort ?? 8889} · STM{' '}
                          {tello?.statePort ?? 8890} · VID{' '}
                          {tello?.videoPort ?? 11111}
                        </span>
                      </div>
                      <div className="mpd-kv">
                        <span>BATTERY</span>
                        <span>
                          {tello?.telemetry.battery != null
                            ? `${tello.telemetry.battery}%`
                            : '---%'}
                        </span>
                      </div>
                      <div className="mpd-kv">
                        <span>ALTITUDE</span>
                        <span>
                          {tello?.telemetry.heightCm != null
                            ? `${tello.telemetry.heightCm} CM`
                            : '--- CM'}
                        </span>
                      </div>
                      <div className="mpd-kv">
                        <span>CORE TEMP</span>
                        <span>
                          {tello?.telemetry.tempC != null
                            ? `${tello.telemetry.tempC} °C`
                            : '-- °C'}
                        </span>
                      </div>
                      <div className="mpd-kv">
                        <span>FLIGHT TIME</span>
                        <span>
                          {tello?.telemetry.flightTimeSec != null
                            ? `${tello.telemetry.flightTimeSec} SEC`
                            : '--- SEC'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mpd-section">
                    <div className="mpd-section-row">
                      <span className="mpd-section-title">HOTAS INPUT BUS</span>
                      <button
                        type="button"
                        className="mpd-inline-cmd"
                        onClick={onOpenControllerSetup}
                      >
                        [CONFIG]
                      </button>
                    </div>
                    <div className="mpd-hotas-name">
                      {controllerName
                        ? controllerName.toUpperCase()
                        : 'NO CONTROLLER BOUND'}
                    </div>
                    <div className="mpd-axes-strip">
                      <span>L/R {liveAxes.leftRight}</span>
                      <span>F/B {liveAxes.forwardBackward}</span>
                      <span>THR {liveAxes.upDown}</span>
                      <span>YAW {liveAxes.yaw}</span>
                    </div>
                    <div className="mpd-axes-strip">
                      <span>
                        RATE: {slowModeActive ? 'SLOW PRECISION' : 'NORMAL 100%'}
                      </span>
                      {slowRotateDirection !== 0 && (
                        <span>
                          TRIM {slowRotateDirection === -1 ? 'CCW' : 'CW'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mpd-section mpd-section--log">
                    <div className="mpd-section-title">COMMS / EVENT LOG</div>
                    {tello?.lastError && (
                      <div className="mpd-error-line">
                        ERR: {tello.lastError.toUpperCase()}
                      </div>
                    )}
                    <div className="mpd-log-box">
                      {logs.length === 0 ? (
                        <div className="mpd-log-empty">
                          AWAITING DATALINK HANDSHAKE...
                        </div>
                      ) : (
                        logs.slice(0, 8).map((entry) => (
                          <div key={entry.id} className="mpd-log-line">
                            <span>
                              {new Date(entry.timestamp).toLocaleTimeString()}
                            </span>{' '}
                            <span>[{entry.source.toUpperCase()}]</span>{' '}
                            <span>{entry.message.toUpperCase()}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom CRT action pills + Longbow scale bar */}
            <div className="mpd-crt-footer mono">
              <button
                type="button"
                className="mpd-crt-pill"
                disabled={isConnecting}
                onClick={isConnected ? onDisconnect : onConnect}
              >
                {isConnecting
                  ? 'LINKING...'
                  : isConnected
                    ? mode === 'simulation'
                      ? 'STOP SIM'
                      : 'DISCONNECT'
                    : mode === 'simulation'
                      ? 'START SIM'
                      : 'CONNECT'}
              </button>

              <div className="mpd-crt-scale" aria-hidden="true">
                <span>||||||||</span>
                <span className="mpd-crt-scale__tri">▲</span>
                <span>||||||||</span>
              </div>

              <button
                type="button"
                className="mpd-crt-pill"
                onClick={onOpenCockpit}
              >
                COCKPIT
              </button>
            </div>
          </div>

          <div className="mpd-bezel-side mpd-bezel-side--right">
            <div className="mpd-osb-col mpd-osb-col--right">
              <OsbKey
                lit={isConnected}
                disabled={!isConnected}
                title="Takeoff"
                onClick={() => onSendCommand('takeoff')}
              />
              <OsbKey
                lit={isConnected && !tello?.inAir}
                disabled={!isConnected}
                title="Land"
                onClick={() => onSendCommand('land')}
              />
              <OsbKey
                lit={false}
                disabled={!isConnected}
                title="Emergency Motor Cut"
                onClick={() => onSendCommand('emergency')}
              />
              <OsbKey
                lit={Boolean(tello?.streaming)}
                disabled={!isConnected}
                title="Start / Stop Video Feed"
                onClick={() =>
                  onSendCommand(tello?.streaming ? 'streamoff' : 'streamon')
                }
              />
              <OsbKey
                lit={false}
                title="Open Cockpit View"
                onClick={onOpenCockpit}
              />
              <OsbKey
                lit={false}
                title="Open Controller Setup"
                onClick={onOpenControllerSetup}
              />
            </div>

            <div className="mpd-corner-keys">
              <button
                type="button"
                className="mpd-mode-key mono"
                onClick={onOpenCockpit}
                title="Switch to Optical Cockpit (VID)"
              >
                VID
              </button>
              <button
                type="button"
                className="mpd-mode-key mono"
                onClick={onOpenControllerSetup}
                title="Switch to Controller Setup (COM)"
              >
                COM
              </button>
            </div>
          </div>
        </div>

        {/* Bottom bezel bar: TSD + 6 Bottom OSB buttons + A/C */}
        <div className="mpd-bezel-bottom">
          <button
            type="button"
            className="mpd-mode-key mono"
            onClick={onOpenCockpit}
            title="Tactical Cockpit View"
          >
            TSD
          </button>

          <div className="mpd-osb-row mpd-osb-row--bottom">
            <OsbKey
              lit={isConnected}
              disabled={isConnecting}
              title={isConnected ? 'Disconnect' : 'Connect'}
              onClick={isConnected ? onDisconnect : onConnect}
            />
            <OsbKey
              lit={mode === 'live'}
              disabled={isLocked}
              title="Live Mode"
              onClick={() => onSetMode('live')}
            />
            <OsbKey
              lit={mode === 'simulation'}
              disabled={isLocked}
              title="Simulation Mode"
              onClick={() => onSetMode('simulation')}
            />
            <OsbKey
              lit={nightMode}
              title="Toggle Night Mode"
              onClick={onToggleNightMode}
            />
            <OsbKey
              lit={false}
              title="Open Cockpit"
              onClick={onOpenCockpit}
            />
            <OsbKey
              lit={false}
              title="Open Controller Setup"
              onClick={onOpenControllerSetup}
            />
          </div>

          <button
            type="button"
            className="mpd-mode-key mono"
            onClick={onOpenControllerSetup}
            title="Aircraft / Controller Setup"
          >
            A/C
          </button>
        </div>
      </div>
    </div>
  )
}

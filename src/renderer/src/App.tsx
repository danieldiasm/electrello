import { useState } from 'react'
import { CockpitView } from './components/CockpitView'
import { ControllerSetup } from './components/ControllerSetup'
import { useElectrello } from './hooks/useElectrello'
import { useGamepad } from './hooks/useGamepad'

type ActiveTab = 'dashboard' | 'cockpit' | 'controller'

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard')

  const {
    appInfo,
    tello,
    joystick,
    logs,
    connectTello,
    disconnectTello,
    sendCommand
  } = useElectrello()

  const isConnected = tello?.status === 'connected'

  const gamepad = useGamepad({
    telloConnected: isConnected,
    onFlightCommand: (cmd) => {
      void sendCommand(cmd)
    }
  })

  const controllerConnected =
    gamepad.selectedDevice !== null || Boolean(joystick?.connected)
  const controllerLabel =
    gamepad.selectedDevice?.id ?? joystick?.name ?? 'none'
  const liveAxes = gamepad.selectedDevice
    ? gamepad.mappedRc
    : (joystick?.axes ?? {
        leftRight: 0,
        forwardBackward: 0,
        upDown: 0,
        yaw: 0
      })

  return (
    <div
      className={`app-shell ${activeTab === 'cockpit' ? 'app-shell--cockpit' : ''}`}
    >
      <header className="app-header">
        <div>
          <h1>Electrello</h1>
          <p className="subtitle">Ryze Tello Joystick Ground Station</p>
        </div>

        <nav className="tab-bar" aria-label="Main sections">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'dashboard' ? 'tab-btn--active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            Flight Dashboard
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'cockpit' ? 'tab-btn--active' : ''}`}
            onClick={() => setActiveTab('cockpit')}
          >
            Cockpit
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'controller' ? 'tab-btn--active' : ''}`}
            onClick={() => setActiveTab('controller')}
          >
            Controller Setup
            {gamepad.devices.length > 0 && (
              <span className="tab-count">{gamepad.devices.length}</span>
            )}
          </button>
        </nav>

        <div className="header-badges">
          <span className={`badge badge--${tello?.status ?? 'disconnected'}`}>
            Tello: {tello?.status ?? 'loading'}
          </span>
          <span
            className={`badge ${controllerConnected ? 'badge--connected' : 'badge--disconnected'}`}
            title={controllerLabel}
          >
            Joystick:{' '}
            {controllerConnected
              ? controllerLabel.length > 26
                ? `${controllerLabel.slice(0, 26)}…`
                : controllerLabel
              : 'none'}
          </span>
        </div>
      </header>

      {activeTab === 'dashboard' ? (
        <main className="dashboard-grid">
          <section className="card">
            <h2>Tello Connection</h2>
            <dl className="kv-list">
              <div>
                <dt>Host</dt>
                <dd>{tello?.host ?? '192.168.10.1'}</dd>
              </div>
              <div>
                <dt>Command / State Ports</dt>
                <dd>
                  {tello
                    ? `${tello.commandPort} / ${tello.statePort}`
                    : '8889 / 8890'}
                </dd>
              </div>
            </dl>

            <div className="button-row">
              {isConnected ? (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => void disconnectTello()}
                >
                  Disconnect
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => void connectTello()}
                >
                  Connect (Stub)
                </button>
              )}
            </div>

            <h3>Flight Commands</h3>
            <div className="button-row">
              <button
                type="button"
                className="btn"
                disabled={!isConnected}
                onClick={() => void sendCommand('takeoff')}
              >
                Takeoff
              </button>
              <button
                type="button"
                className="btn"
                disabled={!isConnected}
                onClick={() => void sendCommand('land')}
              >
                Land
              </button>
              <button
                type="button"
                className="btn btn--danger"
                disabled={!isConnected}
                onClick={() => void sendCommand('emergency')}
              >
                Emergency Stop
              </button>
            </div>
          </section>

          <section className="card">
            <h2>Telemetry</h2>
            <div className="metric-grid">
              <div className="metric">
                <span className="metric-label">Battery</span>
                <span className="metric-value">
                  {tello?.telemetry.battery != null
                    ? `${tello.telemetry.battery}%`
                    : '—'}
                </span>
              </div>
              <div className="metric">
                <span className="metric-label">Height</span>
                <span className="metric-value">
                  {tello?.telemetry.heightCm != null
                    ? `${tello.telemetry.heightCm} cm`
                    : '—'}
                </span>
              </div>
              <div className="metric">
                <span className="metric-label">Temperature</span>
                <span className="metric-value">
                  {tello?.telemetry.tempC != null
                    ? `${tello.telemetry.tempC} °C`
                    : '—'}
                </span>
              </div>
              <div className="metric">
                <span className="metric-label">Flight Time</span>
                <span className="metric-value">
                  {tello?.telemetry.flightTimeSec != null
                    ? `${tello.telemetry.flightTimeSec} s`
                    : '—'}
                </span>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-header-row">
              <h2>Joystick Input</h2>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => setActiveTab('controller')}
              >
                Configure
              </button>
            </div>
            <p className="muted">
              {gamepad.selectedDevice
                ? gamepad.selectedDevice.id
                : 'No controller selected. Open Controller Setup to pick and bind a device.'}
            </p>
            <div className="metric-grid">
              <div className="metric">
                <span className="metric-label">Left / Right</span>
                <span className="metric-value">{liveAxes.leftRight}</span>
              </div>
              <div className="metric">
                <span className="metric-label">Fwd / Back</span>
                <span className="metric-value">{liveAxes.forwardBackward}</span>
              </div>
              <div className="metric">
                <span className="metric-label">Throttle (Up/Down)</span>
                <span className="metric-value">{liveAxes.upDown}</span>
              </div>
              <div className="metric">
                <span className="metric-label">Rudder (Yaw)</span>
                <span className="metric-value">{liveAxes.yaw}</span>
              </div>
            </div>
            {(gamepad.slowModeActive || gamepad.slowRotateDirection !== 0) && (
              <div className="status-pills">
                {gamepad.slowModeActive && (
                  <span className="pill pill--active">Precision Slow Mode</span>
                )}
                {gamepad.slowRotateDirection !== 0 && (
                  <span className="pill pill--active">
                    Slow Rotate{' '}
                    {gamepad.slowRotateDirection === -1 ? 'LEFT' : 'RIGHT'}
                  </span>
                )}
              </div>
            )}
          </section>

          <section className="card card--wide">
            <h2>Activity Log</h2>
            {logs.length === 0 ? (
              <p className="muted">
                No events yet. Click &ldquo;Connect (Stub)&rdquo; or select a
                controller to test the IPC pipeline.
              </p>
            ) : (
              <ul className="log-list">
                {logs.map((entry) => (
                  <li key={entry.id} className="log-entry">
                    <span className="log-time">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </span>
                    <span className="log-source">[{entry.source}]</span>
                    <span>{entry.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      ) : activeTab === 'cockpit' ? (
        <main className="cockpit-main">
          <CockpitView
            tello={tello}
            liveAxes={liveAxes}
            slowModeActive={gamepad.slowModeActive}
            onConnect={() => void connectTello()}
            onDisconnect={() => void disconnectTello()}
            onSendCommand={(cmd) => void sendCommand(cmd)}
          />
        </main>
      ) : (
        <main>
          <ControllerSetup
            config={gamepad.config}
            devices={gamepad.devices}
            selectedIndex={gamepad.selectedIndex}
            selectedDevice={gamepad.selectedDevice}
            rawAxes={gamepad.rawAxes}
            rawButtons={gamepad.rawButtons}
            mappedRc={gamepad.mappedRc}
            slowModeActive={gamepad.slowModeActive}
            slowRotateDirection={gamepad.slowRotateDirection}
            learnTarget={gamepad.learnTarget}
            onSelectDevice={gamepad.selectDevice}
            onRefreshDevices={gamepad.refreshDevices}
            onUpdateAxis={gamepad.updateAxisBinding}
            onUpdateButton={gamepad.updateButtonBinding}
            onUpdateTuning={gamepad.updateTuning}
            onResetConfig={gamepad.resetConfig}
            onStartLearnAxis={gamepad.startLearnAxis}
            onStartLearnButton={gamepad.startLearnButton}
            onCancelLearn={gamepad.cancelLearn}
          />
        </main>
      )}

      <footer className="app-footer">
        {appInfo ? (
          <span>
            {appInfo.name} v{appInfo.version} · Electron {appInfo.electron} ·
            Chromium {appInfo.chrome} · Node {appInfo.node}
          </span>
        ) : (
          <span>Initializing Electron runtime...</span>
        )}
      </footer>
    </div>
  )
}

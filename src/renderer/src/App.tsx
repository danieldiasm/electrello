import { useElectrello } from './hooks/useElectrello'

export function App() {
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

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>Electrello</h1>
          <p className="subtitle">Ryze Tello Joystick Ground Station</p>
        </div>
        <div className="header-badges">
          <span className={`badge badge--${tello?.status ?? 'disconnected'}`}>
            Tello: {tello?.status ?? 'loading'}
          </span>
          <span
            className={`badge ${joystick?.connected ? 'badge--connected' : 'badge--disconnected'}`}
          >
            Joystick: {joystick?.connected ? joystick.name ?? 'ready' : 'none'}
          </span>
        </div>
      </header>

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
                {tello ? `${tello.commandPort} / ${tello.statePort}` : '8889 / 8890'}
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
          <h2>Joystick Input</h2>
          <p className="muted">
            Ready for Web Gamepad API or native HID integration. Normalized RC
            range: -100 to 100.
          </p>
          <div className="metric-grid">
            <div className="metric">
              <span className="metric-label">Left / Right</span>
              <span className="metric-value">{joystick?.axes.leftRight ?? 0}</span>
            </div>
            <div className="metric">
              <span className="metric-label">Fwd / Back</span>
              <span className="metric-value">
                {joystick?.axes.forwardBackward ?? 0}
              </span>
            </div>
            <div className="metric">
              <span className="metric-label">Up / Down</span>
              <span className="metric-value">{joystick?.axes.upDown ?? 0}</span>
            </div>
            <div className="metric">
              <span className="metric-label">Yaw</span>
              <span className="metric-value">{joystick?.axes.yaw ?? 0}</span>
            </div>
          </div>
        </section>

        <section className="card card--wide">
          <h2>Activity Log</h2>
          {logs.length === 0 ? (
            <p className="muted">
              No events yet. Click &ldquo;Connect (Stub)&rdquo; to test the IPC
              pipeline.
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

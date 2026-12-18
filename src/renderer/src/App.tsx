import { useCallback, useEffect, useRef, useState } from 'react'
import { CockpitView } from './components/CockpitView'
import { ControllerSetup } from './components/ControllerSetup'
import { useElectrello } from './hooks/useElectrello'
import { useGamepad } from './hooks/useGamepad'

type ActiveTab = 'dashboard' | 'cockpit' | 'controller'
const NIGHT_MODE_STORAGE_KEY = 'electrello.cockpitNightMode.v1'

function loadNightMode(): boolean {
  try {
    return window.localStorage.getItem(NIGHT_MODE_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard')
  const [cockpitNightMode, setCockpitNightMode] = useState<boolean>(() =>
    loadNightMode()
  )

  useEffect(() => {
    try {
      window.localStorage.setItem(
        NIGHT_MODE_STORAGE_KEY,
        String(cockpitNightMode)
      )
    } catch {
      // Ignore storage issues.
    }
  }, [cockpitNightMode])

  const toggleCockpitNightMode = useCallback(() => {
    setCockpitNightMode((prev) => !prev)
  }, [])

  const {
    appInfo,
    tello,
    joystick,
    networkInterfaces,
    logs,
    setTelloMode,
    connectTello,
    disconnectTello,
    sendCommand,
    setVideoResolution,
    startRecording,
    stopRecording,
    takePhoto,
    refreshNetworkInterfaces,
    selectNetworkInterface
  } = useElectrello()

  const [photoFlashSeq, setPhotoFlashSeq] = useState(0)
  const [mediaNotice, setMediaNotice] = useState<string | null>(null)
  const mediaNoticeTimerRef = useRef<number | null>(null)
  const simSnapshotGetterRef = useRef<(() => Promise<Uint8Array | null>) | null>(
    null
  )

  const showMediaNotice = useCallback((message: string) => {
    setMediaNotice(message)
    if (mediaNoticeTimerRef.current !== null) {
      window.clearTimeout(mediaNoticeTimerRef.current)
    }
    mediaNoticeTimerRef.current = window.setTimeout(() => {
      setMediaNotice(null)
      mediaNoticeTimerRef.current = null
    }, 3500)
  }, [])

  useEffect(() => {
    return () => {
      if (mediaNoticeTimerRef.current !== null) {
        window.clearTimeout(mediaNoticeTimerRef.current)
      }
    }
  }, [])

  const isConnected = tello?.status === 'connected'
  const isConnecting = tello?.status === 'connecting'
  const telloMode = tello?.mode ?? 'live'
  const isStreaming = Boolean(tello?.streaming)
  const isRecording = Boolean(tello?.recording)

  const toggleStream = useCallback(() => {
    if (!isConnected) return
    void sendCommand(isStreaming ? 'streamoff' : 'streamon')
  }, [isConnected, isStreaming, sendCommand])

  const toggleRecord = useCallback(async () => {
    if (!isConnected) return
    const result = isRecording
      ? await stopRecording()
      : await startRecording()
    showMediaNotice(result.message)
  }, [isConnected, isRecording, startRecording, stopRecording, showMediaNotice])

  const handleTakePhoto = useCallback(async () => {
    if (!isConnected || !isStreaming) {
      showMediaNotice('Start the video feed before taking a photo.')
      return
    }
    let fallback: Uint8Array | undefined
    if (telloMode === 'simulation' && simSnapshotGetterRef.current) {
      const bytes = await simSnapshotGetterRef.current()
      if (bytes) fallback = bytes
    }
    const result = await takePhoto(fallback)
    if (result.ok) {
      setPhotoFlashSeq((n) => n + 1)
    }
    showMediaNotice(result.message)
  }, [isConnected, isStreaming, telloMode, takePhoto, showMediaNotice])

  const registerSimSnapshotGetter = useCallback(
    (getter: (() => Promise<Uint8Array | null>) | null) => {
      simSnapshotGetterRef.current = getter
    },
    []
  )

  const gamepad = useGamepad({
    telloConnected: isConnected,
    onFlightCommand: (cmd) => {
      void sendCommand(cmd)
    },
    onToggleStream: toggleStream,
    onToggleRecord: () => void toggleRecord(),
    onTakePhoto: () => void handleTakePhoto(),
    onToggleNightMode: toggleCockpitNightMode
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

  const useAvionicsTheme =
    activeTab === 'cockpit' || activeTab === 'controller'

  return (
    <div
      className={`app-shell ${useAvionicsTheme ? 'app-shell--cockpit' : ''} ${useAvionicsTheme && cockpitNightMode ? 'app-shell--cockpit-night' : ''}`}
    >
      <div className="floating-nav-island">
        <nav className="tab-bar tab-bar--island" aria-label="Main sections">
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
      </div>

      <header className="app-header">
        <div>
          <h1>Electrello</h1>
          <p className="subtitle">Ryze Tello Joystick Ground Station</p>
        </div>

        <div className="header-badges">
          <span className={`badge badge--${tello?.status ?? 'disconnected'}`}>
            Tello{telloMode === 'simulation' ? ' (SIM)' : ''}:{' '}
            {tello?.status ?? 'loading'}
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
            <div className="card-header-row">
              <h2>Tello Connection</h2>
              <div
                className="mode-toggle"
                role="group"
                aria-label="Tello connection mode"
              >
                <button
                  type="button"
                  className={`mode-toggle__btn ${telloMode === 'live' ? 'mode-toggle__btn--active' : ''}`}
                  disabled={isConnected || isConnecting}
                  onClick={() => void setTelloMode('live')}
                >
                  Live
                </button>
                <button
                  type="button"
                  className={`mode-toggle__btn ${telloMode === 'simulation' ? 'mode-toggle__btn--active mode-toggle__btn--sim' : ''}`}
                  disabled={isConnected || isConnecting}
                  onClick={() => void setTelloMode('simulation')}
                >
                  Simulation
                </button>
              </div>
            </div>

            <dl className="kv-list">
              <div>
                <dt>Target</dt>
                <dd>
                  {telloMode === 'simulation'
                    ? 'Virtual Tello (10 Hz)'
                    : (tello?.host ?? '192.168.10.1')}
                </dd>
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

            <div className="nic-selector">
              <div className="nic-selector__header">
                <label className="field-label" htmlFor="tello-nic-select">
                  Network Adapter
                </label>
                <button
                  type="button"
                  className="btn btn--sm"
                  disabled={telloMode === 'simulation'}
                  onClick={() => void refreshNetworkInterfaces()}
                >
                  Refresh
                </button>
              </div>
              <select
                id="tello-nic-select"
                className="select-input"
                disabled={isConnected || isConnecting || telloMode === 'simulation'}
                title={
                  telloMode === 'simulation'
                    ? 'Simulation mode does not use a physical network adapter'
                    : isConnected || isConnecting
                      ? 'Disconnect before changing the network adapter'
                      : 'Choose which network interface binds to Tello UDP sockets'
                }
                value={tello?.localAddress ?? ''}
                onChange={(e) => {
                  const address = e.target.value
                  if (address === '') {
                    void selectNetworkInterface(null, null)
                    return
                  }
                  const match = networkInterfaces.find(
                    (nic) => nic.address === address
                  )
                  void selectNetworkInterface(address, match?.name ?? null)
                }}
              >
                <option value="">Auto (OS default routing)</option>
                {networkInterfaces.map((nic) => (
                  <option key={`${nic.name}-${nic.address}`} value={nic.address}>
                    {nic.name} — {nic.address}
                    {nic.isTelloSubnet ? ' (Tello subnet)' : ''}
                  </option>
                ))}
                {tello?.localAddress &&
                  !networkInterfaces.some(
                    (nic) => nic.address === tello.localAddress
                  ) && (
                    <option value={tello.localAddress}>
                      {tello.interfaceName ?? 'Selected'} — {tello.localAddress}{' '}
                      (offline)
                    </option>
                  )}
              </select>
            </div>

            {tello?.lastError && (
              <div className="alert-error" role="alert">
                {tello.lastError}
              </div>
            )}

            <div className="button-row">
              {isConnected ? (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => void disconnectTello()}
                >
                  {telloMode === 'simulation' ? 'Stop Simulation' : 'Disconnect'}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={isConnecting}
                  onClick={() => void connectTello()}
                >
                  {isConnecting
                    ? 'Connecting...'
                    : telloMode === 'simulation'
                      ? 'Start Simulation'
                      : 'Connect'}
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
                No events yet. Connect in Live mode or switch to Simulation mode
                to test flight commands and telemetry.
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
            throttleMode={gamepad.config.axes.upDown.mode}
            slowModeActive={gamepad.slowModeActive}
            nightMode={cockpitNightMode}
            photoFlashSeq={photoFlashSeq}
            mediaNotice={mediaNotice}
            onToggleNightMode={toggleCockpitNightMode}
            onSetMode={(mode) => void setTelloMode(mode)}
            onSetVideoResolution={(res) => void setVideoResolution(res)}
            onToggleRecord={() => void toggleRecord()}
            onTakePhoto={() => void handleTakePhoto()}
            onRegisterSimSnapshotGetter={registerSimSnapshotGetter}
            onConnect={() => void connectTello()}
            onDisconnect={() => void disconnectTello()}
            onSendCommand={(cmd) => void sendCommand(cmd)}
          />
        </main>
      ) : (
        <main className="cockpit-main">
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
            nightMode={cockpitNightMode}
            onToggleNightMode={toggleCockpitNightMode}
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

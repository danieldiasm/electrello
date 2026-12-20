import { useCallback, useEffect, useRef, useState } from 'react'
import { AboutView } from './components/AboutView'
import { CockpitView } from './components/CockpitView'
import { ControllerSetup } from './components/ControllerSetup'
import { CustomizationsView } from './components/CustomizationsView'
import { FlightDashboardMpd } from './components/FlightDashboardMpd'
import { useAudioAlerts } from './hooks/useAudioAlerts'
import { useElectrello } from './hooks/useElectrello'
import { useGamepad } from './hooks/useGamepad'

type ActiveTab =
  | 'dashboard'
  | 'cockpit'
  | 'controller'
  | 'customizations'
  | 'about'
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
    setRecordTelemetryOverlay,
    setPhotoTelemetryOverlay,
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
  const telloMode = tello?.mode ?? 'live'
  const isStreaming = Boolean(tello?.streaming)
  const isRecording = Boolean(tello?.recording)

  const audioAlerts = useAudioAlerts(tello)

  const toggleStream = useCallback(() => {
    if (!isConnected) return
    void sendCommand(isStreaming ? 'streamoff' : 'streamon')
  }, [isConnected, isStreaming, sendCommand])

  const toggleRecord = useCallback(async () => {
    if (!isConnected) return
    const result = isRecording
      ? await stopRecording()
      : await startRecording()
    if (result.ok) {
      audioAlerts.playRecordToggle()
    }
    showMediaNotice(result.message)
  }, [
    isConnected,
    isRecording,
    startRecording,
    stopRecording,
    showMediaNotice,
    audioAlerts
  ])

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
      audioAlerts.playPhotoCapture()
    }
    showMediaNotice(result.message)
  }, [
    isConnected,
    isStreaming,
    telloMode,
    takePhoto,
    showMediaNotice,
    audioAlerts
  ])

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
    activeTab === 'cockpit' ||
    activeTab === 'controller' ||
    activeTab === 'customizations' ||
    activeTab === 'about'

  return (
    <div
      className={`app-shell ${activeTab === 'dashboard' ? 'app-shell--mpd' : ''} ${useAvionicsTheme ? 'app-shell--cockpit' : ''} ${cockpitNightMode ? (useAvionicsTheme ? 'app-shell--cockpit-night' : 'app-shell--mpd-night') : ''}`}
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
          <button
            type="button"
            className={`tab-btn ${activeTab === 'customizations' ? 'tab-btn--active' : ''}`}
            onClick={() => setActiveTab('customizations')}
          >
            Customizations
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'about' ? 'tab-btn--active' : ''}`}
            onClick={() => setActiveTab('about')}
          >
            About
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
        <main className="mpd-main">
          <FlightDashboardMpd
            tello={tello}
            networkInterfaces={networkInterfaces}
            controllerName={
              gamepad.selectedDevice?.id ?? joystick?.name ?? null
            }
            liveAxes={liveAxes}
            slowModeActive={gamepad.slowModeActive}
            slowRotateDirection={gamepad.slowRotateDirection}
            logs={logs}
            nightMode={cockpitNightMode}
            onToggleNightMode={toggleCockpitNightMode}
            onSetMode={(mode) => void setTelloMode(mode)}
            onRefreshNetworkInterfaces={() => void refreshNetworkInterfaces()}
            onSelectNetworkInterface={(address, name) =>
              void selectNetworkInterface(address, name)
            }
            onConnect={() => void connectTello()}
            onDisconnect={() => void disconnectTello()}
            onSendCommand={(cmd) => void sendCommand(cmd)}
            onOpenCockpit={() => setActiveTab('cockpit')}
            onOpenControllerSetup={() => setActiveTab('controller')}
          />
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
            onToggleSlowMode={gamepad.toggleSlowMode}
            onToggleNightMode={toggleCockpitNightMode}
            onToggleRecordOsd={() =>
              void setRecordTelemetryOverlay(
                !(tello?.recordTelemetryOverlay ?? true)
              )
            }
            onTogglePhotoOsd={() =>
              void setPhotoTelemetryOverlay(
                !(tello?.photoTelemetryOverlay ?? true)
              )
            }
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
      ) : activeTab === 'controller' ? (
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
      ) : activeTab === 'customizations' ? (
        <main className="cockpit-main">
          <CustomizationsView
            config={audioAlerts.config}
            activeLoops={audioAlerts.activeLoops}
            crashActive={audioAlerts.crashActive}
            previewingCue={audioAlerts.previewingCue}
            fileErrors={audioAlerts.fileErrors}
            nightMode={cockpitNightMode}
            onToggleNightMode={toggleCockpitNightMode}
            onUpdateCue={audioAlerts.updateCue}
            onUpdateThresholds={audioAlerts.updateThresholds}
            onSetMasterVolume={audioAlerts.setMasterVolume}
            onPickAudioFile={(key) => void audioAlerts.pickAudioFile(key)}
            onTestCue={(key) => void audioAlerts.testCue(key)}
            onResetAudioConfig={audioAlerts.resetAudioConfig}
          />
        </main>
      ) : (
        <main className="cockpit-main">
          <AboutView
            appInfo={appInfo}
            nightMode={cockpitNightMode}
            onToggleNightMode={toggleCockpitNightMode}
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

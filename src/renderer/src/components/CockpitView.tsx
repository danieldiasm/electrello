import { useEffect, useRef, useState } from 'react'
import type {
  AxisInputMode,
  RcControlInput,
  TelloCommand,
  TelloMode,
  TelloState,
  VideoResolution
} from '@shared/types'
import {
  AircraftSwitch,
  AltimeterDial,
  ArtificialHorizon,
  BatteryLcdGauge,
  EngineFireSwitch,
  EngineTempDial,
  HeadingIndicator,
  SpeedModeIndicator,
  ThrottleGauge
} from './CockpitInstruments'

interface CockpitViewProps {
  tello: TelloState | null
  liveAxes: RcControlInput
  throttleMode: AxisInputMode
  slowModeActive: boolean
  nightMode: boolean
  photoFlashSeq: number
  mediaNotice: string | null
  onToggleNightMode: () => void
  onSetMode: (mode: TelloMode) => void
  onSetVideoResolution: (resolution: VideoResolution) => void
  onToggleRecord: () => void
  onTakePhoto: () => void
  onRegisterSimSnapshotGetter: (
    getter: (() => Promise<Uint8Array | null>) | null
  ) => void
  onConnect: () => void
  onDisconnect: () => void
  onSendCommand: (command: TelloCommand) => void
}

const VIDEO_HEIGHT_STORAGE_KEY = 'electrello.videoHeightPx.v1'
const DEFAULT_VIDEO_HEIGHT = 300
const MIN_VIDEO_HEIGHT = 180
const MAX_VIDEO_HEIGHT = 540

function loadVideoHeight(): number {
  try {
    const raw = Number(window.localStorage.getItem(VIDEO_HEIGHT_STORAGE_KEY))
    if (!Number.isNaN(raw) && raw >= MIN_VIDEO_HEIGHT && raw <= MAX_VIDEO_HEIGHT) {
      return raw
    }
  } catch {
    // Ignore storage issues.
  }
  return DEFAULT_VIDEO_HEIGHT
}

export function CockpitView({
  tello,
  liveAxes,
  throttleMode,
  slowModeActive,
  nightMode,
  photoFlashSeq,
  mediaNotice,
  onToggleNightMode,
  onSetMode,
  onSetVideoResolution,
  onToggleRecord,
  onTakePhoto,
  onRegisterSimSnapshotGetter,
  onConnect,
  onDisconnect,
  onSendCommand
}: CockpitViewProps) {
  const [stickPreview, setStickPreview] = useState(false)
  const [videoHeightPx, setVideoHeightPx] = useState<number>(() =>
    loadVideoHeight()
  )
  const [hasLiveFrame, setHasLiveFrame] = useState(false)
  const [shutterFlash, setShutterFlash] = useState(false)
  const [recSeconds, setRecSeconds] = useState(0)
  const [videoDimensions, setVideoDimensions] = useState<{
    width: number
    height: number
  } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const isRecording = Boolean(tello?.recording)

  useEffect(() => {
    if (photoFlashSeq === 0) return
    setShutterFlash(true)
    const timer = window.setTimeout(() => setShutterFlash(false), 180)
    return () => window.clearTimeout(timer)
  }, [photoFlashSeq])

  useEffect(() => {
    if (!isRecording) {
      setRecSeconds(0)
      return
    }
    setRecSeconds(0)
    const iv = window.setInterval(() => {
      setRecSeconds((s) => s + 1)
    }, 1000)
    return () => window.clearInterval(iv)
  }, [isRecording])

  useEffect(() => {
    onRegisterSimSnapshotGetter(async () => {
      const canvas = canvasRef.current
      if (!canvas) return null
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.9)
      )
      if (!blob) return null
      return new Uint8Array(await blob.arrayBuffer())
    })
    return () => onRegisterSimSnapshotGetter(null)
  }, [onRegisterSimSnapshotGetter])

  useEffect(() => {
    try {
      window.localStorage.setItem(
        VIDEO_HEIGHT_STORAGE_KEY,
        String(videoHeightPx)
      )
    } catch {
      // Ignore storage issues.
    }
  }, [videoHeightPx])

  const mode: TelloMode = tello?.mode ?? 'live'
  const isConnected = tello?.status === 'connected'
  const isConnecting = tello?.status === 'connecting'
  const isStreaming = Boolean(tello?.streaming)
  const liveStreaming = mode === 'live' && isConnected && isStreaming
  const simStreaming = mode === 'simulation' && isConnected && isStreaming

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

  const simCameraStateRef = useRef({
    pitch,
    roll,
    yaw,
    heightCm: heightCm ?? 0,
    inAir: Boolean(tello?.inAir)
  })
  simCameraStateRef.current = {
    pitch,
    roll,
    yaw,
    heightCm: heightCm ?? 0,
    inAir: Boolean(tello?.inAir)
  }

  // Subscribe to decoded live JPEG frames from main process and draw via createImageBitmap.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!liveStreaming) {
      setHasLiveFrame(false)
      setVideoDimensions(null)
      if (canvas && !simStreaming) {
        const ctx = canvas.getContext('2d')
        ctx?.clearRect(0, 0, canvas.width, canvas.height)
      }
      return
    }

    let cancelled = false
    let decoding = false
    let pendingFrame: Uint8Array | null = null

    const drainQueue = async (): Promise<void> => {
      if (decoding) return
      decoding = true
      try {
        while (!cancelled && pendingFrame) {
          const frame = pendingFrame
          pendingFrame = null

          try {
            const blob = new Blob([new Uint8Array(frame)], {
              type: 'image/jpeg'
            })
            const bitmap = await createImageBitmap(blob)
            try {
              if (cancelled) return
              const target = canvasRef.current
              if (!target) return
              if (
                target.width !== bitmap.width ||
                target.height !== bitmap.height
              ) {
                target.width = bitmap.width
                target.height = bitmap.height
                setVideoDimensions({
                  width: bitmap.width,
                  height: bitmap.height
                })
              }
              const ctx = target.getContext('2d')
              if (ctx) {
                ctx.drawImage(bitmap, 0, 0)
                setHasLiveFrame((prev) => (prev ? prev : true))
              }
            } finally {
              bitmap.close()
            }
          } catch {
            // Ignore single corrupt frames during wireless packet loss.
          }
        }
      } finally {
        decoding = false
        if (!cancelled && pendingFrame) {
          void drainQueue()
        }
      }
    }

    const unsubscribe = window.electrello.tello.onVideoFrame((jpegBytes) => {
      pendingFrame = jpegBytes
      void drainQueue()
    })

    return () => {
      cancelled = true
      pendingFrame = null
      unsubscribe()
    }
  }, [liveStreaming, simStreaming])

  // Render a synthetic FPV view onto the canvas when Simulation Mode streaming is active.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    if (!simStreaming) {
      if (!liveStreaming) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
      }
      return
    }

    canvas.width = 640
    canvas.height = 360

    let rafId = 0
    let scrollPhase = 0
    let lastTs = performance.now()

    const draw = (ts: number): void => {
      const dt = Math.min(0.1, (ts - lastTs) / 1000)
      lastTs = ts
      const s = simCameraStateRef.current
      if (s.inAir) {
        scrollPhase = (scrollPhase + dt * 1.4) % 1
      }

      const w = canvas.width
      const h = canvas.height
      const cx = w / 2
      const cy = h / 2

      ctx.clearRect(0, 0, w, h)
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate((-s.roll * Math.PI) / 180)
      const horizonY = (s.pitch / 45) * (h * 0.45)

      // Sky gradient
      const skyGrad = ctx.createLinearGradient(0, -h, 0, horizonY)
      skyGrad.addColorStop(0, '#0c2330')
      skyGrad.addColorStop(1, '#265b73')
      ctx.fillStyle = skyGrad
      ctx.fillRect(-w, -h, w * 2, h + horizonY)

      // Ground gradient
      const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h)
      groundGrad.addColorStop(0, '#2c4134')
      groundGrad.addColorStop(1, '#121d17')
      ctx.fillStyle = groundGrad
      ctx.fillRect(-w, horizonY, w * 2, h * 1.5)

      // Perspective terrain grid lines
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.22)'
      ctx.lineWidth = 1
      const altScale = Math.max(0.4, Math.min(2.2, (s.heightCm + 40) / 100))
      for (let i = 1; i <= 10; i += 1) {
        const t = ((i + scrollPhase) / 10) ** 2
        const y = horizonY + t * (h * 0.65)
        ctx.beginPath()
        ctx.moveTo(-w, y)
        ctx.lineTo(w, y)
        ctx.stroke()
      }

      const yawShift = ((s.yaw % 30) / 30) * 60
      for (let i = -8; i <= 8; i += 1) {
        const topX = (i * 45 - yawShift) / altScale
        const botX = (i * 190 - yawShift * 4) / altScale
        ctx.beginPath()
        ctx.moveTo(topX, horizonY)
        ctx.lineTo(botX, horizonY + h * 0.8)
        ctx.stroke()
      }

      // Crisp horizon line
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.7)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(-w, horizonY)
      ctx.lineTo(w, horizonY)
      ctx.stroke()

      ctx.restore()
      rafId = window.requestAnimationFrame(draw)
    }

    rafId = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(rafId)
  }, [simStreaming, liveStreaming])

  return (
    <div className="cockpit-panel">
      {/* Full-width Optical Camera Feed */}
      <section className="cockpit-card cockpit-card--camera">
        <div className="cockpit-card__header">
          <div>
            <h2>Optical Camera Feed</h2>
            <span className="cockpit-sub mono">
              {mode === 'simulation'
                ? 'SIMULATION SYNTHETIC FPV'
                : `LIVE H.264 UDP :${tello?.videoPort ?? 11111}`}
            </span>
          </div>

          <div className="button-row">
            <label
              className="video-size-control"
              title="Output resolution for decoded video feed, photos, and MP4 recordings (Tello transmits 960x720 over Wi-Fi)"
            >
              <span className="mono">Res</span>
              <select
                className="cockpit-select mono"
                aria-label="Video feed resolution"
                disabled={isRecording}
                value={tello?.videoResolution ?? '960x720'}
                onChange={(e) =>
                  onSetVideoResolution(e.target.value as VideoResolution)
                }
              >
                <option value="960x720">960×720 (Native)</option>
                <option value="640x480">640×480</option>
                <option value="480x360">480×360</option>
              </select>
            </label>

            <label
              className="video-size-control"
              title="Adjust optical video feed height"
            >
              <span className="mono">Size {videoHeightPx}px</span>
              <input
                type="range"
                min={MIN_VIDEO_HEIGHT}
                max={MAX_VIDEO_HEIGHT}
                step={20}
                value={videoHeightPx}
                onChange={(e) => setVideoHeightPx(Number(e.target.value))}
              />
            </label>

            <div
              className="mode-toggle mode-toggle--cockpit"
              role="group"
              aria-label="Cockpit mode"
            >
              <button
                type="button"
                className={`mode-toggle__btn ${mode === 'live' ? 'mode-toggle__btn--active' : ''}`}
                disabled={isConnected || isConnecting}
                onClick={() => onSetMode('live')}
              >
                Live
              </button>
              <button
                type="button"
                className={`mode-toggle__btn ${mode === 'simulation' ? 'mode-toggle__btn--active mode-toggle__btn--sim' : ''}`}
                disabled={isConnected || isConnecting}
                onClick={() => onSetMode('simulation')}
              >
                Sim
              </button>
            </div>

            {!isConnected ? (
              <button
                type="button"
                className="cockpit-btn cockpit-btn--accent"
                disabled={isConnecting}
                onClick={onConnect}
              >
                {isConnecting
                  ? 'Connecting...'
                  : mode === 'simulation'
                    ? 'Start Sim'
                    : 'Connect Tello'}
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
                  className={`cockpit-btn ${isRecording ? 'cockpit-btn--rec' : ''}`}
                  disabled={!isStreaming || mode !== 'live'}
                  title={
                    mode !== 'live'
                      ? 'MP4 video recording is available in Live mode'
                      : isRecording
                        ? 'Stop recording MP4'
                        : 'Start recording MP4 to Videos/Electrello'
                  }
                  onClick={onToggleRecord}
                >
                  {isRecording ? '■ Stop Rec' : '● Rec'}
                </button>
                <button
                  type="button"
                  className="cockpit-btn"
                  disabled={!isStreaming}
                  title="Capture JPEG photo to Pictures/Electrello"
                  onClick={onTakePhoto}
                >
                  Photo
                </button>
                <button
                  type="button"
                  className="cockpit-btn"
                  onClick={onDisconnect}
                >
                  {mode === 'simulation' ? 'Stop Sim' : 'Disconnect'}
                </button>
              </>
            )}
          </div>
        </div>

        {tello?.lastError && (
          <div className="alert-error" role="alert">
            {tello.lastError}
          </div>
        )}

        <div
          className="camera-viewport camera-viewport--wide"
          style={{ height: `${videoHeightPx}px` }}
        >
          <canvas
            ref={canvasRef}
            width={640}
            height={360}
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
              {simStreaming
                ? `SIM CAMERA · ${tello?.inAir ? 'AIRBORNE' : 'GROUND'}`
                : isStreaming
                  ? hasLiveFrame
                    ? `LIVE${videoDimensions ? ` ${videoDimensions.width}×${videoDimensions.height}` : ''} · ${tello?.videoFps ?? 0} FPS (${tello?.videoPacketsPerSec ?? 0} pkt/s)`
                    : `DECODING UDP :${tello?.videoPort ?? 11111} · ${tello?.videoPacketsPerSec ?? 0} pkt/s`
                  : 'VIDEO STANDBY'}
            </div>
            <div className="camera-hud__top-right mono">
              {isRecording && (
                <span className="hud-rec-badge">
                  <span className="hud-rec-dot" />
                  REC {String(Math.floor(recSeconds / 60)).padStart(2, '0')}:
                  {String(recSeconds % 60).padStart(2, '0')}
                </span>
              )}
              <span>
                {mode === 'simulation' ? 'SIM · ' : 'LIVE · '}
                {slowModeActive ? 'SLOW MODE' : 'NORMAL RATE'}
              </span>
            </div>
            {mediaNotice && (
              <div className="camera-hud__notice mono">{mediaNotice}</div>
            )}
          </div>
          {shutterFlash && (
            <div className="camera-shutter-flash" aria-hidden="true" />
          )}

          {!simStreaming && !hasLiveFrame && (
            <div className="camera-placeholder">
              <strong>
                {isStreaming
                  ? `Waiting for first H.264 keyframe (${tello?.videoPacketsPerSec ?? 0} pkt/s on UDP :${tello?.videoPort ?? 11111})`
                  : 'Camera feed standby'}
              </strong>
              <p>
                {isStreaming
                  ? 'Decoding incoming H.264 stream with ffmpeg — video will appear as soon as the first SPS/PPS keyframe arrives.'
                  : isConnected
                    ? 'Click Start Stream to enable the camera feed.'
                    : mode === 'simulation'
                      ? 'Click Start Sim and Start Stream to preview a live synthetic FPV camera driven by your joystick.'
                      : 'Connect to the Ryze Tello over Wi-Fi (or switch to Sim) to enable the camera feed and flight controls.'}
              </p>
            </div>
          )}
        </div>

        <div className="cockpit-command-strip">
          <div className="cockpit-switch-bank">
            <AircraftSwitch
              label="TAKE OFF"
              subLabel={tello?.inAir ? 'AIR' : 'RDY'}
              ledColor="green"
              active={Boolean(isConnected && tello?.inAir)}
              disabled={!isConnected}
              title="Send takeoff command"
              onClick={() => onSendCommand('takeoff')}
            />
            <AircraftSwitch
              label="LAND"
              subLabel={isConnected && !tello?.inAir ? 'GND' : 'DES'}
              ledColor="cyan"
              active={Boolean(isConnected && !tello?.inAir)}
              disabled={!isConnected}
              title="Send land command"
              onClick={() => onSendCommand('land')}
            />
            <EngineFireSwitch
              disabled={!isConnected}
              title="Emergency Stop — immediate motor cutoff"
              onClick={() => onSendCommand('emergency')}
            />
          </div>

          <div className="cockpit-rc-mini mono">
            <span>L/R {liveAxes.leftRight}</span>
            <span>F/B {liveAxes.forwardBackward}</span>
            <span>THR {liveAxes.upDown}</span>
            <span>YAW {liveAxes.yaw}</span>
          </div>
        </div>
      </section>

      {/* Unified Flight Instruments Panel: all instruments equal size */}
      <section className="cockpit-card cockpit-card--instruments">
        <div className="cockpit-card__header">
          <div>
            <h2>Flight Instruments</h2>
            <span className="cockpit-sub mono">
              {stickPreview
                ? 'STICK PREVIEW'
                : mode === 'simulation'
                  ? `SIMULATION · ${tello?.status.toUpperCase() ?? 'OFFLINE'}`
                  : `TELLO IMU (UDP :8890) · ${tello?.status.toUpperCase() ?? 'OFFLINE'}`}
            </span>
          </div>
          <div className="cockpit-switch-bank">
            <AircraftSwitch
              label="NIGHT"
              subLabel={nightMode ? 'ON' : 'DAY'}
              ledColor="amber"
              active={nightMode}
              title="Toggle Night Mode (darker Soviet teal + amber backlit instruments; also mappable to a controller button)"
              onClick={onToggleNightMode}
            />
            <AircraftSwitch
              label="STICK"
              subLabel={stickPreview ? 'SIM' : 'IMU'}
              ledColor="cyan"
              active={stickPreview}
              title="Preview the horizon and heading compass directly from your joystick"
              onClick={() => setStickPreview((prev) => !prev)}
            />
          </div>
        </div>

        <div className="instrument-cluster">
          <ArtificialHorizon
            pitch={pitch}
            roll={roll}
            nightMode={nightMode}
          />
          <HeadingIndicator yaw={yaw} nightMode={nightMode} />
          <AltimeterDial heightCm={heightCm ?? null} nightMode={nightMode} />
          <ThrottleGauge
            throttle={liveAxes.upDown}
            mode={throttleMode}
            nightMode={nightMode}
          />
          <EngineTempDial tempC={tempC ?? null} nightMode={nightMode} />
          <BatteryLcdGauge
            battery={battery ?? null}
            flightTimeSec={flightTimeSec ?? null}
            inAir={Boolean(tello?.inAir)}
            nightMode={nightMode}
          />
          <SpeedModeIndicator
            slowModeActive={slowModeActive}
            nightMode={nightMode}
          />
        </div>
      </section>
    </div>
  )
}

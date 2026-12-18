import { useEffect, useRef, useState } from 'react'
import type {
  RcControlInput,
  TelloCommand,
  TelloMode,
  TelloState
} from '@shared/types'
import { ArtificialHorizon } from './ArtificialHorizon'

interface CockpitViewProps {
  tello: TelloState | null
  liveAxes: RcControlInput
  slowModeActive: boolean
  onSetMode: (mode: TelloMode) => void
  onConnect: () => void
  onDisconnect: () => void
  onSendCommand: (command: TelloCommand) => void
}

export function CockpitView({
  tello,
  liveAxes,
  slowModeActive,
  onSetMode,
  onConnect,
  onDisconnect,
  onSendCommand
}: CockpitViewProps) {
  const [stickPreview, setStickPreview] = useState(false)
  const [hasLiveFrame, setHasLiveFrame] = useState(false)
  const [videoDimensions, setVideoDimensions] = useState<{
    width: number
    height: number
  } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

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
      <div className="cockpit-grid">
        {/* Primary Camera Feed Viewport */}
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

          <div className="camera-viewport">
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
                {mode === 'simulation' ? 'SIM · ' : 'LIVE · '}
                {slowModeActive ? 'SLOW MODE' : 'NORMAL RATE'}
              </div>
            </div>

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
                  {stickPreview
                    ? 'STICK PREVIEW'
                    : mode === 'simulation'
                      ? 'SIMULATION IMU'
                      : 'TELLO IMU (UDP :8890)'}
                </span>
              </div>
              <button
                type="button"
                className={`cockpit-btn cockpit-btn--sm ${stickPreview ? 'cockpit-btn--active' : ''}`}
                onClick={() => setStickPreview((prev) => !prev)}
                title="Preview the horizon directly from your joystick without taking off"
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
                {mode === 'simulation' ? 'SIM · ' : ''}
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

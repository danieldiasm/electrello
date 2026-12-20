import type { ReactNode } from 'react'
import type { AxisInputMode } from '@shared/types'

const DIAL_CENTER = 100
const DIAL_RADIUS = 80
const HORIZON_PX_PER_DEGREE = 1.95
const PITCH_MARKS = [-30, -20, -10, 10, 20, 30]
const PITCH_HALF_MARKS = [-25, -15, -5, 5, 15, 25]
const BANK_MARKS = [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad)
  }
}

function describeArc(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, radius, endAngle)
  const end = polarToCartesian(cx, cy, radius, startAngle)
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1'
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 0 ${end.x} ${end.y}`
}

function InstrumentHousing({
  children,
  ariaLabel,
  withDialCircle = true,
  nightMode = false
}: {
  children: ReactNode
  ariaLabel: string
  withDialCircle?: boolean
  nightMode?: boolean
}) {
  return (
    <svg
      viewBox="0 0 200 200"
      className={`dial-svg ${nightMode ? 'dial-svg--night' : ''}`}
      role="img"
      aria-label={ariaLabel}
    >
      <defs>
        <radialGradient id="night-amber-backlight" cx="50%" cy="50%" r="54%">
          <stop offset="0%" stopColor="rgba(255, 176, 59, 0.22)" />
          <stop offset="68%" stopColor="rgba(217, 119, 6, 0.12)" />
          <stop offset="100%" stopColor="rgba(120, 53, 15, 0.05)" />
        </radialGradient>
      </defs>
      <rect
        x="4"
        y="4"
        width="192"
        height="192"
        rx="20"
        fill="#151b1e"
        stroke="#0a0e10"
        strokeWidth="3"
      />
      {[
        [20, 20],
        [180, 20],
        [20, 180],
        [180, 180]
      ].map(([sx, sy], idx) => (
        <g key={idx}>
          <circle
            cx={sx}
            cy={sy}
            r="5.5"
            fill="#232c30"
            stroke="#0c1012"
            strokeWidth="1.2"
          />
          <line
            x1={sx - 3}
            y1={sy - 1.5}
            x2={sx + 3}
            y2={sy + 1.5}
            stroke="#0b0f11"
            strokeWidth="1.2"
          />
        </g>
      ))}
      {withDialCircle && (
        <>
          <circle
            cx={DIAL_CENTER}
            cy={DIAL_CENTER}
            r={DIAL_RADIUS + 4}
            fill={nightMode ? '#140d06' : '#0d1215'}
            stroke={nightMode ? '#5c3a16' : '#2f3a3f'}
            strokeWidth="2"
          />
          {nightMode && (
            <circle
              cx={DIAL_CENTER}
              cy={DIAL_CENTER}
              r={DIAL_RADIUS + 2}
              fill="url(#night-amber-backlight)"
            />
          )}
        </>
      )}
      {children}
    </svg>
  )
}

/**
 * Soviet АГБ-3 / KPP style Artificial Horizon (Attitude Indicator).
 */
export function ArtificialHorizon({
  pitch,
  roll,
  nightMode = false
}: {
  pitch: number
  roll: number
  nightMode?: boolean
}) {
  const clampedPitch = clamp(pitch, -45, 45)
  const clampedRoll = clamp(roll, -90, 90)
  const pitchOffset = clampedPitch * HORIZON_PX_PER_DEGREE
  const ink = nightMode ? '#ffbf5e' : '#f1f5f9'
  const inkStrong = nightMode ? '#ffd07a' : '#f8fafc'

  return (
    <div className="instrument-tile">
      <div className="instrument-tile__head">
        <span className="instrument-tile__title">Horizon</span>
        <span className="instrument-tile__code mono">
          P{pitch >= 0 ? '+' : ''}
          {Math.round(pitch)}° R{roll >= 0 ? '+' : ''}
          {Math.round(roll)}°
        </span>
      </div>

      <InstrumentHousing
        nightMode={nightMode}
        ariaLabel={`Artificial horizon: pitch ${Math.round(pitch)} degrees, roll ${Math.round(roll)} degrees`}
      >
        <defs>
          <clipPath id="horizon-dial-clip">
            <circle cx={DIAL_CENTER} cy={DIAL_CENTER} r={DIAL_RADIUS} />
          </clipPath>
          <linearGradient id="horizon-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={nightMode ? '#152e3d' : '#1e4d6b'} />
            <stop offset="100%" stopColor={nightMode ? '#2b5468' : '#4689ad'} />
          </linearGradient>
          <linearGradient id="horizon-ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={nightMode ? '#523217' : '#6f4826'} />
            <stop offset="100%" stopColor={nightMode ? '#281608' : '#3c2411'} />
          </linearGradient>
          <radialGradient id="horizon-vignette" cx="50%" cy="50%" r="50%">
            <stop offset="72%" stopColor="rgba(0,0,0,0)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.48)" />
          </radialGradient>
        </defs>

        <g clipPath="url(#horizon-dial-clip)">
          <g
            transform={`rotate(${-clampedRoll} ${DIAL_CENTER} ${DIAL_CENTER}) translate(0 ${pitchOffset})`}
          >
            <rect
              x={-120}
              y={-220}
              width={440}
              height={DIAL_CENTER + 220}
              fill="url(#horizon-sky)"
            />
            <rect
              x={-120}
              y={DIAL_CENTER}
              width={440}
              height={320}
              fill="url(#horizon-ground)"
            />
            <line
              x1={-120}
              y1={DIAL_CENTER}
              x2={320}
              y2={DIAL_CENTER}
              stroke={inkStrong}
              strokeWidth="2.2"
            />

            {PITCH_MARKS.map((deg) => {
              const y = DIAL_CENTER - deg * HORIZON_PX_PER_DEGREE
              const halfWidth = Math.abs(deg) === 20 ? 26 : 19
              return (
                <g key={deg}>
                  <line
                    x1={DIAL_CENTER - halfWidth}
                    y1={y}
                    x2={DIAL_CENTER + halfWidth}
                    y2={y}
                    stroke={ink}
                    strokeWidth="1.6"
                  />
                  <text
                    x={DIAL_CENTER - halfWidth - 5}
                    y={y + 3}
                    textAnchor="end"
                    fill={ink}
                    fontSize="8"
                    fontFamily="ui-monospace, Consolas, monospace"
                  >
                    {Math.abs(deg)}
                  </text>
                  <text
                    x={DIAL_CENTER + halfWidth + 5}
                    y={y + 3}
                    textAnchor="start"
                    fill={ink}
                    fontSize="8"
                    fontFamily="ui-monospace, Consolas, monospace"
                  >
                    {Math.abs(deg)}
                  </text>
                </g>
              )
            })}

            {PITCH_HALF_MARKS.map((deg) => {
              const y = DIAL_CENTER - deg * HORIZON_PX_PER_DEGREE
              return (
                <line
                  key={deg}
                  x1={DIAL_CENTER - 8}
                  y1={y}
                  x2={DIAL_CENTER + 8}
                  y2={y}
                  stroke={nightMode ? 'rgba(255,191,94,0.75)' : 'rgba(241,245,249,0.75)'}
                  strokeWidth="1.1"
                />
              )
            })}
          </g>

          {/* Warm amber backlit wash in night mode */}
          {nightMode && (
            <circle
              cx={DIAL_CENTER}
              cy={DIAL_CENTER}
              r={DIAL_RADIUS}
              fill="rgba(245, 158, 11, 0.14)"
            />
          )}

          <g>
            {BANK_MARKS.map((deg) => {
              const isMajor =
                deg === 0 || Math.abs(deg) === 30 || Math.abs(deg) === 60
              const tickLen = deg === 0 ? 10 : isMajor ? 8 : 4.5
              return (
                <line
                  key={deg}
                  x1={DIAL_CENTER}
                  y1={DIAL_CENTER - DIAL_RADIUS + 2}
                  x2={DIAL_CENTER}
                  y2={DIAL_CENTER - DIAL_RADIUS + 2 + tickLen}
                  stroke={deg === 0 ? '#facc15' : ink}
                  strokeWidth={isMajor ? 1.8 : 1.2}
                  transform={`rotate(${deg} ${DIAL_CENTER} ${DIAL_CENTER})`}
                />
              )
            })}
          </g>

          <polygon
            points={`${DIAL_CENTER},${DIAL_CENTER - DIAL_RADIUS + 12} ${DIAL_CENTER - 4.5},${DIAL_CENTER - DIAL_RADIUS + 20} ${DIAL_CENTER + 4.5},${DIAL_CENTER - DIAL_RADIUS + 20}`}
            fill={nightMode ? '#ffb020' : '#facc15'}
            transform={`rotate(${-clampedRoll} ${DIAL_CENTER} ${DIAL_CENTER})`}
          />

          <circle
            cx={DIAL_CENTER}
            cy={DIAL_CENTER}
            r={DIAL_RADIUS}
            fill="url(#horizon-vignette)"
          />

          <g
            stroke={nightMode ? '#ffb020' : '#facc15'}
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
          >
            <line
              x1={DIAL_CENTER - 35}
              y1={DIAL_CENTER}
              x2={DIAL_CENTER - 12}
              y2={DIAL_CENTER}
            />
            <line
              x1={DIAL_CENTER + 12}
              y1={DIAL_CENTER}
              x2={DIAL_CENTER + 35}
              y2={DIAL_CENTER}
            />
            <polyline
              points={`${DIAL_CENTER - 12},${DIAL_CENTER} ${DIAL_CENTER - 6},${DIAL_CENTER + 6} ${DIAL_CENTER},${DIAL_CENTER} ${DIAL_CENTER + 6},${DIAL_CENTER + 6} ${DIAL_CENTER + 12},${DIAL_CENTER}`}
            />
          </g>
          <circle
            cx={DIAL_CENTER}
            cy={DIAL_CENTER}
            r="2.4"
            fill={nightMode ? '#ffb020' : '#facc15'}
          />
        </g>
      </InstrumentHousing>
    </div>
  )
}

/**
 * Real-plane Directional Gyro / Heading Indicator (Soviet ГМК / КИ-13 style).
 */
export function HeadingIndicator({
  yaw,
  nightMode = false
}: {
  yaw: number
  nightMode?: boolean
}) {
  const heading = ((Math.round(yaw) % 360) + 360) % 360
  const ticks = Array.from({ length: 36 }, (_, i) => i * 10)
  const cardinalLabels: Record<number, string> = {
    0: 'N',
    30: '3',
    60: '6',
    90: 'E',
    120: '12',
    150: '15',
    180: 'S',
    210: '21',
    240: '24',
    270: 'W',
    300: '30',
    330: '33'
  }
  const tickInk = nightMode ? '#ffb84d' : '#e2e8f0'
  const accent = nightMode ? '#ff9f1c' : '#facc15'

  return (
    <div className="instrument-tile">
      <div className="instrument-tile__head">
        <span className="instrument-tile__title">Heading (DG)</span>
        <span className="instrument-tile__code mono">
          {String(heading).padStart(3, '0')}°
        </span>
      </div>
      <InstrumentHousing
        nightMode={nightMode}
        ariaLabel={`Heading indicator: ${heading} degrees`}
      >
        <g transform={`rotate(${-heading} ${DIAL_CENTER} ${DIAL_CENTER})`}>
          {ticks.map((deg) => {
            const isMajor = deg % 30 === 0
            const outer = polarToCartesian(
              DIAL_CENTER,
              DIAL_CENTER,
              DIAL_RADIUS - 3,
              deg
            )
            const inner = polarToCartesian(
              DIAL_CENTER,
              DIAL_CENTER,
              DIAL_RADIUS - (isMajor ? 13 : 8),
              deg
            )
            const label = cardinalLabels[deg]
            const textPos = polarToCartesian(
              DIAL_CENTER,
              DIAL_CENTER,
              DIAL_RADIUS - 24,
              deg
            )
            const isCardinal = deg % 90 === 0
            return (
              <g key={deg}>
                <line
                  x1={outer.x}
                  y1={outer.y}
                  x2={inner.x}
                  y2={inner.y}
                  stroke={deg === 0 ? '#ef4444' : tickInk}
                  strokeWidth={isMajor ? 2 : 1.1}
                />
                {label && (
                  <text
                    x={textPos.x}
                    y={textPos.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={
                      deg === 0 ? '#f87171' : isCardinal ? accent : tickInk
                    }
                    fontSize={isCardinal ? '12' : '9.5'}
                    fontWeight="700"
                    fontFamily="ui-monospace, Consolas, monospace"
                    transform={`rotate(${deg} ${textPos.x} ${textPos.y})`}
                  >
                    {label}
                  </text>
                )}
              </g>
            )
          })}
        </g>

        <polygon points="100,19 94,30 106,30" fill={accent} />

        <g fill={accent} opacity="0.92">
          <rect x="98.2" y="74" width="3.6" height="44" rx="1.8" />
          <polygon points="100,88 73,103 73,107 100,98 127,107 127,103" />
          <polygon points="100,111 89,119 89,122 100,117 111,122 111,119" />
        </g>
      </InstrumentHousing>
    </div>
  )
}

/**
 * Soviet VD-10 style Altimeter scaled to Ryze Tello's 10 m (1000 cm) ceiling.
 */
export function AltimeterDial({
  heightCm,
  nightMode = false
}: {
  heightCm: number | null
  nightMode?: boolean
}) {
  const MAX_METERS = 10
  const safeCm = heightCm ?? 0
  const meters = clamp(safeCm / 100, 0, MAX_METERS)
  const needleAngle = (meters / MAX_METERS) * 360
  const minorTicks = Array.from({ length: 50 }, (_, i) => i)

  const majorInk = nightMode ? '#ffc266' : '#f8fafc'
  const minorInk = nightMode
    ? 'rgba(255, 184, 77, 0.55)'
    : 'rgba(226, 232, 240, 0.55)'
  const labelInk = nightMode ? '#d98a2b' : '#94a3b8'

  return (
    <div className="instrument-tile">
      <div className="instrument-tile__head">
        <span className="instrument-tile__title">Altimeter</span>
        <span className="instrument-tile__code mono">
          {heightCm != null ? `${(safeCm / 100).toFixed(2)} m` : '—'}
        </span>
      </div>
      <InstrumentHousing
        nightMode={nightMode}
        ariaLabel={`Altimeter: ${heightCm != null ? `${safeCm} centimeters` : 'no data'}`}
      >
        {minorTicks.map((i) => {
          const deg = (i / 50) * 360
          const isMajor = i % 5 === 0
          const meterVal = i / 5
          const outer = polarToCartesian(
            DIAL_CENTER,
            DIAL_CENTER,
            DIAL_RADIUS - 3,
            deg
          )
          const inner = polarToCartesian(
            DIAL_CENTER,
            DIAL_CENTER,
            DIAL_RADIUS - (isMajor ? 14 : 8),
            deg
          )
          const textPos = polarToCartesian(
            DIAL_CENTER,
            DIAL_CENTER,
            DIAL_RADIUS - 26,
            deg
          )
          return (
            <g key={i}>
              <line
                x1={outer.x}
                y1={outer.y}
                x2={inner.x}
                y2={inner.y}
                stroke={isMajor ? majorInk : minorInk}
                strokeWidth={isMajor ? 2 : 1}
              />
              {isMajor && (
                <text
                  x={textPos.x}
                  y={textPos.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={majorInk}
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="ui-monospace, Consolas, monospace"
                >
                  {meterVal}
                </text>
              )}
            </g>
          )
        })}

        <text
          x={DIAL_CENTER}
          y="67"
          textAnchor="middle"
          fill={labelInk}
          fontSize="8.5"
          fontWeight="700"
          fontFamily="ui-monospace, Consolas, monospace"
        >
          ALT · METERS
        </text>

        <rect
          x="66"
          y="122"
          width="68"
          height="22"
          rx="4"
          fill={nightMode ? '#1a0e04' : '#06090b'}
          stroke={nightMode ? '#6e4214' : '#334155'}
          strokeWidth="1.2"
        />
        <text
          x={DIAL_CENTER}
          y="136.5"
          textAnchor="middle"
          fill={majorInk}
          fontSize="11"
          fontWeight="700"
          fontFamily="ui-monospace, Consolas, monospace"
        >
          {heightCm != null ? `${heightCm} cm` : '--- cm'}
        </text>

        <g transform={`rotate(${needleAngle} ${DIAL_CENTER} ${DIAL_CENTER})`}>
          <polygon
            points="100,26 96.5,104 100,116 103.5,104"
            fill={majorInk}
          />
          <polygon
            points="100,26 98,42 102,42"
            fill={nightMode ? '#ff9800' : '#facc15'}
          />
        </g>
        <circle
          cx={DIAL_CENTER}
          cy={DIAL_CENTER}
          r="7"
          fill="#1e293b"
          stroke={majorInk}
          strokeWidth="1.5"
        />
      </InstrumentHousing>
    </div>
  )
}

/**
 * Soviet helicopter-style Engine / VPU Temperature Dial (0-100°C).
 */
export function EngineTempDial({
  tempC,
  nightMode = false
}: {
  tempC: number | null
  nightMode?: boolean
}) {
  const MIN_ANGLE = -130
  const MAX_ANGLE = 130
  const tempToAngle = (t: number): number =>
    MIN_ANGLE + (clamp(t, 0, 100) / 100) * (MAX_ANGLE - MIN_ANGLE)

  const value = tempC ?? 0
  const needleAngle = tempToAngle(value)
  const isOverheat = tempC != null && tempC >= 85
  const isWarm = tempC != null && tempC >= 70 && tempC < 85
  const majorMarks = [0, 20, 40, 60, 80, 100]
  const tickInk = nightMode ? '#ffc266' : '#f1f5f9'
  const labelInk = nightMode ? '#d98a2b' : '#94a3b8'

  return (
    <div className="instrument-tile">
      <div className="instrument-tile__head">
        <span className="instrument-tile__title">Core Temp</span>
        <span
          className={`instrument-tile__code mono ${isOverheat ? 'text-danger' : isWarm ? 'text-warn' : ''}`}
        >
          {tempC != null ? `${tempC}°C` : '—'}
        </span>
      </div>
      <InstrumentHousing
        nightMode={nightMode}
        ariaLabel={`Core temperature: ${tempC != null ? `${tempC} degrees Celsius` : 'no data'}`}
      >
        <path
          d={describeArc(
            DIAL_CENTER,
            DIAL_CENTER,
            DIAL_RADIUS - 8,
            tempToAngle(20),
            tempToAngle(70)
          )}
          fill="none"
          stroke="#22c55e"
          strokeWidth="6"
          opacity={nightMode ? 0.72 : 0.85}
        />
        <path
          d={describeArc(
            DIAL_CENTER,
            DIAL_CENTER,
            DIAL_RADIUS - 8,
            tempToAngle(70),
            tempToAngle(85)
          )}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="6"
          opacity="0.9"
        />
        <path
          d={describeArc(
            DIAL_CENTER,
            DIAL_CENTER,
            DIAL_RADIUS - 8,
            tempToAngle(85),
            tempToAngle(100)
          )}
          fill="none"
          stroke="#ef4444"
          strokeWidth="7"
          opacity="0.95"
        />

        {Array.from({ length: 11 }, (_, i) => i * 10).map((t) => {
          const deg = tempToAngle(t)
          const isMajor = majorMarks.includes(t)
          const outer = polarToCartesian(
            DIAL_CENTER,
            DIAL_CENTER,
            DIAL_RADIUS - 3,
            deg
          )
          const inner = polarToCartesian(
            DIAL_CENTER,
            DIAL_CENTER,
            DIAL_RADIUS - (isMajor ? 16 : 11),
            deg
          )
          const textPos = polarToCartesian(
            DIAL_CENTER,
            DIAL_CENTER,
            DIAL_RADIUS - 28,
            deg
          )
          return (
            <g key={t}>
              <line
                x1={outer.x}
                y1={outer.y}
                x2={inner.x}
                y2={inner.y}
                stroke={t >= 85 ? '#fca5a5' : tickInk}
                strokeWidth={isMajor ? 2 : 1.2}
              />
              {isMajor && (
                <text
                  x={textPos.x}
                  y={textPos.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={t >= 80 ? '#fca5a5' : tickInk}
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="ui-monospace, Consolas, monospace"
                >
                  {t}
                </text>
              )}
            </g>
          )
        })}

        <text
          x={DIAL_CENTER}
          y="72"
          textAnchor="middle"
          fill={labelInk}
          fontSize="8.5"
          fontWeight="700"
          fontFamily="ui-monospace, Consolas, monospace"
        >
          VPU TEMP °C
        </text>

        <g>
          <circle
            cx={DIAL_CENTER}
            cy="144"
            r="6.5"
            fill={isOverheat ? '#ef4444' : '#2a1414'}
            stroke="#475569"
            strokeWidth="1.2"
          />
          <text
            x={DIAL_CENTER}
            y="160"
            textAnchor="middle"
            fill={isOverheat ? '#fca5a5' : labelInk}
            fontSize="7.5"
            fontWeight="700"
            fontFamily="ui-monospace, Consolas, monospace"
          >
            {isOverheat ? 'OVERHEAT' : 'MAX 85°C'}
          </text>
        </g>

        <g transform={`rotate(${needleAngle} ${DIAL_CENTER} ${DIAL_CENTER})`}>
          <polygon
            points="100,28 97,102 100,114 103,102"
            fill={isOverheat ? '#ef4444' : nightMode ? '#ffb020' : '#facc15'}
          />
        </g>
        <circle
          cx={DIAL_CENTER}
          cy={DIAL_CENTER}
          r="7"
          fill="#1e293b"
          stroke={tickInk}
          strokeWidth="1.5"
        />
      </InstrumentHousing>
    </div>
  )
}

function formatFlightTime(seconds: number | null): string {
  if (seconds == null) return '--:--'
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

/**
 * Retro backlit aviation LCD Fuel / Battery Gauge.
 * Switches to warm amber night backlighting when nightMode is active.
 */
export function BatteryLcdGauge({
  battery,
  flightTimeSec,
  inAir,
  nightMode = false
}: {
  battery: number | null
  flightTimeSec: number | null
  inAir: boolean
  nightMode?: boolean
}) {
  const TOTAL_SEGMENTS = 16
  const pct = battery != null ? clamp(battery, 0, 100) : 0
  const litSegments =
    battery != null ? Math.round((pct / 100) * TOTAL_SEGMENTS) : 0
  const isCritical = battery != null && pct <= 20
  const isLow = battery != null && pct > 20 && pct <= 35

  return (
    <div className="instrument-tile">
      <div className="instrument-tile__head">
        <span className="instrument-tile__title">Fuel / Battery</span>
        <span className="instrument-tile__code mono">
          {inAir ? 'AIRBORNE' : 'GROUND'}
        </span>
      </div>

      <div className={`lcd-bezel ${nightMode ? 'lcd-bezel--night' : ''}`}>
        <div
          className={`lcd-screen ${nightMode ? 'lcd-screen--night' : ''} ${isCritical ? 'lcd-screen--critical' : isLow ? 'lcd-screen--low' : ''}`}
        >
          <div className="lcd-top-row mono">
            <span className="lcd-tag">FUEL QTY</span>
            <span className="lcd-warn-flag">
              {isCritical ? 'LOW FUEL!' : isLow ? 'CAUTION' : 'NOMINAL'}
            </span>
          </div>

          <div className="lcd-main-value mono">
            {battery != null ? `${String(pct).padStart(2, '0')}%` : '--%'}
          </div>

          <div
            className="lcd-bar"
            role="meter"
            aria-label="Battery level"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={battery ?? 0}
          >
            {Array.from({ length: TOTAL_SEGMENTS }, (_, idx) => {
              const isLit = idx < litSegments
              const segZone = idx < 3 ? 'crit' : idx < 6 ? 'warn' : 'ok'
              return (
                <span
                  key={idx}
                  className={`lcd-seg ${isLit ? `lcd-seg--on lcd-seg--${segZone}` : ''}`}
                />
              )
            })}
          </div>

          <div className="lcd-scale mono">
            <span>E</span>
            <span>1/4</span>
            <span>1/2</span>
            <span>3/4</span>
            <span>F</span>
          </div>

          <div className="lcd-footer mono">
            <span>FLT TIME</span>
            <strong>{formatFlightTime(flightTimeSec)}</strong>
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Soviet landing-gear-style dual annunciator indicator for Normal vs Slow Speed Mode.
 * Normal rate = glowing GREEN jewel lamp; Slow / precision rate = glowing RED jewel lamp.
 */
export function SpeedModeIndicator({
  slowModeActive,
  nightMode = false
}: {
  slowModeActive: boolean
  nightMode?: boolean
}) {
  const normalLit = !slowModeActive
  const slowLit = slowModeActive
  const dimText = nightMode ? '#7a5429' : '#64748b'
  const dimSubText = nightMode ? '#5c3e1d' : '#475569'

  return (
    <div className="instrument-tile">
      <div className="instrument-tile__head">
        <span className="instrument-tile__title">Speed Rate</span>
        <span
          className={`instrument-tile__code mono ${slowLit ? 'text-danger' : ''}`}
        >
          {slowLit ? 'SLOW' : 'NORMAL'}
        </span>
      </div>

      <InstrumentHousing
        withDialCircle={false}
        nightMode={nightMode}
        ariaLabel={`Speed mode indicator: ${slowLit ? 'Slow mode active' : 'Normal mode active'}`}
      >
        <defs>
          <radialGradient id="lamp-green-on" cx="42%" cy="38%" r="58%">
            <stop offset="0%" stopColor="#bbf7d0" />
            <stop offset="45%" stopColor="#22c55e" />
            <stop offset="100%" stopColor="#14532d" />
          </radialGradient>
          <radialGradient id="lamp-green-off" cx="45%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#1b3324" />
            <stop offset="100%" stopColor="#0a160f" />
          </radialGradient>
          <radialGradient id="lamp-red-on" cx="42%" cy="38%" r="58%">
            <stop offset="0%" stopColor="#fecaca" />
            <stop offset="45%" stopColor="#ef4444" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </radialGradient>
          <radialGradient id="lamp-red-off" cx="45%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#351919" />
            <stop offset="100%" stopColor="#170909" />
          </radialGradient>
          <filter
            id="lamp-glow-green"
            x="-40%"
            y="-40%"
            width="180%"
            height="180%"
          >
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter
            id="lamp-glow-red"
            x="-40%"
            y="-40%"
            width="180%"
            height="180%"
          >
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect
          x="28"
          y="26"
          width="144"
          height="148"
          rx="12"
          fill={nightMode ? '#140d06' : '#0c1114'}
          stroke={nightMode ? '#5c3a16' : '#2a353a'}
          strokeWidth="1.6"
        />

        <line
          x1="40"
          y1="100"
          x2="160"
          y2="100"
          stroke={nightMode ? '#3b240d' : '#232e33'}
          strokeWidth="1.5"
        />

        <g>
          <circle
            cx="72"
            cy="64"
            r="22"
            fill="#1f282d"
            stroke="#39464d"
            strokeWidth="2"
          />
          <circle
            cx="72"
            cy="64"
            r="17"
            fill={normalLit ? 'url(#lamp-green-on)' : 'url(#lamp-green-off)'}
            filter={normalLit ? 'url(#lamp-glow-green)' : undefined}
          />
          <ellipse
            cx="66"
            cy="57"
            rx="5.5"
            ry="3.2"
            fill="rgba(255,255,255,0.28)"
            transform="rotate(-25 66 57)"
          />

          <text
            x="104"
            y="60"
            fill={normalLit ? '#86efac' : dimText}
            fontSize="12"
            fontWeight="800"
            fontFamily="ui-monospace, Consolas, monospace"
          >
            NORM
          </text>
          <text
            x="104"
            y="74"
            fill={normalLit ? '#bbf7d0' : dimSubText}
            fontSize="8.5"
            fontWeight="700"
            fontFamily="ui-monospace, Consolas, monospace"
          >
            FULL RATE
          </text>
        </g>

        <g>
          <circle
            cx="72"
            cy="136"
            r="22"
            fill="#1f282d"
            stroke="#39464d"
            strokeWidth="2"
          />
          <circle
            cx="72"
            cy="136"
            r="17"
            fill={slowLit ? 'url(#lamp-red-on)' : 'url(#lamp-red-off)'}
            filter={slowLit ? 'url(#lamp-glow-red)' : undefined}
          />
          <ellipse
            cx="66"
            cy="129"
            rx="5.5"
            ry="3.2"
            fill="rgba(255,255,255,0.28)"
            transform="rotate(-25 66 129)"
          />

          <text
            x="104"
            y="132"
            fill={slowLit ? '#fca5a5' : dimText}
            fontSize="12"
            fontWeight="800"
            fontFamily="ui-monospace, Consolas, monospace"
          >
            SLOW
          </text>
          <text
            x="104"
            y="146"
            fill={slowLit ? '#fecaca' : dimSubText}
            fontSize="8.5"
            fontWeight="700"
            fontFamily="ui-monospace, Consolas, monospace"
          >
            PRECISION
          </text>
        </g>
      </InstrumentHousing>
    </div>
  )
}

/**
 * Aviation Collective / Throttle Power Gauge inside the same 200x200 housing.
 * Supports both 'centered' (-100..+100 hover-center) and 'slider' (0..100%) throttle modes.
 */
export function ThrottleGauge({
  throttle,
  mode = 'centered',
  nightMode = false
}: {
  throttle: number
  mode?: AxisInputMode
  nightMode?: boolean
}) {
  const isSlider = mode === 'slider'
  const clamped = isSlider ? clamp(throttle, 0, 100) : clamp(throttle, -100, 100)

  const BAR_TOP = 36
  const BAR_BOTTOM = 152
  const BAR_HEIGHT = BAR_BOTTOM - BAR_TOP
  const BAR_CENTER = BAR_TOP + BAR_HEIGHT / 2

  const pointerY = isSlider
    ? BAR_BOTTOM - (clamped / 100) * BAR_HEIGHT
    : BAR_CENTER - (clamped / 100) * (BAR_HEIGHT / 2)

  const fillY = isSlider ? pointerY : Math.min(BAR_CENTER, pointerY)
  const fillHeight = isSlider
    ? Math.max(0, BAR_BOTTOM - pointerY)
    : Math.abs(pointerY - BAR_CENTER)

  const fillColor = isSlider
    ? clamped >= 85
      ? '#ef4444'
      : clamped >= 60
        ? '#f59e0b'
        : nightMode
          ? '#ffb020'
          : '#22c55e'
    : clamped >= 0
      ? nightMode
        ? '#ffb020'
        : '#38bdf8'
      : '#f97316'

  const ink = nightMode ? '#ffc266' : '#e2e8f0'
  const mutedInk = nightMode ? '#c88029' : '#94a3b8'
  const accent = nightMode ? '#ff9f1c' : '#facc15'

  const marks = isSlider
    ? [
        { label: '100', y: BAR_TOP },
        { label: '75', y: BAR_TOP + BAR_HEIGHT * 0.25 },
        { label: '50', y: BAR_CENTER },
        { label: '25', y: BAR_TOP + BAR_HEIGHT * 0.75 },
        { label: '0', y: BAR_BOTTOM }
      ]
    : [
        { label: '+100', y: BAR_TOP },
        { label: '+50', y: BAR_TOP + BAR_HEIGHT * 0.25 },
        { label: 'HVR', y: BAR_CENTER },
        { label: '-50', y: BAR_TOP + BAR_HEIGHT * 0.75 },
        { label: '-100', y: BAR_BOTTOM }
      ]

  const readoutText = isSlider
    ? `${clamped}%`
    : `${clamped > 0 ? '+' : ''}${clamped}%`

  return (
    <div className="instrument-tile">
      <div className="instrument-tile__head">
        <span className="instrument-tile__title">Throttle</span>
        <span className="instrument-tile__code mono">{readoutText}</span>
      </div>

      <InstrumentHousing
        withDialCircle={false}
        nightMode={nightMode}
        ariaLabel={`Throttle gauge: ${readoutText}`}
      >
        <rect
          x="26"
          y="24"
          width="148"
          height="152"
          rx="12"
          fill={nightMode ? '#140d06' : '#0c1114'}
          stroke={nightMode ? '#5c3a16' : '#2a353a'}
          strokeWidth="1.6"
        />

        {nightMode && (
          <rect
            x="28"
            y="26"
            width="144"
            height="148"
            rx="10"
            fill="url(#night-amber-backlight)"
          />
        )}

        {/* Graduated scale ticks & labels on left side */}
        {marks.map(({ label, y }) => {
          const isZero = label === 'HVR' || label === '0'
          return (
            <g key={label}>
              <line
                x1="76"
                y1={y}
                x2="86"
                y2={y}
                stroke={isZero ? accent : ink}
                strokeWidth={isZero ? 2 : 1.3}
              />
              <text
                x="72"
                y={y + 3}
                textAnchor="end"
                fill={isZero ? accent : ink}
                fontSize="8.5"
                fontWeight="700"
                fontFamily="ui-monospace, Consolas, monospace"
              >
                {label}
              </text>
            </g>
          )
        })}

        {/* Minor ticks */}
        {Array.from({ length: 9 }, (_, i) => i).map((i) => {
          const y = BAR_TOP + (i / 8) * BAR_HEIGHT
          if (i % 2 === 0) return null
          return (
            <line
              key={i}
              x1="80"
              y1={y}
              x2="86"
              y2={y}
              stroke={mutedInk}
              strokeWidth="1"
            />
          )
        })}

        {/* Vertical throttle bar track */}
        <rect
          x="90"
          y={BAR_TOP}
          width="26"
          height={BAR_HEIGHT}
          rx="4"
          fill="#06090b"
          stroke={nightMode ? '#6e4214' : '#334155'}
          strokeWidth="1.4"
        />

        {/* Active throttle bar fill */}
        {fillHeight > 0.5 && (
          <rect
            x="92"
            y={fillY}
            width="22"
            height={fillHeight}
            rx="2"
            fill={fillColor}
          />
        )}

        {/* Hover center reference line in centered mode */}
        {!isSlider && (
          <line
            x1="88"
            y1={BAR_CENTER}
            x2="118"
            y2={BAR_CENTER}
            stroke={accent}
            strokeWidth="1.8"
          />
        )}

        {/* Sliding pointer triangle on right of bar */}
        <polygon
          points={`121,${pointerY} 131,${pointerY - 5.5} 131,${pointerY + 5.5}`}
          fill={accent}
        />

        {/* Side status column */}
        <text
          x="148"
          y="54"
          textAnchor="middle"
          fill={mutedInk}
          fontSize="7.5"
          fontWeight="700"
          fontFamily="ui-monospace, Consolas, monospace"
        >
          {isSlider ? 'MAX' : 'CLIMB'}
        </text>
        <text
          x="148"
          y="144"
          textAnchor="middle"
          fill={mutedInk}
          fontSize="7.5"
          fontWeight="700"
          fontFamily="ui-monospace, Consolas, monospace"
        >
          {isSlider ? 'IDLE' : 'DESC'}
        </text>

        {/* Bottom digital percentage box */}
        <rect
          x="60"
          y="157"
          width="80"
          height="16"
          rx="3"
          fill={nightMode ? '#1a0e04' : '#06090b'}
          stroke={nightMode ? '#6e4214' : '#334155'}
          strokeWidth="1"
        />
        <text
          x="100"
          y="168.5"
          textAnchor="middle"
          fill={ink}
          fontSize="9.5"
          fontWeight="700"
          fontFamily="ui-monospace, Consolas, monospace"
        >
          THR {readoutText}
        </text>
      </InstrumentHousing>
    </div>
  )
}

export type SwitchLedColor = 'green' | 'red' | 'amber' | 'cyan'

/**
 * Square helicopter/aircraft Korry-style illuminated pushbutton with a
 * centered recessed LED indicator.
 */
export function AircraftSwitch({
  label,
  subLabel,
  active,
  ledColor = 'amber',
  disabled = false,
  title,
  onClick
}: {
  label: string
  subLabel?: string
  active: boolean
  ledColor?: SwitchLedColor
  disabled?: boolean
  title?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`aircraft-switch ${active ? 'aircraft-switch--on' : ''} aircraft-switch--${ledColor}`}
      disabled={disabled}
      title={title}
      aria-pressed={active}
      onClick={onClick}
    >
      <span className="aircraft-switch__cap">
        <span className="aircraft-switch__label mono">{label}</span>
        <span className="aircraft-switch__led" aria-hidden="true" />
        <span className="aircraft-switch__sub mono">
          {subLabel ?? (active ? 'ON' : 'OFF')}
        </span>
      </span>
    </button>
  )
}

/**
 * Guarded helicopter / jet Engine-Fire style Emergency Stop switch with
 * yellow/black hazard striping and glowing crimson backlit push-cap.
 */
export function EngineFireSwitch({
  disabled = false,
  title = 'Emergency Stop — immediate motor cutoff',
  onClick
}: {
  disabled?: boolean
  title?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="fire-switch"
      disabled={disabled}
      title={title}
      onClick={onClick}
    >
      <span className="fire-switch__guard" aria-hidden="true" />
      <span className="fire-switch__cap">
        <span className="fire-switch__top mono">EMERG</span>
        <span className="fire-switch__led" aria-hidden="true" />
        <span className="fire-switch__bottom mono">CUT</span>
      </span>
    </button>
  )
}

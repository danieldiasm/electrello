const DIAL_CENTER = 100
const DIAL_RADIUS = 80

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
  ariaLabel
}: {
  children: React.ReactNode
  ariaLabel: string
}) {
  return (
    <svg
      viewBox="0 0 200 200"
      className="dial-svg"
      role="img"
      aria-label={ariaLabel}
    >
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
      <circle
        cx={DIAL_CENTER}
        cy={DIAL_CENTER}
        r={DIAL_RADIUS + 4}
        fill="#0d1215"
        stroke="#2f3a3f"
        strokeWidth="2"
      />
      {children}
    </svg>
  )
}

/**
 * Real-plane Directional Gyro / Heading Indicator (Soviet ГМК / КИ-13 style).
 * Rotates a 360-degree compass rose beneath a fixed yellow lubber triangle.
 */
export function HeadingIndicator({ yaw }: { yaw: number }) {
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

  return (
    <div className="instrument-tile">
      <div className="instrument-tile__head">
        <span className="instrument-tile__title">Heading (DG)</span>
        <span className="instrument-tile__code mono">
          {String(heading).padStart(3, '0')}°
        </span>
      </div>
      <InstrumentHousing ariaLabel={`Heading indicator: ${heading} degrees`}>
        {/* Rotating compass card */}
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
                  stroke={deg === 0 ? '#ef4444' : '#e2e8f0'}
                  strokeWidth={isMajor ? 2 : 1.1}
                />
                {label && (
                  <text
                    x={textPos.x}
                    y={textPos.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={
                      deg === 0
                        ? '#f87171'
                        : isCardinal
                          ? '#facc15'
                          : '#e2e8f0'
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

        {/* Fixed top lubber triangle */}
        <polygon
          points="100,19 94,30 106,30"
          fill="#facc15"
        />

        {/* Fixed miniature top-down aircraft silhouette */}
        <g fill="#facc15" opacity="0.92">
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
 * Major ticks every 1 m, minor ticks every 0.2 m, plus digital cm drum.
 */
export function AltimeterDial({ heightCm }: { heightCm: number | null }) {
  const MAX_METERS = 10
  const safeCm = heightCm ?? 0
  const meters = clamp(safeCm / 100, 0, MAX_METERS)
  // Full 360° sweep starting at 12 o'clock (0 m = 0°, 10 m = 360°)
  const needleAngle = (meters / MAX_METERS) * 360
  const minorTicks = Array.from({ length: 50 }, (_, i) => i)

  return (
    <div className="instrument-tile">
      <div className="instrument-tile__head">
        <span className="instrument-tile__title">Altimeter</span>
        <span className="instrument-tile__code mono">
          {heightCm != null ? `${(safeCm / 100).toFixed(2)} m` : '—'}
        </span>
      </div>
      <InstrumentHousing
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
                stroke={isMajor ? '#f8fafc' : 'rgba(226,232,240,0.55)'}
                strokeWidth={isMajor ? 2 : 1}
              />
              {isMajor && (
                <text
                  x={textPos.x}
                  y={textPos.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#f8fafc"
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
          fill="#94a3b8"
          fontSize="8.5"
          fontWeight="700"
          fontFamily="ui-monospace, Consolas, monospace"
        >
          ALT · METERS
        </text>

        {/* Digital cm drum window */}
        <rect
          x="66"
          y="122"
          width="68"
          height="22"
          rx="4"
          fill="#06090b"
          stroke="#334155"
          strokeWidth="1.2"
        />
        <text
          x={DIAL_CENTER}
          y="136.5"
          textAnchor="middle"
          fill="#e2e8f0"
          fontSize="11"
          fontWeight="700"
          fontFamily="ui-monospace, Consolas, monospace"
        >
          {heightCm != null ? `${heightCm} cm` : '--- cm'}
        </text>

        {/* Sweeping altimeter needle */}
        <g transform={`rotate(${needleAngle} ${DIAL_CENTER} ${DIAL_CENTER})`}>
          <polygon
            points="100,26 96.5,104 100,116 103.5,104"
            fill="#f8fafc"
          />
          <polygon points="100,26 98,42 102,42" fill="#facc15" />
        </g>
        <circle cx={DIAL_CENTER} cy={DIAL_CENTER} r="7" fill="#1e293b" stroke="#f8fafc" strokeWidth="1.5" />
      </InstrumentHousing>
    </div>
  )
}

/**
 * Soviet helicopter-style Engine / VPU Temperature Dial (0-100°C).
 * Ryze Tello zones: Green <= 70°C (normal), Amber 70-85°C (warm), Red 85-100°C (overheat).
 */
export function EngineTempDial({ tempC }: { tempC: number | null }) {
  const MIN_ANGLE = -130
  const MAX_ANGLE = 130
  const tempToAngle = (t: number): number =>
    MIN_ANGLE + (clamp(t, 0, 100) / 100) * (MAX_ANGLE - MIN_ANGLE)

  const value = tempC ?? 0
  const needleAngle = tempToAngle(value)
  const isOverheat = tempC != null && tempC >= 85
  const isWarm = tempC != null && tempC >= 70 && tempC < 85
  const majorMarks = [0, 20, 40, 60, 80, 100]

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
        ariaLabel={`Core temperature: ${tempC != null ? `${tempC} degrees Celsius` : 'no data'}`}
      >
        {/* Colored operating arcs */}
        <path
          d={describeArc(DIAL_CENTER, DIAL_CENTER, DIAL_RADIUS - 8, tempToAngle(20), tempToAngle(70))}
          fill="none"
          stroke="#22c55e"
          strokeWidth="6"
          opacity="0.85"
        />
        <path
          d={describeArc(DIAL_CENTER, DIAL_CENTER, DIAL_RADIUS - 8, tempToAngle(70), tempToAngle(85))}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="6"
          opacity="0.9"
        />
        <path
          d={describeArc(DIAL_CENTER, DIAL_CENTER, DIAL_RADIUS - 8, tempToAngle(85), tempToAngle(100))}
          fill="none"
          stroke="#ef4444"
          strokeWidth="7"
          opacity="0.95"
        />

        {/* Tick marks every 10°C */}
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
                stroke={t >= 85 ? '#fca5a5' : '#f1f5f9'}
                strokeWidth={isMajor ? 2 : 1.2}
              />
              {isMajor && (
                <text
                  x={textPos.x}
                  y={textPos.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={t >= 80 ? '#fca5a5' : '#e2e8f0'}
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
          fill="#94a3b8"
          fontSize="8.5"
          fontWeight="700"
          fontFamily="ui-monospace, Consolas, monospace"
        >
          VPU TEMP °C
        </text>

        {/* Overheat warning lamp */}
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
            fill={isOverheat ? '#fca5a5' : '#64748b'}
            fontSize="7.5"
            fontWeight="700"
            fontFamily="ui-monospace, Consolas, monospace"
          >
            {isOverheat ? 'OVERHEAT' : 'MAX 85°C'}
          </text>
        </g>

        {/* Needle */}
        <g transform={`rotate(${needleAngle} ${DIAL_CENTER} ${DIAL_CENTER})`}>
          <polygon
            points="100,28 97,102 100,114 103,102"
            fill={isOverheat ? '#ef4444' : '#facc15'}
          />
        </g>
        <circle cx={DIAL_CENTER} cy={DIAL_CENTER} r="7" fill="#1e293b" stroke="#e2e8f0" strokeWidth="1.5" />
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
 * Retro backlit aviation LCD Fuel / Battery Gauge with segmented bar,
 * bold percentage readout, and flight timer.
 */
export function BatteryLcdGauge({
  battery,
  flightTimeSec,
  inAir
}: {
  battery: number | null
  flightTimeSec: number | null
  inAir: boolean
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

      <div className="lcd-bezel">
        <div
          className={`lcd-screen ${isCritical ? 'lcd-screen--critical' : isLow ? 'lcd-screen--low' : ''}`}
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
              const segZone =
                idx < 3 ? 'crit' : idx < 6 ? 'warn' : 'ok'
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

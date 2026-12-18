interface ArtificialHorizonProps {
  pitch: number
  roll: number
  yaw: number
  isPreview?: boolean
}

const CENTER = 120
const RADIUS = 98
const PX_PER_DEGREE = 2.4
const PITCH_MARKS = [-30, -20, -10, 10, 20, 30]
const PITCH_HALF_MARKS = [-25, -15, -5, 5, 15, 25]
const BANK_MARKS = [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function normalizeHeading(yaw: number): number {
  const mod = ((Math.round(yaw) % 360) + 360) % 360
  return mod
}

export function ArtificialHorizon({
  pitch,
  roll,
  yaw,
  isPreview = false
}: ArtificialHorizonProps) {
  const clampedPitch = clamp(pitch, -45, 45)
  const clampedRoll = clamp(roll, -90, 90)
  const pitchOffset = clampedPitch * PX_PER_DEGREE
  const heading = normalizeHeading(yaw)

  return (
    <div className="horizon-instrument">
      <div className="horizon-bezel">
        <svg
          viewBox="0 0 240 240"
          className="horizon-svg"
          role="img"
          aria-label={`Artificial horizon: pitch ${Math.round(pitch)} degrees, roll ${Math.round(roll)} degrees, heading ${heading} degrees`}
        >
          <defs>
            <clipPath id="horizon-dial-clip">
              <circle cx={CENTER} cy={CENTER} r={RADIUS} />
            </clipPath>
            <linearGradient id="horizon-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e4d6b" />
              <stop offset="100%" stopColor="#4689ad" />
            </linearGradient>
            <linearGradient id="horizon-ground" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6f4826" />
              <stop offset="100%" stopColor="#3c2411" />
            </linearGradient>
            <radialGradient id="horizon-vignette" cx="50%" cy="50%" r="50%">
              <stop offset="72%" stopColor="rgba(0,0,0,0)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.45)" />
            </radialGradient>
          </defs>

          {/* Outer matte instrument housing + 4 mounting screws */}
          <rect
            x="4"
            y="4"
            width="232"
            height="232"
            rx="22"
            fill="#151b1e"
            stroke="#0a0e10"
            strokeWidth="3"
          />
          {[
            [24, 24],
            [216, 24],
            [24, 216],
            [216, 216]
          ].map(([sx, sy], idx) => (
            <g key={idx}>
              <circle cx={sx} cy={sy} r="7" fill="#232c30" stroke="#0c1012" strokeWidth="1.5" />
              <line
                x1={sx - 4}
                y1={sy - 2}
                x2={sx + 4}
                y2={sy + 2}
                stroke="#0b0f11"
                strokeWidth="1.5"
              />
            </g>
          ))}

          {/* Recessed dial bezel ring */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS + 5}
            fill="#0b0f11"
            stroke="#2f3a3f"
            strokeWidth="2"
          />

          {/* Attitude sphere (clipped to circular dial) */}
          <g clipPath="url(#horizon-dial-clip)">
            <g
              transform={`rotate(${-clampedRoll} ${CENTER} ${CENTER}) translate(0 ${pitchOffset})`}
            >
              {/* Sky hemisphere */}
              <rect
                x={-120}
                y={-220}
                width={480}
                height={CENTER + 220}
                fill="url(#horizon-sky)"
              />
              {/* Ground hemisphere */}
              <rect
                x={-120}
                y={CENTER}
                width={480}
                height={340}
                fill="url(#horizon-ground)"
              />
              {/* Horizon line */}
              <line
                x1={-120}
                y1={CENTER}
                x2={360}
                y2={CENTER}
                stroke="#f8fafc"
                strokeWidth="2.4"
              />

              {/* Major pitch ladder marks (+/-10, 20, 30 deg) */}
              {PITCH_MARKS.map((deg) => {
                const y = CENTER - deg * PX_PER_DEGREE
                const halfWidth = Math.abs(deg) === 20 ? 32 : 24
                return (
                  <g key={deg}>
                    <line
                      x1={CENTER - halfWidth}
                      y1={y}
                      x2={CENTER + halfWidth}
                      y2={y}
                      stroke="#f1f5f9"
                      strokeWidth="1.8"
                    />
                    <text
                      x={CENTER - halfWidth - 6}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="#f1f5f9"
                      fontSize="9"
                      fontFamily="ui-monospace, Consolas, monospace"
                    >
                      {Math.abs(deg)}
                    </text>
                    <text
                      x={CENTER + halfWidth + 6}
                      y={y + 3.5}
                      textAnchor="start"
                      fill="#f1f5f9"
                      fontSize="9"
                      fontFamily="ui-monospace, Consolas, monospace"
                    >
                      {Math.abs(deg)}
                    </text>
                  </g>
                )
              })}

              {/* Half-step pitch marks (+/-5, 15, 25 deg) */}
              {PITCH_HALF_MARKS.map((deg) => {
                const y = CENTER - deg * PX_PER_DEGREE
                return (
                  <line
                    key={deg}
                    x1={CENTER - 10}
                    y1={y}
                    x2={CENTER + 10}
                    y2={y}
                    stroke="rgba(241,245,249,0.75)"
                    strokeWidth="1.2"
                  />
                )
              })}
            </g>

            {/* Fixed top bank-angle tick ring */}
            <g>
              {BANK_MARKS.map((deg) => {
                const isMajor = deg === 0 || Math.abs(deg) === 30 || Math.abs(deg) === 60
                const tickLen = deg === 0 ? 11 : isMajor ? 9 : 5
                return (
                  <line
                    key={deg}
                    x1={CENTER}
                    y1={CENTER - RADIUS + 2}
                    x2={CENTER}
                    y2={CENTER - RADIUS + 2 + tickLen}
                    stroke={deg === 0 ? '#facc15' : '#e2e8f0'}
                    strokeWidth={isMajor ? 2 : 1.3}
                    transform={`rotate(${deg} ${CENTER} ${CENTER})`}
                  />
                )
              })}
            </g>

            {/* Rotating bank pointer triangle */}
            <polygon
              points={`${CENTER},${CENTER - RADIUS + 14} ${CENTER - 5},${CENTER - RADIUS + 23} ${CENTER + 5},${CENTER - RADIUS + 23}`}
              fill="#facc15"
              transform={`rotate(${-clampedRoll} ${CENTER} ${CENTER})`}
            />

            {/* Subtle glass vignette */}
            <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="url(#horizon-vignette)" />

            {/* Fixed Soviet-style yellow aircraft reference silhouette */}
            <g stroke="#facc15" strokeWidth="3" strokeLinecap="round" fill="none">
              <line x1={CENTER - 42} y1={CENTER} x2={CENTER - 14} y2={CENTER} />
              <line x1={CENTER + 14} y1={CENTER} x2={CENTER + 42} y2={CENTER} />
              <polyline points={`${CENTER - 14},${CENTER} ${CENTER - 7},${CENTER + 7} ${CENTER},${CENTER} ${CENTER + 7},${CENTER + 7} ${CENTER + 14},${CENTER}`} />
            </g>
            <circle cx={CENTER} cy={CENTER} r="2.8" fill="#facc15" />
          </g>
        </svg>
      </div>

      <div className="horizon-readouts mono">
        <div className="horizon-readout">
          <span className="horizon-readout__label">PITCH</span>
          <span className="horizon-readout__val">
            {pitch >= 0 ? '+' : ''}
            {Math.round(pitch)}°
          </span>
        </div>
        <div className="horizon-readout">
          <span className="horizon-readout__label">ROLL</span>
          <span className="horizon-readout__val">
            {roll >= 0 ? '+' : ''}
            {Math.round(roll)}°
          </span>
        </div>
        <div className="horizon-readout">
          <span className="horizon-readout__label">HDG</span>
          <span className="horizon-readout__val">
            {String(heading).padStart(3, '0')}°
          </span>
        </div>
      </div>

      {isPreview && (
        <p className="horizon-preview-note">
          Stick-linked preview active — move your joystick to test the horizon
          before connecting a real Tello IMU.
        </p>
      )}
    </div>
  )
}

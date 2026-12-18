import type {
  AudioCueConfig,
  AudioCueKey,
  AudioCustomizationConfig,
  AudioThresholds
} from '@shared/types'
import { DEFAULT_SOUND_URLS } from '../hooks/useAudioAlerts'
import { AircraftSwitch } from './CockpitInstruments'

interface CustomizationsViewProps {
  config: AudioCustomizationConfig
  activeLoops: Record<'lowBattery' | 'highTemp' | 'excessiveTilt', boolean>
  crashActive: boolean
  previewingCue: AudioCueKey | null
  fileErrors: Partial<Record<AudioCueKey, string>>
  nightMode: boolean
  onToggleNightMode: () => void
  onUpdateCue: (key: AudioCueKey, patch: Partial<AudioCueConfig>) => void
  onUpdateThresholds: (patch: Partial<AudioThresholds>) => void
  onSetMasterVolume: (volume: number) => void
  onPickAudioFile: (key: AudioCueKey) => void
  onTestCue: (key: AudioCueKey) => void
  onResetAudioConfig: () => void
}

const CUE_METADATA: Array<{
  key: AudioCueKey
  code: string
  modeBadge: 'LOOP' | '1-SHOT'
  label: string
  description: string
  danger?: boolean
}> = [
  {
    key: 'lowBattery',
    code: 'BATT',
    modeBadge: 'LOOP',
    label: 'Low Battery Warning',
    description: 'Loops continuously while battery is at or below threshold.',
    danger: true
  },
  {
    key: 'highTemp',
    code: 'TEMP',
    modeBadge: 'LOOP',
    label: 'High Core Temperature',
    description: 'Loops continuously while Tello VPU temperature is too high.',
    danger: true
  },
  {
    key: 'excessiveTilt',
    code: 'BANK',
    modeBadge: 'LOOP',
    label: 'Excessive Tilt / Bank Angle',
    description: 'Loops while pitch or roll exceeds the configured tilt limit.',
    danger: true
  },
  {
    key: 'crashDetected',
    code: 'CRSH',
    modeBadge: '1-SHOT',
    label: 'Crash / Hard Impact Detected',
    description:
      'Triggers on accelerometer G-force spike (agx/agy/agz) or extreme tumble.',
    danger: true
  },
  {
    key: 'recordToggle',
    code: 'REC',
    modeBadge: '1-SHOT',
    label: 'Start / Stop Recording',
    description: 'Plays confirmation tone when MP4 recording starts or stops.'
  },
  {
    key: 'photoCapture',
    code: 'SNAP',
    modeBadge: '1-SHOT',
    label: 'Photo Capture',
    description: 'Plays shutter sound whenever a JPEG snapshot is captured.'
  }
]

export function CustomizationsView({
  config,
  activeLoops,
  crashActive,
  previewingCue,
  fileErrors,
  nightMode,
  onToggleNightMode,
  onUpdateCue,
  onUpdateThresholds,
  onSetMasterVolume,
  onPickAudioFile,
  onTestCue,
  onResetAudioConfig
}: CustomizationsViewProps) {
  const anyAlertActive =
    activeLoops.lowBattery ||
    activeLoops.highTemp ||
    activeLoops.excessiveTilt ||
    crashActive

  return (
    <div className="cockpit-panel avionics-setup">
      {/* Top Panel: Master Audio Bus & Trigger Thresholds */}
      <section className="cockpit-card">
        <div className="cockpit-card__header">
          <div>
            <h2>Cockpit Audio Warning System</h2>
            <span className="cockpit-sub mono">
              {anyAlertActive
                ? 'MASTER CAUTION ACTIVE — AUDIO ALERT ENGAGED'
                : 'BUNDLED AVIATION WAV PACK ACTIVE · CUSTOM WAV/MP3/OGG SUPPORTED'}
            </span>
          </div>

          <div className="cockpit-switch-bank">
            <AircraftSwitch
              label="NIGHT"
              subLabel={nightMode ? 'ON' : 'DAY'}
              ledColor="amber"
              active={nightMode}
              title="Toggle Night Mode"
              onClick={onToggleNightMode}
            />
            <AircraftSwitch
              label="RESET"
              subLabel="DFLT"
              ledColor="amber"
              active={false}
              title="Restore default bundled aviation sounds and thresholds"
              onClick={onResetAudioConfig}
            />
          </div>
        </div>

        <div className="av-audio-master-grid">
          <label className="av-tuning-control">
            <div className="av-mfd-channel__head mono">
              <span>MASTER AUDIO VOLUME</span>
              <strong>{Math.round(config.masterVolume * 100)}%</strong>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={config.masterVolume}
              onChange={(e) => onSetMasterVolume(Number(e.target.value))}
            />
          </label>

          <label className="av-tuning-control">
            <div className="av-mfd-channel__head mono">
              <span>LOW BATTERY THRESHOLD</span>
              <strong>≤ {config.thresholds.lowBatteryPct}%</strong>
            </div>
            <input
              type="range"
              min={5}
              max={45}
              step={1}
              value={config.thresholds.lowBatteryPct}
              onChange={(e) =>
                onUpdateThresholds({ lowBatteryPct: Number(e.target.value) })
              }
            />
          </label>

          <label className="av-tuning-control">
            <div className="av-mfd-channel__head mono">
              <span>HIGH TEMP THRESHOLD</span>
              <strong>≥ {config.thresholds.highTempC}°C</strong>
            </div>
            <input
              type="range"
              min={65}
              max={95}
              step={1}
              value={config.thresholds.highTempC}
              onChange={(e) =>
                onUpdateThresholds({ highTempC: Number(e.target.value) })
              }
            />
          </label>

          <label className="av-tuning-control">
            <div className="av-mfd-channel__head mono">
              <span>MAX TILT / BANK ANGLE</span>
              <strong>≥ {config.thresholds.maxTiltDeg}°</strong>
            </div>
            <input
              type="range"
              min={15}
              max={55}
              step={1}
              value={config.thresholds.maxTiltDeg}
              onChange={(e) =>
                onUpdateThresholds({ maxTiltDeg: Number(e.target.value) })
              }
            />
          </label>

          <label className="av-tuning-control">
            <div className="av-mfd-channel__head mono">
              <span>CRASH IMPACT SENSITIVITY</span>
              <strong>≥ {config.thresholds.crashAccelG.toFixed(1)} G</strong>
            </div>
            <input
              type="range"
              min={1.8}
              max={4.5}
              step={0.1}
              value={config.thresholds.crashAccelG}
              onChange={(e) =>
                onUpdateThresholds({ crashAccelG: Number(e.target.value) })
              }
            />
          </label>
        </div>
      </section>

      {/* Audio Event Cues Matrix */}
      <section className="cockpit-card">
        <div className="cockpit-card__header">
          <div>
            <h2>Audio Cue Assignments</h2>
            <span className="cockpit-sub mono">
              TOGGLE EACH CUE ON/OFF · ENTER OR BROWSE ANY LOCAL AUDIO FILEPATH
              (LEAVE BLANK FOR BUILT-IN PLANE SOUND)
            </span>
          </div>
        </div>

        <div className="av-audio-list">
          {CUE_METADATA.map(
            ({ key, code, modeBadge, label, description, danger }) => {
              const cue = config.cues[key]
              const isPreviewing = previewingCue === key
              const isAlerting =
                (key === 'lowBattery' && activeLoops.lowBattery) ||
                (key === 'highTemp' && activeLoops.highTemp) ||
                (key === 'excessiveTilt' && activeLoops.excessiveTilt) ||
                (key === 'crashDetected' && crashActive)
              const err = fileErrors[key]
              const defaultLabel = DEFAULT_SOUND_URLS[key].replace('./', '')

              return (
                <div
                  key={key}
                  className={`av-audio-row ${isAlerting ? 'av-audio-row--alert' : ''} ${!cue.enabled ? 'av-audio-row--muted' : ''}`}
                >
                  <div className="av-audio-toggle-col">
                    <button
                      type="button"
                      className={`av-korry-mini av-korry-mini--wide mono ${cue.enabled ? 'av-korry-mini--green' : ''}`}
                      aria-pressed={cue.enabled}
                      onClick={() =>
                        onUpdateCue(key, { enabled: !cue.enabled })
                      }
                    >
                      <span className="av-korry-mini__led" />
                      {cue.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="av-audio-info">
                    <div className="av-audio-title-row">
                      <span
                        className={`av-ch-tag mono ${danger ? 'av-ch-tag--danger' : ''}`}
                      >
                        {code}
                      </span>
                      <strong>{label}</strong>
                      <span className="av-mode-chip mono">{modeBadge}</span>
                      {isAlerting && (
                        <span className="av-lamp av-lamp--red mono">
                          <span className="av-lamp__dot" />
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <span className="av-row-hint">{description}</span>
                    {err && (
                      <span className="av-audio-error mono">ERR: {err}</span>
                    )}
                  </div>

                  <div className="av-audio-path-col">
                    <input
                      type="text"
                      className="av-path-input mono"
                      aria-label={`${label} audio file path`}
                      placeholder={`Built-in (${defaultLabel})`}
                      value={cue.filePath ?? ''}
                      onChange={(e) =>
                        onUpdateCue(key, {
                          filePath: e.target.value.trim()
                            ? e.target.value
                            : null
                        })
                      }
                    />

                    <div className="av-audio-actions">
                      <button
                        type="button"
                        className="av-korry-mini mono"
                        onClick={() => onPickAudioFile(key)}
                      >
                        BROWSE
                      </button>

                      <button
                        type="button"
                        className={`av-korry-mini mono ${isPreviewing ? 'av-korry-mini--armed' : ''}`}
                        onClick={() => onTestCue(key)}
                      >
                        <span className="av-korry-mini__led" />
                        {isPreviewing ? 'STOP' : 'TEST'}
                      </button>

                      {cue.filePath && (
                        <button
                          type="button"
                          className="av-korry-mini mono"
                          title={`Revert to built-in ${defaultLabel}`}
                          onClick={() => onUpdateCue(key, { filePath: null })}
                        >
                          DFLT
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            }
          )}
        </div>
      </section>
    </div>
  )
}

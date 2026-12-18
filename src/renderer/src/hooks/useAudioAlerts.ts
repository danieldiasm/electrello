import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  AudioCueConfig,
  AudioCueKey,
  AudioCustomizationConfig,
  AudioThresholds,
  TelloState
} from '@shared/types'

const STORAGE_KEY = 'electrello.audioConfig.v1'
const CRASH_COOLDOWN_MS = 4000

export const DEFAULT_SOUND_URLS: Record<AudioCueKey, string> = {
  lowBattery: './sounds/low-battery.wav',
  highTemp: './sounds/high-temp.wav',
  excessiveTilt: './sounds/bank-angle.wav',
  crashDetected: './sounds/crash-impact.wav',
  recordToggle: './sounds/rec-toggle.wav',
  photoCapture: './sounds/photo-shutter.wav'
}

export const LOOPED_CUES: ReadonlySet<AudioCueKey> = new Set([
  'lowBattery',
  'highTemp',
  'excessiveTilt'
])

export const DEFAULT_AUDIO_CONFIG: AudioCustomizationConfig = {
  masterVolume: 0.8,
  cues: {
    lowBattery: { enabled: true, filePath: null },
    highTemp: { enabled: true, filePath: null },
    excessiveTilt: { enabled: true, filePath: null },
    crashDetected: { enabled: true, filePath: null },
    recordToggle: { enabled: true, filePath: null },
    photoCapture: { enabled: true, filePath: null }
  },
  thresholds: {
    lowBatteryPct: 20,
    highTempC: 85,
    maxTiltDeg: 35,
    crashAccelG: 2.5
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function loadAudioConfig(): AudioCustomizationConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return structuredClone(DEFAULT_AUDIO_CONFIG)
    const parsed = JSON.parse(raw) as Partial<AudioCustomizationConfig>
    const cues = { ...DEFAULT_AUDIO_CONFIG.cues }
    for (const key of Object.keys(cues) as AudioCueKey[]) {
      const savedCue = parsed.cues?.[key]
      if (savedCue) {
        cues[key] = {
          enabled:
            typeof savedCue.enabled === 'boolean'
              ? savedCue.enabled
              : cues[key].enabled,
          filePath:
            typeof savedCue.filePath === 'string' && savedCue.filePath.trim()
              ? savedCue.filePath.trim()
              : null
        }
      }
    }
    return {
      masterVolume:
        typeof parsed.masterVolume === 'number'
          ? clamp(parsed.masterVolume, 0, 1)
          : DEFAULT_AUDIO_CONFIG.masterVolume,
      cues,
      thresholds: {
        lowBatteryPct:
          typeof parsed.thresholds?.lowBatteryPct === 'number'
            ? clamp(parsed.thresholds.lowBatteryPct, 5, 50)
            : DEFAULT_AUDIO_CONFIG.thresholds.lowBatteryPct,
        highTempC:
          typeof parsed.thresholds?.highTempC === 'number'
            ? clamp(parsed.thresholds.highTempC, 60, 95)
            : DEFAULT_AUDIO_CONFIG.thresholds.highTempC,
        maxTiltDeg:
          typeof parsed.thresholds?.maxTiltDeg === 'number'
            ? clamp(parsed.thresholds.maxTiltDeg, 15, 60)
            : DEFAULT_AUDIO_CONFIG.thresholds.maxTiltDeg,
        crashAccelG:
          typeof parsed.thresholds?.crashAccelG === 'number'
            ? clamp(parsed.thresholds.crashAccelG, 1.8, 5.0)
            : DEFAULT_AUDIO_CONFIG.thresholds.crashAccelG
      }
    }
  } catch {
    return structuredClone(DEFAULT_AUDIO_CONFIG)
  }
}

export function useAudioAlerts(tello: TelloState | null) {
  const [config, setConfig] = useState<AudioCustomizationConfig>(() =>
    loadAudioConfig()
  )
  const [previewingCue, setPreviewingCue] = useState<AudioCueKey | null>(null)
  const [fileErrors, setFileErrors] = useState<Partial<Record<AudioCueKey, string>>>(
    {}
  )

  const configRef = useRef(config)
  configRef.current = config

  const blobUrlCacheRef = useRef<Map<string, string>>(new Map())
  const loopPlayersRef = useRef<Partial<Record<AudioCueKey, HTMLAudioElement>>>(
    {}
  )
  const loopSourcesRef = useRef<Partial<Record<AudioCueKey, string>>>({})
  const previewAudioRef = useRef<HTMLAudioElement | null>(null)
  const lastCrashMsRef = useRef(0)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
    } catch {
      // Ignore storage issues.
    }
  }, [config])

  // Revoke any created Blob URLs and stop audio on unmount.
  useEffect(() => {
    return () => {
      previewAudioRef.current?.pause()
      for (const audio of Object.values(loopPlayersRef.current)) {
        audio?.pause()
      }
      for (const url of blobUrlCacheRef.current.values()) {
        URL.revokeObjectURL(url)
      }
      blobUrlCacheRef.current.clear()
    }
  }, [])

  const resolveAudioSrc = useCallback(
    async (key: AudioCueKey, filePath: string | null): Promise<string | null> => {
      if (!filePath || !filePath.trim()) {
        setFileErrors((prev) => {
          if (!prev[key]) return prev
          const next = { ...prev }
          delete next[key]
          return next
        })
        return DEFAULT_SOUND_URLS[key]
      }

      const trimmed = filePath.trim()
      const cached = blobUrlCacheRef.current.get(trimmed)
      if (cached) {
        setFileErrors((prev) => {
          if (!prev[key]) return prev
          const next = { ...prev }
          delete next[key]
          return next
        })
        return cached
      }

      const res = await window.electrello.audio.readFile(trimmed)
      if (!res.ok || !res.data) {
        setFileErrors((prev) => ({
          ...prev,
          [key]: res.error ?? 'Could not read audio file.'
        }))
        return null
      }

      const blob = new Blob([new Uint8Array(res.data)], {
        type: res.mimeType ?? 'audio/wav'
      })
      const objectUrl = URL.createObjectURL(blob)
      blobUrlCacheRef.current.set(trimmed, objectUrl)
      setFileErrors((prev) => {
        if (!prev[key]) return prev
        const next = { ...prev }
        delete next[key]
        return next
      })
      return objectUrl
    },
    []
  )

  const playOneShot = useCallback(
    async (key: AudioCueKey): Promise<void> => {
      const current = configRef.current
      const cue = current.cues[key]
      if (!cue.enabled || current.masterVolume <= 0) return

      const src = await resolveAudioSrc(key, cue.filePath)
      if (!src) return

      const audio = new Audio(src)
      audio.volume = current.masterVolume
      void audio.play().catch(() => {
        // Ignore autoplay restrictions before first user interaction.
      })
    },
    [resolveAudioSrc]
  )

  const stopPreview = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause()
      previewAudioRef.current.currentTime = 0
      previewAudioRef.current = null
    }
    setPreviewingCue(null)
  }, [])

  const testCue = useCallback(
    async (key: AudioCueKey): Promise<void> => {
      if (previewingCue === key) {
        stopPreview()
        return
      }
      stopPreview()

      const current = configRef.current
      const src = await resolveAudioSrc(key, current.cues[key].filePath)
      if (!src) return

      const audio = new Audio(src)
      audio.volume = Math.max(0.05, current.masterVolume)
      audio.loop = false
      previewAudioRef.current = audio
      setPreviewingCue(key)

      audio.onended = () => {
        if (previewAudioRef.current === audio) {
          previewAudioRef.current = null
          setPreviewingCue(null)
        }
      }
      audio.onerror = () => {
        if (previewAudioRef.current === audio) {
          previewAudioRef.current = null
          setPreviewingCue(null)
        }
        setFileErrors((prev) => ({
          ...prev,
          [key]: 'Browser could not decode this audio format.'
        }))
      }

      void audio.play().catch(() => {
        setPreviewingCue(null)
      })
    },
    [previewingCue, stopPreview, resolveAudioSrc]
  )

  const updateCue = useCallback(
    (key: AudioCueKey, patch: Partial<AudioCueConfig>) => {
      setConfig((prev) => ({
        ...prev,
        cues: {
          ...prev.cues,
          [key]: {
            ...prev.cues[key],
            ...patch
          }
        }
      }))
      if (patch.filePath !== undefined) {
        setFileErrors((prev) => {
          if (!prev[key]) return prev
          const next = { ...prev }
          delete next[key]
          return next
        })
      }
    },
    []
  )

  const updateThresholds = useCallback((patch: Partial<AudioThresholds>) => {
    setConfig((prev) => ({
      ...prev,
      thresholds: {
        ...prev.thresholds,
        ...patch
      }
    }))
  }, [])

  const setMasterVolume = useCallback((volume: number) => {
    const clamped = clamp(volume, 0, 1)
    setConfig((prev) => ({ ...prev, masterVolume: clamped }))
    for (const audio of Object.values(loopPlayersRef.current)) {
      if (audio) audio.volume = clamped
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.volume = clamped
    }
  }, [])

  const pickAudioFile = useCallback(
    async (key: AudioCueKey) => {
      const picked = await window.electrello.audio.pickFile()
      if (picked) {
        updateCue(key, { filePath: picked })
      }
    },
    [updateCue]
  )

  const resetAudioConfig = useCallback(() => {
    stopPreview()
    setFileErrors({})
    setConfig(structuredClone(DEFAULT_AUDIO_CONFIG))
  }, [stopPreview])

  // Compute live alert states from telemetry.
  const isConnected = tello?.status === 'connected'
  const battery = tello?.telemetry.battery ?? null
  const tempC = tello?.telemetry.tempC ?? null
  const pitch = tello?.telemetry.pitch ?? 0
  const roll = tello?.telemetry.roll ?? 0
  const accelG = tello?.telemetry.accelG ?? null

  const activeLoops: Record<'lowBattery' | 'highTemp' | 'excessiveTilt', boolean> =
    {
      lowBattery:
        Boolean(isConnected) &&
        battery !== null &&
        battery <= config.thresholds.lowBatteryPct,
      highTemp:
        Boolean(isConnected) &&
        tempC !== null &&
        tempC >= config.thresholds.highTempC,
      excessiveTilt:
        Boolean(isConnected) &&
        (Math.abs(pitch) >= config.thresholds.maxTiltDeg ||
          Math.abs(roll) >= config.thresholds.maxTiltDeg)
    }

  // Start / stop looping alerts cleanly as conditions change.
  useEffect(() => {
    let cancelled = false
    const loopKeys: Array<'lowBattery' | 'highTemp' | 'excessiveTilt'> = [
      'lowBattery',
      'highTemp',
      'excessiveTilt'
    ]

    for (const key of loopKeys) {
      const cue = config.cues[key]
      const shouldPlay =
        activeLoops[key] && cue.enabled && config.masterVolume > 0
      const existing = loopPlayersRef.current[key]

      if (!shouldPlay) {
        if (existing) {
          existing.pause()
          existing.currentTime = 0
        }
        continue
      }

      const desiredSourceKey = cue.filePath ?? DEFAULT_SOUND_URLS[key]
      if (existing && loopSourcesRef.current[key] === desiredSourceKey) {
        existing.volume = config.masterVolume
        if (existing.paused) {
          void existing.play().catch(() => {})
        }
        continue
      }

      if (existing) {
        existing.pause()
        existing.currentTime = 0
      }

      void resolveAudioSrc(key, cue.filePath).then((src) => {
        if (cancelled || !src) return
        const audio = new Audio(src)
        audio.loop = true
        audio.volume = configRef.current.masterVolume
        loopPlayersRef.current[key] = audio
        loopSourcesRef.current[key] = desiredSourceKey
        void audio.play().catch(() => {})
      })
    }

    return () => {
      cancelled = true
    }
  }, [
    activeLoops.lowBattery,
    activeLoops.highTemp,
    activeLoops.excessiveTilt,
    config.cues,
    config.masterVolume,
    resolveAudioSrc
  ])

  // Crash / Impact detection (accelerometer G-spike or extreme tumble angle).
  const crashTriggeredNow =
    Boolean(isConnected) &&
    ((accelG !== null && accelG >= config.thresholds.crashAccelG) ||
      Math.abs(pitch) >= 60 ||
      Math.abs(roll) >= 60)

  useEffect(() => {
    if (!crashTriggeredNow) return
    const now = Date.now()
    if (now - lastCrashMsRef.current < CRASH_COOLDOWN_MS) return
    lastCrashMsRef.current = now
    void playOneShot('crashDetected')
  }, [crashTriggeredNow, playOneShot])

  const playRecordToggle = useCallback(() => {
    void playOneShot('recordToggle')
  }, [playOneShot])

  const playPhotoCapture = useCallback(() => {
    void playOneShot('photoCapture')
  }, [playOneShot])

  return {
    config,
    activeLoops,
    crashActive: crashTriggeredNow,
    previewingCue,
    fileErrors,
    updateCue,
    updateThresholds,
    setMasterVolume,
    pickAudioFile,
    testCue,
    stopPreview,
    resetAudioConfig,
    playRecordToggle,
    playPhotoCapture
  }
}

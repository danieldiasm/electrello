import type { AppInfo } from '@shared/types'
import { AircraftSwitch } from './CockpitInstruments'

interface AboutViewProps {
  appInfo: AppInfo | null
  nightMode: boolean
  onToggleNightMode: () => void
}

const LIBRARY_CREDITS: Array<{
  name: string
  license: string
  role: string
  url: string
}> = [
  {
    name: 'Electron',
    license: 'MIT',
    role: 'Cross-platform desktop application runtime, sandboxed BrowserWindow, and secure IPC bridge.',
    url: 'https://www.electronjs.org/'
  },
  {
    name: 'React & React DOM',
    license: 'MIT',
    role: 'Declarative component UI powering the MPD dashboard, Soviet cockpit instruments, and setup bays.',
    url: 'https://react.dev/'
  },
  {
    name: 'electron-vite & Vite',
    license: 'MIT',
    role: 'Multi-target build tooling and hot module reload for main, preload, and renderer bundles.',
    url: 'https://electron-vite.org/'
  },
  {
    name: 'TypeScript',
    license: 'Apache-2.0',
    role: 'Static type safety across shared IPC contracts, UDP services, and React UI.',
    url: 'https://www.typescriptlang.org/'
  },
  {
    name: 'FFmpeg & ffmpeg-static',
    license: 'GPL-3.0-or-later / LGPL',
    role: 'Low-latency Annex-B H.264 video decoding, wall-clock MP4 recording, and quartz-orange drawtext OSD burn-in.',
    url: 'https://ffmpeg.org/'
  },
  {
    name: 'electron-builder',
    license: 'MIT',
    role: 'Cross-platform packaging for Windows (NSIS/Portable), Linux (AppImage/deb), and macOS (dmg/zip).',
    url: 'https://www.electron.build/'
  },
  {
    name: 'Ryze Tello SDK',
    license: 'DJI / Ryze Tech',
    role: 'UDP command (8889), live IMU/accelerometer telemetry (8890), and H.264 video stream (11111) protocol.',
    url: 'https://www.ryzerobotics.com/tello'
  },
  {
    name: 'Cockpit Audio Warning Pack',
    license: 'GPL-3.0 (In-Project)',
    role: 'Synthesized royalty-free aviation WAV alerts bundled locally in src/renderer/public/sounds/.',
    url: 'https://github.com/danieldiasm/electrello'
  }
]

export function AboutView({
  appInfo,
  nightMode,
  onToggleNightMode
}: AboutViewProps) {
  return (
    <div className="cockpit-panel avionics-setup">
      {/* Airframe / Application Data Plaque */}
      <section className="cockpit-card">
        <div className="cockpit-card__header">
          <div>
            <h2>Airframe &amp; Software Data Plate</h2>
            <span className="cockpit-sub mono">
              ELECTRELLO · RYZE TELLO HOTAS GROUND CONTROL STATION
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
          </div>
        </div>

        <div className="about-plaque">
          <div className="about-plaque__grid mono">
            <div className="about-spec">
              <span className="about-spec__label">APPLICATION</span>
              <strong className="about-spec__value">
                Electrello v{appInfo?.version ?? '1.0.0'}
              </strong>
            </div>

            <div className="about-spec">
              <span className="about-spec__label">AUTHOR</span>
              <strong className="about-spec__value">
                <a
                  href="https://github.com/danieldiasm/electrello"
                  target="_blank"
                  rel="noreferrer"
                  className="about-link"
                >
                  danieldiasm
                </a>
              </strong>
            </div>

            <div className="about-spec">
              <span className="about-spec__label">DATE</span>
              <strong className="about-spec__value">December 2026</strong>
            </div>

            <div className="about-spec">
              <span className="about-spec__label">LICENSE</span>
              <strong className="about-spec__value">
                GNU GPL v3.0 (GPL-3.0)
              </strong>
            </div>

            <div className="about-spec about-spec--wide">
              <span className="about-spec__label">RUNTIME ENVIRONMENT</span>
              <strong className="about-spec__value">
                {appInfo
                  ? `Electron ${appInfo.electron} · Chromium ${appInfo.chrome} · Node.js ${appInfo.node}`
                  : 'Electron / Chromium / Node.js'}
              </strong>
            </div>

            <div className="about-spec about-spec--wide">
              <span className="about-spec__label">REPOSITORY</span>
              <strong className="about-spec__value">
                <a
                  href="https://github.com/danieldiasm/electrello"
                  target="_blank"
                  rel="noreferrer"
                  className="about-link"
                >
                  https://github.com/danieldiasm/electrello
                </a>
              </strong>
            </div>
          </div>

          <div className="about-license-box">
            <div className="about-license-box__head mono">
              <span className="av-ch-tag">GPL-3.0</span>
              <strong>GNU GENERAL PUBLIC LICENSE VERSION 3</strong>
            </div>
            <p>
              Electrello is free software: you may use, study, share, and modify
              it under the terms of the GNU General Public License v3.0 as
              published by the Free Software Foundation. Any redistributed
              modifications must retain the same GPL-3.0 license and source
              availability. This program is distributed in the hope that it will
              be useful, without any warranty—fly safely and observe local drone
              regulations.
            </p>
          </div>
        </div>
      </section>

      {/* Open-Source Libraries & Fair Credits */}
      <section className="cockpit-card">
        <div className="cockpit-card__header">
          <div>
            <h2>Open-Source Credits &amp; Acknowledgments</h2>
            <span className="cockpit-sub mono">
              BUILT WITH GRATITUDE ON THESE OPEN-SOURCE LIBRARIES &amp; TOOLS
            </span>
          </div>
        </div>

        <div className="about-credits-grid">
          {LIBRARY_CREDITS.map((lib) => (
            <div key={lib.name} className="about-credit-card">
              <div className="about-credit-card__head">
                <strong>{lib.name}</strong>
                <span className="av-ch-tag mono">{lib.license}</span>
              </div>
              <p className="about-credit-card__role">{lib.role}</p>
              <a
                href={lib.url}
                target="_blank"
                rel="noreferrer"
                className="about-link about-credit-card__link mono"
              >
                {lib.url.replace(/^https?:\/\//, '')} ↗
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

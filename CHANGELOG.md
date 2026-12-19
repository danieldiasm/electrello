# Changelog

All notable changes to **Electrello** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Cross-platform packaging configuration via `electron-builder` (`electron-builder.yml`) with `asarUnpack` support for `ffmpeg-static` (Windows NSIS/portable, Linux AppImage/deb, macOS dmg/zip).
- Automated GitHub Actions release pipeline (`.github/workflows/release.yml`) triggered on `v*` tags (and manual `workflow_dispatch` dry runs), generating `SHA256SUMS.txt` and extracting release notes directly from `CHANGELOG.md`.
- Project `CHANGELOG.md` documenting release history.

## [0.1.0] - 2026-12-18

### Added
- **Electron + React + TypeScript foundation** built with `electron-vite`, sandboxed renderer (`contextIsolation: true`, `sandbox: true`), strict CSP, and typed `window.electrello` IPC bridge.
- **Flight Dashboard (Jane's AH-64D Longbow 2 MPD):**
  - Apache-style Multi-Purpose Display bezel with rotary knobs (`NIGHT / SYM BRT`, `CON / BRT`), 24 Option Select Buttons (OSBs), corner mode keys (`FCR`, `WPN`, `VID`, `COM`, `TSD`, `A/C`), and a pitch-black phosphor CRT screen with a wireframe Ryze Tello blueprint background.
  - **Live UDP Mode** (bound to a selectable IPv4 network adapter via `os.networkInterfaces()` with automatic `192.168.10.x` Tello subnet detection, 4-second handshake timeout, UDP `:8890` telemetry parser, and 10-second `battery?` keepalive) plus **Simulation Mode** (10 Hz virtual flight physics loop).
- **Soviet-Teal Cockpit & Optical Camera Feed:**
  - Full-width adjustable-height optical camera viewport with real-time `ffmpeg-static` Annex-B H.264 decoding from UDP `:11111` (1460-byte Tello frame reassembly, AUD picture flush, 2 MB UDP buffer, and automatic stall/dry watchdogs) plus a synthetic FPV canvas in Simulation Mode.
  - Output resolution selector (`960×720` Native, `640×480`, `480×360`), real-time `.mp4` video recording (`Videos/Electrello/`), and `.jpg` photo capture (`Pictures/Electrello/`) with HUD `REC` timer and shutter flash.
  - Seven uniform-size aviation instruments in `CockpitInstruments.tsx`: **Artificial Horizon**, **Heading Indicator (DG)**, **Altimeter (0–10 m + cm drum)**, **Throttle Gauge**, **Core Temp Dial (0–100 °C)**, **Digital LCD Fuel / Battery Gauge**, and landing-gear-style **Speed Rate Annunciator** (Normal Green / Slow Red).
  - Square Korry-style backlit aircraft pushbuttons (**TAKE OFF**, **LAND**, **NIGHT**, **STICK**) and a hazard-striped guarded **Engine Fire** emergency cutoff switch.
  - **Cockpit Night Mode** shifting the Soviet cockpit teal to dark teal with warm amber backlit dials and night LCDs (also mappable to a controller button).
- **Controller Setup (Jane's Avionics Calibration Bay):**
  - Web Gamepad API polling for flight sticks/HOTAS (tested with Turtle Beach VelocityOne), controller selector dropdown, MFD phosphor cyclic scope, live raw axis & 24+ switch LED matrix, baseline-delta **Detect** learn mode, Centered & Slider axis calibration, and press-to-toggle Normal/Slow speed rate.
  - Mappable controller buttons for Slow Yaw Left/Right, Normal/Slow Mode Toggle, Video Stream Toggle, Start/Stop Recording, Take Photo, Night Mode, Takeoff, Land, and Emergency Stop.
- **Customizations Tab (Cockpit Audio Warning System):**
  - Six bundled royalty-free aviation `.wav` alerts (`low-battery.wav`, `high-temp.wav`, `bank-angle.wav`, `crash-impact.wav`, `rec-toggle.wav`, `photo-shutter.wav`) with looping telemetry warnings, accelerometer G-force crash detection (`agx`/`agy`/`agz`), configurable thresholds, per-cue ON/OFF toggles, native file browser for custom local `.wav`/`.mp3`/`.ogg` files, and instant **TEST** preview.
- **Floating Top Tab Island** keeping navigation accessible while scrolling.

### Security
- Upgraded `electron` to `^45.8.1` and `electron-vite` to `^6.0.0` (with `postinstall` running `install-electron`), resolving upstream Electron and `extract-zip` advisories.

[Unreleased]: https://github.com/danieldiasm/electrello/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/danieldiasm/electrello/releases/tag/v0.1.0

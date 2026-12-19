# electrello

An Electron Application to Control Ryze Tello using a Joystick.

## Features

- **Flight Dashboard (Longbow 2 MPD):** Live UDP (`192.168.10.1:8889/8890/11111`) with selectable network adapter binding + 10 Hz Simulation Mode.
- **Soviet-Teal Cockpit & Night Mode:** Live H.264 camera feed decoding (`ffmpeg-static`), MP4 recording, JPEG photo capture, resolution selection, 7 aviation instruments (Artificial Horizon, Heading DG, Altimeter, Throttle, Core Temp, LCD Fuel/Battery, Speed Rate), Korry pushbuttons, and Engine Fire emergency switch.
- **Controller Setup:** Web Gamepad API HOTAS calibration (centered & slider axes, baseline-delta learn mode, raw axis/button diagnostics, and full button bindings).
- **Customizations:** Cockpit audio warning system with bundled royalty-free aviation `.wav` alerts, looped warnings, accelerometer crash detection, and custom local audio file support.

## Stack

- **Electron** + **electron-vite** (Vite + HMR)
- **TypeScript** + **React**
- **ffmpeg-static** (H.264 live video decoding & MP4 recording)
- **electron-builder** (cross-platform desktop installers)

## Scripts

```bash
npm install
npm run dev           # Start Electron with Vite HMR
npm run typecheck     # Type-check main, preload, and renderer
npm run build         # Type-check and build production bundle to out/
npm run preview       # Run the built Electron app
npm run package:dir   # Build an unpacked desktop app in dist/ for local testing
npm run package:win   # Build Windows NSIS installer + portable .exe in dist/
npm run package:linux # Build Linux AppImage + .deb in dist/
npm run package:mac   # Build macOS .dmg + .zip in dist/
```

## Releases

Releases are automated via [.github/workflows/release.yml](.github/workflows/release.yml):

1. Update the version in `package.json` and move items under `## [Unreleased]` to `## [x.y.z] - YYYY-MM-DD` in [CHANGELOG.md](CHANGELOG.md).
2. Commit and push to `master`.
3. Create and push a matching semver tag:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
4. GitHub Actions builds Windows, Linux, and macOS packages, computes `SHA256SUMS.txt`, extracts release notes from `CHANGELOG.md`, and publishes the GitHub Release.

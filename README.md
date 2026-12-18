# electrello

An Electron Application to Control Ryze Tello using a Joystick.

## Stack

- **Electron** + **electron-vite** (Vite + HMR)
- **TypeScript** + **React**
- Sandboxed renderer with typed `contextBridge` IPC (`window.electrello`)

## Project Structure

```text
src/
├── shared/               # Shared domain types & IPC channel contracts
│   ├── ipc.ts
│   └── types.ts
├── main/                 # Electron main process
│   ├── index.ts          # Window lifecycle & bootstrap
│   ├── ipc/
│   │   └── registerIpc.ts
│   └── services/
│       ├── telloService.ts     # Ryze Tello UDP/SDK service stub
│       └── joystickService.ts  # Joystick state & RC mapping stub
├── preload/              # Secure contextBridge preload script
│   ├── index.ts
│   └── index.d.ts
└── renderer/             # React UI
    ├── index.html
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── hooks/useElectrello.ts
        └── styles/main.css
```

## Scripts

```bash
npm install
npm run dev        # Start Electron with Vite HMR
npm run typecheck  # Type-check main, preload, and renderer
npm run build      # Type-check and build production bundle to out/
npm run preview    # Run the built Electron app
```

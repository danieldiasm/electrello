import type { ElectrelloApi } from '@shared/ipc'

declare global {
  interface Window {
    electrello: ElectrelloApi
  }
}

export {}

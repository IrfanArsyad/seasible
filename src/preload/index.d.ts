import type { SeasibleApi } from '@shared/ipc'

declare global {
  interface Window {
    api: SeasibleApi
  }
}

export {}

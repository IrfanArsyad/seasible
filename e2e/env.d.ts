import type { SeasibleApi } from '../src/shared/ipc'

declare global {
  interface Window {
    api: SeasibleApi
  }
}

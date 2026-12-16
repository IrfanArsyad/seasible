import { BrowserWindow } from 'electron'

/** Cara service mengirim event ke renderer tanpa bergantung langsung ke Electron. */
export interface EventBus {
  emit(channel: string, payload: unknown): void
}

export const windowEventBus: EventBus = {
  emit(channel, payload) {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) window.webContents.send(channel, payload)
    }
  }
}

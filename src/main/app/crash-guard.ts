import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import { toMessage } from '@shared/errors'
import { IpcChannels } from '@shared/ipc'
import { windowEventBus } from './event-bus'

/** Pesan yang sama dalam jeda ini cukup diberitahukan sekali, supaya tidak membanjiri layar. */
const REPEAT_WINDOW_MS = 5_000

/**
 * Jaring pengaman terakhir untuk error yang lolos dari penanganan biasa di main process.
 * Tanpa ini Electron menampilkan dialog "A JavaScript error occurred in the main process".
 * Error dicatat ke `logs/main.log` lalu diberitahukan ke jendela sebagai notifikasi.
 * Panggil sekali, sebelum `app.whenReady()`.
 */
/** Catat error dari jendela aplikasi (renderer) ke logs/main.log, untuk diagnosa. */
export function logRendererError(detail: string): void {
  try {
    const logFile = join(app.getPath('userData'), 'logs', 'main.log')
    mkdirSync(join(logFile, '..'), { recursive: true })
    appendFileSync(logFile, `[${new Date().toISOString()}] renderer: ${detail.slice(0, 4000)}\n`)
  } catch {
    // Log gagal ditulis tidak boleh memicu error baru.
  }
}

export function installCrashGuard(): void {
  const logFile = join(app.getPath('userData'), 'logs', 'main.log')
  const lastShown = new Map<string, number>()

  const report = (kind: string, error: unknown): void => {
    const detail = error instanceof Error ? (error.stack ?? error.message) : String(error)
    try {
      mkdirSync(join(logFile, '..'), { recursive: true })
      appendFileSync(logFile, `[${new Date().toISOString()}] ${kind}: ${detail}\n`)
    } catch {
      // Log gagal ditulis tidak boleh memicu error baru.
    }
    console.error(`[seasible] ${kind}:`, error)

    const message = toMessage(error)
    const now = Date.now()
    if (now - (lastShown.get(message) ?? 0) < REPEAT_WINDOW_MS) return
    lastShown.set(message, now)
    windowEventBus.emit(IpcChannels.app.error, message)
  }

  process.on('uncaughtException', (error) => report('uncaughtException', error))
  process.on('unhandledRejection', (reason) => report('unhandledRejection', reason))
}

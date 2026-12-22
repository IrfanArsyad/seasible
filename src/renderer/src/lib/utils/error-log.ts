import { toMessage } from '@shared/errors'
import { api } from '../api/client'

const recent = new Map<string, number>()

/**
 * Catat error tampilan ke logs/main.log lewat main process. Error yang sama dalam 10 detik
 * dicatat sekali supaya log tidak banjir.
 */
export function logError(where: string, error: unknown): void {
  const detail =
    error instanceof Error ? (error.stack ?? `${error.name}: ${error.message}`) : toMessage(error)
  const key = `${where}:${detail.slice(0, 200)}`
  const now = Date.now()
  if (now - (recent.get(key) ?? 0) < 10_000) return
  recent.set(key, now)
  void api.app.logError(`${where}: ${detail}`).catch(() => undefined)
}

/** Tangkap error yang lolos (event handler, promise) supaya tercatat walau tidak terlihat. */
export function installErrorLogging(): void {
  window.addEventListener('error', (event) => logError('window', event.error ?? event.message))
  window.addEventListener('unhandledrejection', (event) => logError('promise', event.reason))
}

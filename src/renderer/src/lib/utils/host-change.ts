import type { HostMetrics } from '@shared/types'

/** Perbaikan terakhir di satu server: kapan selesai, dan apakah server masih akan restart. */
export interface LastFix {
  at: number
  rebooting: boolean
}

/** Server yang belum terlihat restart setelah ini dianggap batal restart. */
const REBOOT_MS = 180_000

/**
 * Kapan keadaan server terakhir berubah karena perbaikan (ms), 0 bila belum pernah. Null selama
 * server masih akan restart: yang dibaca sekarang sebentar lagi tidak berlaku.
 */
export function changedAt(
  last: LastFix | undefined,
  metrics: Pick<HostMetrics, 'status' | 'collectedAt' | 'uptimeSeconds'> | undefined
): number | null {
  if (!last?.rebooting) return last?.at ?? 0
  if (metrics?.status !== 'online') return null
  const read = Date.parse(metrics.collectedAt)
  const booted = read - (metrics.uptimeSeconds ?? Infinity) * 1000
  if (booted > last.at) return booted
  return read > last.at + REBOOT_MS ? last.at + REBOOT_MS : null
}

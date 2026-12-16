import type { BadgeTone } from '../../ui'

/** Label dan warna status tunnel dari API Cloudflare. */
export const TUNNEL_STATUS: Record<string, { label: string; tone: BadgeTone; dot: string }> = {
  healthy: { label: 'Tersambung', tone: 'success', dot: 'bg-emerald-400' },
  degraded: { label: 'Sebagian', tone: 'warning', dot: 'bg-amber-400' },
  down: { label: 'Terputus', tone: 'danger', dot: 'bg-red-400' },
  inactive: { label: 'Belum dipasang', tone: 'neutral', dot: 'bg-zinc-500' }
}

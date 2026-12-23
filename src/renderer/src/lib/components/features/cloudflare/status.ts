import { tk } from '@shared/i18n'
import type { BadgeTone } from '../../ui'

/** Label dan warna status tunnel dari API Cloudflare. */
export const TUNNEL_STATUS: Record<string, { label: string; tone: BadgeTone; dot: string }> = {
  healthy: { label: tk('Tersambung'), tone: 'success', dot: 'bg-emerald-400' },
  degraded: { label: tk('Sebagian'), tone: 'warning', dot: 'bg-amber-400' },
  down: { label: tk('Terputus'), tone: 'danger', dot: 'bg-red-400' },
  inactive: { label: tk('Belum dipasang'), tone: 'neutral', dot: 'bg-zinc-500' }
}

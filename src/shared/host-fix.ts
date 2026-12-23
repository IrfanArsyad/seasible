import type { SecurityFixId } from './types'

/** Urutan perbaikan keamanan. Restart selalu terakhir, dan hanya bila yang lain berhasil. */
export const FIX_ORDER: SecurityFixId[] = ['updates', 'fail2ban', 'ssh-root', 'firewall', 'reboot']

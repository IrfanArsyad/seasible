import { Notification, type NotificationConstructorOptions } from 'electron'

/**
 * Notifikasi yang masih bisa diklik. Tanpa disimpan di sini, objeknya dibuang dari memori dan
 * klik dari Notification Center macOS (yang menyimpannya berjam-jam) tidak berbuat apa-apa.
 */
const shown = new Set<Notification>()
const KEEP = 50

/** macOS baru meminta izin saat ini dipanggil, dan membuang notifikasi sebelum izinnya dijawab. */
export function requestNotifications(): void {
  if (process.platform === 'darwin') Notification.isSupported()
}

export function showNotification(
  options: NotificationConstructorOptions,
  onClick?: () => void
): void {
  if (!Notification.isSupported()) return
  const notification = new Notification(options)
  notification.on('click', () => {
    shown.delete(notification)
    onClick?.()
  })
  shown.add(notification)
  for (const old of shown) {
    if (shown.size <= KEEP) break
    shown.delete(old)
  }
  notification.show()
}

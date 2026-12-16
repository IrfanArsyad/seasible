/** Pola perintah yang bisa merusak server atau memutus akses. Dicek sebelum dijalankan. */
const DANGEROUS: { pattern: RegExp; reason: string }[] = [
  {
    pattern:
      /\brm\s+(-[a-z]*\s+)*-[a-z]*[rR][a-z]*\s+(--no-preserve-root\s+)?(\/|\/\*|~|\$HOME)(\s|$)/,
    reason: 'menghapus seluruh isi folder root atau home'
  },
  { pattern: /\bmkfs(\.\w+)?\b/, reason: 'memformat disk' },
  { pattern: /\bdd\b[^\n]*\bof=\/dev\//, reason: 'menulis langsung ke disk' },
  { pattern: />\s*\/dev\/(sd|vd|nvme|xvd)/, reason: 'menimpa disk' },
  {
    // Hanya di posisi perintah: awal baris, setelah ; & |, sudo, atau systemctl.
    pattern: /(^|[;&|]\s*|\bsudo\s+|\bsystemctl\s+)(reboot|shutdown|poweroff|halt)(\s|$)/m,
    reason: 'mematikan atau me-restart server'
  },
  { pattern: /:\(\)\s*\{\s*:\|:&\s*\};:/, reason: 'fork bomb yang membuat server macet' },
  {
    pattern: /\bchmod\s+(-[a-zA-Z]*\s+)*-R[a-zA-Z]*\s+\S+\s+\/(\s|$)/,
    reason: 'mengubah izin seluruh sistem'
  },
  {
    pattern: /\bchown\s+(-[a-zA-Z]*\s+)*-R[a-zA-Z]*\s+\S+\s+\/(\s|$)/,
    reason: 'mengubah pemilik seluruh sistem'
  },
  {
    pattern: /\b(ufw\s+(enable|deny|reset)|iptables\s+-F)\b/,
    reason: 'mengubah firewall, bisa memutus akses SSH'
  },
  { pattern: /(^|[;&|]\s*|\bsudo\s+)(userdel|deluser)\s/m, reason: 'menghapus user' },
  {
    pattern: /\bsystemctl\s+(stop|disable|mask)\s+(ssh|sshd)\b/,
    reason: 'mematikan SSH, akses ke server bisa hilang'
  },
  {
    pattern: /\b(apt(-get)?|dnf|yum)\s+(-y\s+)?(remove|purge|autoremove)\b/,
    reason: 'menghapus paket'
  }
]

/** Alasan sebuah perintah perlu konfirmasi, atau null bila tidak terdeteksi berbahaya. */
export function dangerReason(command: string): string | null {
  return DANGEROUS.find((d) => d.pattern.test(command))?.reason ?? null
}

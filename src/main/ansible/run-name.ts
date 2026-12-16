/** Nama file playbook bertimestamp untuk run yang dibuat otomatis, misalnya `perintah-20261216-151156.yml`. */
export function timestampedPlaybookName(prefix: string, date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  const stamp =
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  return `${prefix}-${stamp}.yml`
}

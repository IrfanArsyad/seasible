/** Nama file yang sah di Windows: tanpa karakter terlarang, nama perangkat, atau titik di akhir. */
export function windowsName(name: string): string {
  const clean = name
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/[. ]+$/, (tail) => '_'.repeat(tail.length))
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(clean) ? `_${clean}` : clean || '_'
}

/**
 * Nama dari disk Mac bisa memakai huruf beraksen yang terurai (e + ´), sedangkan server Linux
 * menganggapnya nama lain dari é biasa. Satukan supaya file lama ditimpa, bukan digandakan.
 */
export const composedName = (name: string): string =>
  process.platform === 'darwin' ? name.normalize('NFC') : name

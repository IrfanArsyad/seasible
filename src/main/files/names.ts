/** Nama file yang sah di Windows: tanpa karakter terlarang, nama perangkat, atau titik di akhir. */
export function windowsName(name: string): string {
  const clean = name
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/[. ]+$/, (tail) => '_'.repeat(tail.length))
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(clean) ? `_${clean}` : clean || '_'
}

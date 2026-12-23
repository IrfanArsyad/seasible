/**
 * Catatan rilis dari GitHub (HTML atau teks) jadi teks biasa yang ringkas. Daftar unduhan
 * Windows dan Mac dibuang: di aplikasi, versi baru dipasang lewat tombol di dialognya.
 */
export function plainNotes(notes: unknown): string | undefined {
  const raw = Array.isArray(notes)
    ? notes.map((n: { note?: string | null }) => n.note ?? '').join('\n')
    : typeof notes === 'string'
      ? notes
      : ''
  const text = raw
    // Bagian Mac selalu paling akhir. Daftar unduhan Windows menyatu dengan daftar perubahan.
    .replace(/<p>\s*<strong>Unduh untuk Mac[\s\S]*$/i, '')
    .replace(/<p>\s*<strong>Unduh untuk Windows[^<]*<\/strong>\s*<\/p>/i, '')
    .replace(/<li>\s*(<p>\s*)?<code>seasible-[\s\S]*?<\/li>/gi, '')
    .replace(/<li[^>]*>\s*(<p>\s*)?/gi, '• ')
    .replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{2,}(?=• )/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text ? text.slice(0, 4000) : undefined
}

import { describe, expect, it } from 'vitest'
import { plainNotes } from './update-notes'

describe('plainNotes', () => {
  it('hanya menyisakan daftar perubahan', () => {
    // Bentuk asli dari GitHub: unduhan Windows dan perubahan ada dalam satu daftar.
    const item = (text: string): string => `<li>\n<p>${text}</p>\n</li>`
    const html = [
      '<p><strong>Unduh untuk Windows:</strong></p>',
      '<ul>',
      item('<code>seasible-0.8.24-setup.exe</code>: installer, bisa update otomatis.'),
      item('<code>seasible-0.8.24-portable.exe</code>: langsung jalan tanpa instal.'),
      item('Editor &amp; terminal lebih cepat.'),
      item('Unduhan tahan putus.'),
      '</ul>',
      '<p><strong>Unduh untuk Mac (macOS 13 ke atas):</strong></p>',
      '<ul>',
      '<li><code>seasible-0.8.24-mac-arm64.dmg</code>: Mac dengan chip Apple.</li>',
      '</ul>',
      '<p>Pertama kali dibuka, pilih <strong>Open Anyway</strong>.</p>'
    ].join('\n')
    expect(plainNotes(html)).toBe('• Editor & terminal lebih cepat.\n• Unduhan tahan putus.')
  })

  it('teks biasa dan daftar catatan dipakai apa adanya', () => {
    expect(plainNotes([{ note: 'satu' }, { note: null }])).toBe('satu')
    expect(plainNotes('- satu\n- dua')).toBe('- satu\n- dua')
    expect(plainNotes(null)).toBeUndefined()
  })
})

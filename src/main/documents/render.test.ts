import { describe, expect, it } from 'vitest'
import { documentFileName, markdownToHtml } from './render'

describe('documentFileName', () => {
  it('membuat nama file aman dari judul', () => {
    expect(documentFileName('Laporan Server: Juni 2026!', undefined, 'pdf')).toBe(
      'laporan-server-juni-2026.pdf'
    )
    expect(documentFileName('x', 'Catatan Serah-Terima.md', 'md')).toBe('catatan-serah-terima.md')
    expect(documentFileName('', '../../etc/passwd', 'md')).toBe('etc-passwd.md')
    expect(documentFileName('???', undefined, 'md')).toBe('dokumen.md')
  })
})

describe('markdownToHtml', () => {
  it('menambah judul dan tanggal bila isi belum punya judul', () => {
    const html = markdownToHtml('Ringkasan', '- satu\n- dua', new Date('2026-06-01T10:00:00Z'))
    expect(html).toContain('<h1>Ringkasan</h1>')
    expect(html).toContain('<li>satu</li>')
    expect(html.indexOf('Dibuat dengan Seasible')).toBeGreaterThan(html.indexOf('<h1>'))
  })

  it('memakai judul dari isi, dan menolak skrip lewat CSP', () => {
    const html = markdownToHtml('<b>x</b>', '# Laporan\n\n| a | b |\n|---|---|\n| 1 | 2 |')
    expect(html.match(/<h1>/g)).toHaveLength(1)
    expect(html).toContain('<table>')
    expect(html).toContain("default-src 'none'")
    expect(html).toContain('<title>&#60;b&#62;x&#60;/b&#62;</title>')
  })
})

import { describe, expect, it } from 'vitest'
import { lineDiff } from './line-diff'

describe('lineDiff', () => {
  it('melaporkan isi yang sama', () => {
    expect(lineDiff('a\nb', 'a\nb')).toBe('(isi sama, tidak ada perubahan)')
  })

  it('menampilkan baris lama sebelum penggantinya', () => {
    const out = lineDiff('a\nport 80\nc', 'a\nport 8080\nc')
    expect(out.split('\n')[0]).toBe('+1 baris, -1 baris')
    expect(out.indexOf('- port 80')).toBeLessThan(out.indexOf('+ port 8080'))
  })

  it('mengabaikan perbedaan CRLF', () => {
    expect(lineDiff('a\r\nb', 'a\nb')).toContain('+0 baris, -0 baris')
  })

  it('hanya menampilkan konteks di sekitar perubahan', () => {
    const before = Array.from({ length: 50 }, (_, i) => `l${i}`).join('\n')
    const after = before.replace('l25', 'L25')
    const out = lineDiff(before, after)
    expect(out).toContain('@@ baris')
    expect(out).not.toContain('  l0\n')
    expect(out).toContain('  l23')
  })
})

import { describe, expect, it } from 'vitest'
import { clipOutput, collapseRepeats } from './output'

describe('collapseRepeats', () => {
  it('meringkas baris berulang lebih dari dua kali', () => {
    const text = ['a', 'b', 'b', 'b', 'b', 'c'].join('\n')
    expect(collapseRepeats(text)).toBe(
      ['a', 'b', '...(baris di atas berulang 3x lagi)', 'c'].join('\n')
    )
  })

  it('membiarkan baris kembar dua', () => {
    expect(collapseRepeats('x\nx\ny')).toBe('x\nx\ny')
  })
})

describe('clipOutput', () => {
  it('membuang kode warna ANSI dan carriage return', () => {
    expect(clipOutput('\u001b[31mmerah\u001b[0m\r\nok')).toBe('merah\nok')
  })

  it('menyensor rahasia', () => {
    expect(clipOutput('DB_PASSWORD=rahasia123')).toBe('DB_PASSWORD=***')
  })

  it('mempertahankan awal dan akhir saat dipotong', () => {
    const lines = Array.from({ length: 2000 }, (_, i) => `baris ${i}`).join('\n')
    const out = clipOutput(lines, 1000)
    expect(out.startsWith('baris 0\n')).toBe(true)
    expect(out.endsWith('baris 1999')).toBe(true)
    expect(out).toContain('karakter di tengah dipotong')
    expect(out.length).toBeLessThan(1200)
  })

  it('tidak memotong output pendek', () => {
    expect(clipOutput('pendek')).toBe('pendek')
  })
})

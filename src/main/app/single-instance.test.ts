import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: {}, BrowserWindow: { getAllWindows: () => [] } }))

const { isNewerVersion } = await import('./single-instance')

describe('isNewerVersion', () => {
  it('membandingkan angka per bagian, bukan teks', () => {
    expect(isNewerVersion('0.8.2', '0.7.1')).toBe(true)
    expect(isNewerVersion('0.10.0', '0.9.9')).toBe(true)
    expect(isNewerVersion('1.0.0', '0.99.99')).toBe(true)
    expect(isNewerVersion('v0.8.2', '0.8.1')).toBe(true)
  })

  it('versi sama atau lebih lama tidak dianggap baru', () => {
    expect(isNewerVersion('0.8.1', '0.8.1')).toBe(false)
    expect(isNewerVersion('0.7.1', '0.8.2')).toBe(false)
    expect(isNewerVersion('', '0.8.2')).toBe(false)
  })
})

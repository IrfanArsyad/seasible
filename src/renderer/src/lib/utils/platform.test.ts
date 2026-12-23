import { describe, expect, it } from 'vitest'
import { macKeys } from './platform'

describe('label pintasan di macOS', () => {
  it('memakai simbol dengan urutan macOS', () => {
    expect(macKeys('Ctrl+Shift+K')).toBe('⇧⌘K')
    expect(macKeys('Ctrl+Alt+↑ / ↓')).toBe('⌥⌘↑ / ↓')
    expect(macKeys('Shift+Alt+F')).toBe('⌥⇧F')
    expect(macKeys('Ctrl+K, Ctrl+D')).toBe('⌘K, ⌘D')
    expect(macKeys('Ctrl+= / Ctrl+-')).toBe('⌘= / ⌘-')
  })

  it('mengenali Ctrl yang berdiri sendiri atau dipisah spasi', () => {
    expect(macKeys('Ctrl')).toBe('⌘')
    expect(macKeys('Ctrl K')).toBe('⌘K')
  })

  it('membiarkan tombol lain dan simbol yang sudah jadi', () => {
    expect(macKeys('Esc')).toBe('Esc')
    expect(macKeys('F9')).toBe('F9')
    expect(macKeys('⌃⌘G')).toBe('⌃⌘G')
  })
})

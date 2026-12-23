import { pbkdf } from 'bcrypt-pbkdf'
import { describe, expect, it } from 'vitest'
import { bcryptPbkdf } from './bcrypt-kdf'

const pass = Buffer.from('rahasia-123 dengan spasi é')
const salt = Buffer.from('00112233445566778899aabbccddeeff', 'hex')

describe('bcryptPbkdf', () => {
  // 48: AES-256 dengan IV, 28: GCM, 32: tepat satu blok, 100: lebih dari tiga blok.
  it.each([
    [48, 16],
    [28, 3],
    [32, 2],
    [100, 1]
  ])('sama dengan bcrypt-pbkdf untuk %i byte, %i putaran', async (length, rounds) => {
    const expected = Buffer.alloc(length)
    pbkdf(pass, pass.length, salt, salt.length, expected, length, rounds)
    expect(await bcryptPbkdf(pass, salt, length, rounds)).toEqual(expected)
  })

  it('memberi giliran ke pekerjaan lain, juga saat beberapa key dibuka bersamaan', async () => {
    let turns = 0
    let busy = true
    const count = (): void => {
      turns++
      if (busy) setImmediate(count)
    }
    setImmediate(count)
    await Promise.all([1, 2, 3].map(() => bcryptPbkdf(pass, salt, 48, 4)))
    busy = false
    // 3 key × 2 blok × 4 putaran, masing-masing diselingi giliran lain.
    expect(turns).toBeGreaterThanOrEqual(24)
  })

  it('menolak parameter yang tidak sah', async () => {
    expect(await bcryptPbkdf(pass, salt, 48, 0)).toBeNull()
    expect(await bcryptPbkdf(pass, Buffer.alloc(0), 48, 1)).toBeNull()
    expect(await bcryptPbkdf(Buffer.alloc(0), salt, 48, 1)).toBeNull()
    expect(await bcryptPbkdf(pass, salt, 2000, 1)).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { changedAt } from './host-change'

const at = Date.parse('2026-01-01T10:00:00Z')
const online = (afterSeconds: number, uptimeSeconds?: number) =>
  ({
    status: 'online',
    collectedAt: new Date(at + afterSeconds * 1000).toISOString(),
    uptimeSeconds
  }) as const

describe('changedAt', () => {
  it('tanpa restart: berubah saat perbaikan selesai', () => {
    expect(changedAt(undefined, online(1, 500))).toBe(0)
    expect(changedAt({ at, rebooting: false }, undefined)).toBe(at)
  })

  it('restart: menunggu server benar-benar menyala lagi', () => {
    const last = { at, rebooting: true }
    expect(changedAt(last, undefined)).toBeNull()
    // Masih sistem yang lama, lalu mati.
    expect(changedAt(last, online(2, 90_000))).toBeNull()
    expect(changedAt(last, { ...online(20), status: 'offline' })).toBeNull()
    expect(changedAt(last, online(60, 30))).toBe(at + 30_000)
  })

  it('restart yang tidak pernah terjadi tidak ditunggu selamanya', () => {
    expect(changedAt({ at, rebooting: true }, online(200, 90_000))).toBe(at + 180_000)
    expect(changedAt({ at, rebooting: true }, online(200))).toBe(at + 180_000)
  })
})

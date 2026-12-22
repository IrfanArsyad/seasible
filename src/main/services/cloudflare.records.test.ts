import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '' }, safeStorage: {} }))

const { toRecord } = await import('./cloudflare.service')

describe('toRecord', () => {
  it('record terstruktur tanpa content tetap punya isi berupa teks', () => {
    const srv = toRecord({
      id: 'a',
      type: 'SRV',
      name: '_sip._tcp.example.com',
      data: { priority: 10, weight: 5, port: 5060, target: 'sip.example.com' }
    })
    expect(srv.content).toBe('10 5 5060 sip.example.com')
  })

  it('field yang hilang menjadi string kosong, tidak undefined', () => {
    const r = toRecord({ id: 'b' })
    expect(r).toMatchObject({ id: 'b', type: '', name: '', content: '' })
    expect(() => r.content.endsWith('.cfargotunnel.com')).not.toThrow()
  })
})

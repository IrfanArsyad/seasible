import { describe, expect, it } from 'vitest'
import { limitFor, resolveLimit } from './host-pattern'
import type { Group, Host } from './types'

const host = (name: string, ...groupIds: string[]): Host => ({ name, groupIds }) as unknown as Host
const scope = {
  hosts: [host('web1', 'g1'), host('web2', 'g1'), host('db1')],
  groups: [{ id: 'g1', name: 'web' } as Group]
}
const names = (pattern: string): string[] => resolveLimit(pattern, scope).map((h) => h.name)

describe('resolveLimit', () => {
  it('mengenali host, group, gabungan, dan semua server', () => {
    expect(names('db1')).toEqual(['db1'])
    expect(names('web')).toEqual(['web1', 'web2'])
    expect(names('web1,db1')).toEqual(['web1', 'db1'])
    expect(names('all')).toEqual(['web1', 'web2', 'db1'])
    expect(names('web:!web1')).toEqual(['web2'])
    expect(names('tidak-ada')).toEqual([])
  })
})

describe('limitFor', () => {
  it('memakai pola apa adanya bila hanya ada satu dan namanya masih ada', () => {
    expect(limitFor(['web1'], scope)).toBe('web1')
    expect(limitFor(['web'], scope)).toBe('web')
    expect(limitFor(['web:!web1', 'web:!web1'], scope)).toBe('web:!web1')
  })

  it('menggabungkan beberapa pola menjadi daftar server tanpa yang ganda', () => {
    expect(limitFor(['db1', 'web', 'web1'], scope)).toBe('web1,web2,db1')
  })

  it('kosong (semua server) hanya bila salah satunya memang semua', () => {
    expect(limitFor(['all'], scope)).toBe('')
    expect(limitFor(['web1', 'all'], scope)).toBe('')
    expect(limitFor(['web1', '!db1'], scope)).toBe('web1,web2')
  })

  it('pengecualian satu play tidak mengurangi server play lain', () => {
    expect(limitFor(['web:!web1', 'web1'], scope)).toBe('web1,web2')
  })

  it('melewati server yang sudah tidak aktif, dan null bila tidak ada yang tersisa', () => {
    expect(limitFor(['web1,mati'], scope)).toBe('web1')
    expect(limitFor(['mati', 'db1'], scope)).toBe('db1')
    expect(limitFor(['mati'], scope)).toBeNull()
  })
})

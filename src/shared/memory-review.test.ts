import { describe, expect, it } from 'vitest'
import { reviewMemory, similarity, tidyPrompt } from './memory-review'
import type { AiMemoryNote } from './types'

const NOW = Date.parse('2026-12-19T00:00:00.000Z')
const DAY = 24 * 60 * 60 * 1000

const note = (id: string, host: string | null, text: string, ageDays = 1): AiMemoryNote => {
  const at = new Date(NOW - ageDays * DAY).toISOString()
  return { id, host, text, source: 'ai', createdAt: at, updatedAt: at }
}

describe('similarity', () => {
  it('tinggi untuk kalimat yang hampir sama, rendah untuk yang berbeda', () => {
    expect(
      similarity(
        'Aplikasi toko di /var/www/toko jalan di port 3001 lewat PM2.',
        'Aplikasi toko di /var/www/toko jalan lewat PM2 port 3001'
      )
    ).toBeGreaterThan(0.8)
    expect(similarity('nginx reload lewat docker exec', 'Postgres di port 5433')).toBeLessThan(0.2)
  })
})

describe('reviewMemory', () => {
  it('menandai server yang sudah hilang, catatan lama, dan catatan kembar', () => {
    const notes = [
      note('a', 'web', 'Aplikasi toko di /var/www/toko port 3001 lewat PM2.'),
      note('b', 'lama', 'Server lama memakai port 2222.'),
      note('c', null, 'Selalu backup database sebelum migrasi.', 120),
      note('d', 'web', 'Aplikasi toko di /var/www/toko, port 3001, lewat PM2'),
      note('e', 'db', 'Aplikasi toko di /var/www/toko port 3001 lewat PM2.')
    ]
    expect(reviewMemory(notes, ['web', 'db'], NOW)).toEqual([
      { id: 'b', issues: ['orphan'], similarTo: undefined },
      { id: 'c', issues: ['stale'], similarTo: undefined },
      { id: 'd', issues: ['similar'], similarTo: 'a' }
    ])
  })

  it('catatan sehat tidak ditandai', () => {
    expect(reviewMemory([note('a', 'web', 'Port 8080')], ['web'], NOW)).toEqual([])
  })
})

describe('tidyPrompt', () => {
  it('menyebut server yang perlu dibaca dan melarang mengecek server', () => {
    const text = tidyPrompt(['web', 'db'])
    expect(text).toContain('recall untuk tiap server yang punya catatan: web, db')
    expect(text).toContain('Jangan menghubungi atau mengecek server')
  })
})

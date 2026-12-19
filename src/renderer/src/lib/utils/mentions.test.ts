import { describe, expect, it } from 'vitest'
import {
  activeMention,
  filterMentions,
  findMentions,
  mentionContext,
  mentionToken,
  splitMentions,
  type MentionOption
} from './mentions'

const option = (kind: MentionOption['kind'], name: string, detail = ''): MentionOption => ({
  kind,
  token: mentionToken(name),
  name,
  detail,
  context: `${kind} ${name}`
})

describe('mentions', () => {
  it('membungkus nama berspasi dengan kurung siku', () => {
    expect(mentionToken('web-1')).toBe('web-1')
    expect(mentionToken('Deploy app')).toBe('[Deploy app]')
  })

  it('mengenali @ tetapi bukan alamat email', () => {
    const found = findMentions('cek @web-1 dan @[Deploy app], kirim ke admin@contoh.com')
    expect(found.map((m) => m.token)).toEqual(['web-1', '[Deploy app]'])
  })

  it('membaca @ yang sedang diketik', () => {
    expect(activeMention('tolong @we', 10)).toEqual({ query: 'we', start: 7 })
    expect(activeMention('email a@b', 9)).toBeNull()
  })

  it('mengurutkan server lebih dulu dan mencari alamat hanya untuk server', () => {
    const options = [
      option('skill', 'web-server', 'nginx 10.0.0.5'),
      option('host', 'web', '10.0.0.5'),
      option('group', 'webapps')
    ]
    expect(filterMentions(options, 'web').map((o) => o.name)).toEqual([
      'web',
      'webapps',
      'web-server'
    ])
    expect(filterMentions(options, '10.0').map((o) => o.name)).toEqual(['web'])
  })

  it('menyorot hanya rujukan yang dikenal', () => {
    const parts = splitMentions('cek @web dan @asing', (t) => t === 'web')
    expect(parts.filter((p) => p.mention).map((p) => p.text)).toEqual(['@web'])
  })

  it('menyusun konteks untuk AI', () => {
    const ctx = mentionContext('status @web?', [option('host', 'web'), option('group', 'db')])
    expect(ctx).toContain('- @web: host web')
    expect(ctx).not.toContain('group db')
    expect(mentionContext('tanpa rujukan', [option('host', 'web')])).toBe('')
  })
})

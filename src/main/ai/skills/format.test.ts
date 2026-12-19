import { describe, expect, it } from 'vitest'
import type { AiSkillInput } from '@shared/types'
import { projectTraces } from './format'

const skill = (
  content: string,
  extra: Partial<{ name: string; title: string }> = {}
): AiSkillInput => ({
  name: extra.name ?? 'contoh',
  title: extra.title ?? 'Contoh',
  description: 'Kapan dipakai.',
  tags: ['web'],
  content
})

describe('projectTraces', () => {
  it('membiarkan contoh umum dan IP privat', () => {
    const text =
      'server_name example.com; proxy ke 127.0.0.1:3000, izinkan 10.0.0.0/24, 192.168.1.10, 172.18.0.1, 203.0.113.5'
    expect(projectTraces(skill(text), [])).toEqual([])
  })

  it('menangkap IP publik', () => {
    expect(projectTraces(skill('ssh ke 103.23.199.79 port 22'), [])).toEqual(['103.23.199.79'])
  })

  it('menangkap nama server dan domain pengguna sebagai kata utuh', () => {
    const found = projectTraces(skill('Deploy ke playrent.id lewat host tokoku'), [
      'playrent',
      'tokoku',
      'lain'
    ])
    expect(found).toEqual(['playrent', 'tokoku'])
  })

  it('tidak salah tangkap bagian dari kata lain', () => {
    expect(projectTraces(skill('pakai kantorku dan subkantor'), ['kantor'])).toEqual([])
  })

  it('memeriksa nama dan judul skill juga', () => {
    expect(projectTraces(skill('isi umum', { name: 'server-tokoku' }), ['tokoku'])).toEqual([
      'tokoku'
    ])
  })
})

describe('skill bawaan', () => {
  it('tidak berisi IP publik atau data lingkungan tertentu', async () => {
    const { BUILTIN_SKILLS } = await import('./library')
    expect(BUILTIN_SKILLS.length).toBeGreaterThan(10)
    for (const s of BUILTIN_SKILLS) expect([s.name, projectTraces(s, [])]).toEqual([s.name, []])
  })
})

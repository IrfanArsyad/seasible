import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AiSkill, AiSkillInput } from '@shared/types'
import { SkillService } from './skill.service'

const builtin: AiSkill = {
  name: 'nginx',
  title: 'Nginx',
  description: 'Web server.',
  tags: ['web'],
  content: 'Contoh host web dan db.',
  source: 'builtin'
}

const input = (content: string): AiSkillInput => ({
  name: 'laravel-queue',
  title: 'Laravel queue',
  description: 'Saat job antrian macet.',
  tags: ['laravel'],
  content
})

describe('SkillService.save', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'skills-'))
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))

  it('menyimpan skill generik', async () => {
    const svc = new SkillService(dir, [builtin], async () => ['tokoku', '203.0.113.9'])
    await svc.save(input('Restart worker: systemctl restart app-queue di /opt/app.'))
    expect(await readdir(dir)).toEqual(['laravel-queue.md'])
  })

  it('menolak skill yang menyebut server atau IP pengguna', async () => {
    const svc = new SkillService(dir, [builtin], async () => ['tokoku', '45.12.8.1'])
    await expect(svc.save(input('Di tokoku, ssh 45.12.8.1 lalu restart.'))).rejects.toThrow(
      /45\.12\.8\.1, tokoku/
    )
    expect(await readdir(dir)).toEqual([])
  })

  it('nama host yang juga kosakata umum skill bawaan tidak dianggap jejak', async () => {
    const svc = new SkillService(dir, [builtin], async () => ['web', 'db'])
    await svc.save(input('Pisahkan host web dan db.'))
    expect(await readdir(dir)).toEqual(['laravel-queue.md'])
  })
})

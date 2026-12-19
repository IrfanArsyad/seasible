import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { emptyMemory, MemoryService, type MemoryData } from '../services/memory.service'
import { SkillService } from '../services/skill.service'
import { JsonStore } from '../storage/json-store'
import { runKnowledgeTool, type KnowledgeToolContext } from './knowledge-tools'

describe('runKnowledgeTool', () => {
  let dir: string
  let ctx: KnowledgeToolContext
  let reports: string[]

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'knowledge-'))
    reports = []
    ctx = {
      memory: new MemoryService(new JsonStore<MemoryData>(join(dir, 'memory.json'), emptyMemory)),
      skills: new SkillService(join(dir, 'skills'), [], async () => ['tokoku']),
      hostExists: async (name) => name === 'web',
      report: (summary, ok = true) => reports.push(`${ok ? 'ok' : 'gagal'}: ${summary}`)
    }
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))

  it('remember, recall, dan forget bekerja bersama', async () => {
    const saved = await runKnowledgeTool('remember', { host: 'web', note: 'Port 8080' }, ctx)
    const id = /id (\w+)/.exec(saved)?.[1]
    expect(id).toBeTruthy()
    expect(await runKnowledgeTool('recall', { host: 'web' }, ctx)).toContain(
      `[${id}] web: Port 8080`
    )
    expect(await runKnowledgeTool('forget', { id }, ctx)).toBe('Catatan dihapus.')
    expect(await runKnowledgeTool('recall', { host: 'web' }, ctx)).toBe(
      'Belum ada catatan untuk web.'
    )
    expect(reports).toContain('ok: Mengingat (web): Port 8080')
  })

  it('menolak host yang tidak ada di inventory', async () => {
    expect(await runKnowledgeTool('remember', { host: 'hilang', note: 'x' }, ctx)).toMatch(
      /tidak ada di inventory/
    )
  })

  it('forget untuk id yang tidak ada dilaporkan gagal', async () => {
    expect(await runKnowledgeTool('forget', { id: 'nope' }, ctx)).toBe(
      'Catatan nope tidak ditemukan.'
    )
    expect(reports).toEqual(['gagal: Menghapus catatan memori nope'])
  })

  it('save_skill menyamarkan rahasia dan menolak data server pengguna', async () => {
    const base = { name: 'queue', title: 'Queue', description: 'Saat antrian macet.', tags: [] }
    await expect(
      runKnowledgeTool('save_skill', { ...base, content: 'Restart worker di tokoku.' }, ctx)
    ).rejects.toThrow(/tokoku/)
    await runKnowledgeTool(
      'save_skill',
      { ...base, content: 'Set REDIS_PASSWORD=rahasia123 lalu restart worker.' },
      ctx
    )
    expect((await ctx.skills.get('queue'))?.content).not.toContain('rahasia123')
    expect(await runKnowledgeTool('find_skills', { query: 'antrian macet' }, ctx)).toContain(
      'queue'
    )
  })
})

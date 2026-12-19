import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { JsonStore } from '../storage/json-store'
import { emptyMemory, MemoryService, type MemoryData } from './memory.service'

let dir: string
let memory: MemoryService

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'seasible-memory-'))
  memory = new MemoryService(new JsonStore<MemoryData>(join(dir, 'memory.json'), emptyMemory))
})

afterEach(() => {
  vi.useRealTimers()
  rmSync(dir, { recursive: true, force: true })
})

describe('MemoryService', () => {
  it('merapikan spasi dan tidak menyimpan catatan kembar', async () => {
    const a = await memory.save({ host: 'web', text: '  Kasir di /srv/kasir,\n port 3001 ' }, 'ai')
    expect(a.text).toBe('Kasir di /srv/kasir, port 3001')
    const b = await memory.save({ host: 'web', text: 'kasir di /srv/kasir, port 3001' }, 'ai')
    expect(b.id).toBe(a.id)
    expect((await memory.list()).notes).toHaveLength(1)
  })

  it('menyensor rahasia dan menolak catatan kosong', async () => {
    const note = await memory.save({ host: null, text: 'DB_PASSWORD=rahasia123 untuk app' })
    expect(note.text).not.toContain('rahasia123')
    await expect(memory.save({ host: null, text: '   ' })).rejects.toThrow()
  })

  it('mengubah catatan tanpa mengganti id, lalu menghapusnya', async () => {
    const a = await memory.save({ host: 'web', text: 'port 3001' })
    const b = await memory.save({ id: a.id, host: 'web', text: 'port 3002' })
    expect(b.id).toBe(a.id)
    expect(b.text).toBe('port 3002')
    expect(await memory.remove(a.id)).toBe(true)
    expect(await memory.remove('tidak-ada')).toBe(false)
  })

  it('menulis blok prompt dengan catatan umum lebih dulu', async () => {
    expect(await memory.promptBlock()).toBe('')
    await memory.save({ host: 'web', text: 'nginx di port 80' })
    await memory.save({ host: null, text: 'Aplikasi A tidak boleh di server B' })
    const block = await memory.promptBlock()
    expect(block.indexOf('tidak boleh')).toBeLessThan(block.indexOf('web: nginx'))
  })

  it('memakai hasil server_facts selama 12 jam', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    await memory.saveFacts('web', 'os: Ubuntu 24.04\npackage manager: apt-get')
    expect((await memory.facts('web'))?.text).toContain('Ubuntu')
    expect((await memory.list()).facts[0].summary).toBe('Ubuntu 24.04')
    await memory.saveFacts(
      'ansible',
      'TASK [x]\n        "os: Debian GNU/Linux 13 (trixie) (id=debian like=)",\n        "kernel: 6"'
    )
    expect((await memory.list()).facts.find((f) => f.host === 'ansible')?.summary).toBe(
      'Debian GNU/Linux 13 (trixie)'
    )
    vi.setSystemTime(new Date('2026-01-01T13:00:00Z'))
    expect(await memory.facts('web')).toBeNull()
    await memory.forgetFacts('web')
    expect((await memory.list()).facts.map((f) => f.host)).toEqual(['ansible'])
  })

  it('memuat semua catatan selama masih kecil', async () => {
    await memory.save({ host: 'web', text: 'nginx di port 80' })
    expect(await memory.promptBlock()).toContain('web: nginx di port 80')
  })

  it('memindahkan catatan per server keluar dari prompt saat memori besar', async () => {
    await memory.save({ host: null, text: 'Aturan umum penting' })
    for (let i = 0; i < 40; i++)
      await memory.save({ host: i % 2 ? 'web' : 'db', text: `fakta ${i} ${'x'.repeat(200)}` })
    const block = await memory.promptBlock()
    expect(block).toContain('Aturan umum penting')
    expect(block).not.toContain('fakta 1 ')
    expect(block).toMatch(/Catatan per server tersedia untuk: db \(20\), web \(20\)/)
    const web = await memory.hostBlock('web')
    expect(web.startsWith('[Memori untuk web]')).toBe(true)
    expect(web).toContain('fakta 1 ')
    expect(web).not.toContain('fakta 0 ')
    expect(await memory.hostBlock('lain')).toBe('')
  })
})

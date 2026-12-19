import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { JsonStore } from '../storage/json-store'
import {
  actionTargets,
  ActionLogService,
  emptyActionLog,
  type ActionLogData
} from './action-log.service'

const dirs: string[] = []
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })))

describe('actionTargets', () => {
  it('mengambil server dari argumen tool', () => {
    expect(actionTargets({ host: 'web', path: '/etc/x' })).toEqual(['web'])
    expect(actionTargets({ source_host: 'a', target_host: 'b' })).toEqual(['a', 'b'])
    expect(actionTargets({ target: 'web,db', command: 'ls' })).toEqual(['web', 'db'])
    expect(actionTargets({ target: '' })).toEqual([])
  })
})

describe('ActionLogService', () => {
  it('mencatat, menyaring per server, dan mengurutkan terbaru dulu', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'seasible-actions-'))
    dirs.push(dir)
    const log = new ActionLogService(
      new JsonStore<ActionLogData>(join(dir, 'a.json'), emptyActionLog)
    )
    const base = { chatId: 'c', tool: 'run_command', summary: 's', status: 'done' as const }
    await log.record({ ...base, targets: ['web'], summary: 'pertama' })
    await log.record({ ...base, targets: ['db'], summary: 'kedua' })
    await log.record({ ...base, targets: ['web', 'db'], summary: 'ketiga' })
    expect((await log.list()).map((a) => a.summary)).toEqual(['ketiga', 'kedua', 'pertama'])
    expect((await log.list('web')).map((a) => a.summary)).toEqual(['ketiga', 'pertama'])
    await log.clear()
    expect(await log.list()).toEqual([])
  })
})

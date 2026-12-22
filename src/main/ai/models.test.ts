import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { claudeModelLabel } from '@shared/ai-models'
import { codexHome, codexModels, parseCodexModels } from './models'

describe('parseCodexModels', () => {
  it('ambil model yang tampil di Codex, urut prioritas', () => {
    const raw = JSON.stringify({
      models: [
        { slug: 'gpt-b', display_name: 'GPT B', priority: 2, visibility: 'list' },
        { slug: 'internal', priority: 0, visibility: 'hide' },
        { slug: 'gpt-a', display_name: 'GPT A', description: ' Paling pintar ', priority: 1 },
        { display_name: 'tanpa slug' }
      ]
    })
    expect(parseCodexModels(raw)).toEqual([
      { value: 'gpt-a', label: 'GPT A', description: 'Paling pintar' },
      { value: 'gpt-b', label: 'GPT B', description: undefined }
    ])
  })

  it('cache rusak atau kosong menghasilkan daftar kosong', () => {
    expect(parseCodexModels('bukan json')).toEqual([])
    expect(parseCodexModels('{}')).toEqual([])
  })

  it('baca dari folder CODEX_HOME', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'codex-'))
    try {
      await writeFile(join(dir, 'models_cache.json'), JSON.stringify({ models: [{ slug: 'x' }] }))
      expect(codexHome({ CODEX_HOME: dir })).toBe(dir)
      expect(await codexModels(dir)).toEqual([{ value: 'x', label: 'x', description: undefined }])
      expect(await codexModels(join(dir, 'tidak-ada'))).toEqual([])
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('claudeModelLabel', () => {
  it('nama model lengkap, alias lama, dan model ketikan', () => {
    expect(claudeModelLabel('claude-sonnet-5-5')).toBe('Claude Sonnet 5.5')
    expect(claudeModelLabel('opus')).toBe('Opus (versi terbaru)')
    expect(claudeModelLabel('claude-x')).toBe('claude-x')
  })
})

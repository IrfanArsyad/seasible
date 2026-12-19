import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { allowedPath, applyBundle, buildBundle, parseBundle, summarize } from './config-bundle'

const dirs: string[] = []
const temp = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'seasible-bundle-'))
  dirs.push(dir)
  return dir
}
afterEach(async () => {
  for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true })
})

async function seed(root: string): Promise<void> {
  await mkdir(join(root, 'data', 'skills'), { recursive: true })
  await mkdir(join(root, 'workspace', 'playbooks', 'web'), { recursive: true })
  await writeFile(
    join(root, 'data', 'inventory.json'),
    JSON.stringify({ hosts: [{ id: 'h1', name: 'web' }], groups: [] })
  )
  await writeFile(join(root, 'data', 'secrets.json'), '{"ssh.secret":"RAHASIA"}')
  await writeFile(join(root, 'data', 'runs.json'), '{"runs":[]}')
  await writeFile(join(root, 'data', 'skills', 'app.md'), '# App')
  await writeFile(join(root, 'workspace', 'playbooks', 'web', 'site.yml'), '- hosts: all')
}

describe('config bundle', () => {
  it('mengekspor konfigurasi tanpa rahasia dan riwayat', async () => {
    const root = await temp()
    await seed(root)
    const bundle = await buildBundle(root, '0.5.0')
    expect(Object.keys(bundle.files).sort()).toEqual([
      'data/inventory.json',
      'data/skills/app.md',
      'workspace/playbooks/web/site.yml'
    ])
    expect(JSON.stringify(bundle)).not.toContain('RAHASIA')
    expect(summarize(bundle)).toMatchObject({ hosts: 1, playbooks: 1, skills: 1 })
  })

  it('memulihkan paket ke folder lain dan mengganti playbook lama', async () => {
    const from = await temp()
    await seed(from)
    const bundle = parseBundle(JSON.stringify(await buildBundle(from, '0.5.0')))
    const to = await temp()
    await mkdir(join(to, 'workspace', 'playbooks'), { recursive: true })
    await writeFile(join(to, 'workspace', 'playbooks', 'lama.yml'), 'x')
    await applyBundle(to, bundle)
    expect(await readFile(join(to, 'workspace', 'playbooks', 'web', 'site.yml'), 'utf8')).toBe(
      '- hosts: all'
    )
    await expect(readFile(join(to, 'workspace', 'playbooks', 'lama.yml'))).rejects.toThrow()
    expect(
      JSON.parse(await readFile(join(to, 'data', 'inventory.json'), 'utf8')).hosts[0].name
    ).toBe('web')
  })

  it('menolak path di luar konfigurasi', () => {
    expect(allowedPath('data/inventory.json')).toBe(true)
    expect(allowedPath('workspace/playbooks/a/b.yml')).toBe(true)
    expect(allowedPath('data/secrets.json')).toBe(false)
    expect(allowedPath('workspace/playbooks/../../x')).toBe(false)
    expect(allowedPath('data\\skills\\a.md')).toBe(false)
    const evil = { format: 'seasible-config', version: 1, files: { '../evil.txt': 'x' } }
    expect(() => parseBundle(JSON.stringify(evil))).toThrow(/tidak dikenal/)
  })

  it('menolak file yang bukan ekspor Seasible', () => {
    expect(() => parseBundle('bukan json')).toThrow(/bukan JSON/)
    expect(() => parseBundle('{"a":1}')).toThrow(/bukan ekspor/)
    expect(() =>
      parseBundle(JSON.stringify({ format: 'seasible-config', version: 99, files: {} }))
    ).toThrow(/lebih baru/)
  })
})

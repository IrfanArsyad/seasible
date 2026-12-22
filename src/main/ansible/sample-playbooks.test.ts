import { mkdtemp, readdir, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { PLAYBOOK_FILENAME } from '@shared/validation'
import { playbookProblem } from '../ai/playbook-check'
import { PlaybookService } from '../services/playbook.service'
import { SAMPLE_PLAYBOOKS } from './sample-playbooks'

describe('contoh playbook', () => {
  it.each(SAMPLE_PLAYBOOKS.map((s) => [s.name, s.content]))('%s valid', (name, content) => {
    expect(PLAYBOOK_FILENAME.test(name)).toBe(true)
    expect(playbookProblem(content)).toBeNull()
    const plays = parse(content) as { name: string; tasks: unknown[] }[]
    expect(plays[0].name).toBeTruthy()
    expect(plays[0].tasks.length).toBeGreaterThan(0)
  })

  it('dipasang sekali, tanpa menimpa file pengguna atau memunculkan lagi yang dihapus', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'seasible-pb-'))
    try {
      await writeFile(join(dir, 'ping.yml'), '# milik pengguna\n', 'utf8')
      const service = new PlaybookService(dir)
      await service.ensureWorkspace()
      const names = (await service.list()).map((p) => p.name)
      expect(names).toHaveLength(SAMPLE_PLAYBOOKS.length)
      expect((await service.read('ping.yml')).content).toBe('# milik pengguna\n')

      await unlink(join(dir, 'pasang-docker.yml'))
      await service.ensureWorkspace()
      expect(await readdir(dir)).not.toContain('pasang-docker.yml')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

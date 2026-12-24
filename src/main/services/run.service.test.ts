import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Group, Host, RunSummary } from '@shared/types'
import type { PlaybookJob } from '../ansible/executor'
import { RunService, type RunData, type RunServiceDeps } from './run.service'

/** Eksekutor tiruan: mencatat permintaan, tidak menghubungi server mana pun. */
const runPlaybook = vi.fn(async (job: PlaybookJob) => (job ? 0 : 1))
const OLD_RUN = '11111111-1111-4111-8111-111111111111'
let dir: string
let data: RunData

const host = (name: string, disabled = false): Host =>
  ({
    id: name,
    name,
    address: '127.0.0.1',
    groupIds: ['g1'],
    vars: {},
    disabled
  }) as unknown as Host
const hosts = [host('web1'), host('web2'), host('mati', true)]

function service(): RunService {
  return new RunService({
    store: {
      read: async () => data,
      update: async (change: (d: RunData) => void) => change(data)
    },
    logsDir: dir,
    inventory: {
      snapshot: async () => ({
        hosts: hosts.filter((h) => !h.disabled),
        groups: [{ id: 'g1', name: 'web', vars: {} } as unknown as Group]
      }),
      disabledHostNames: async () => hosts.filter((h) => h.disabled).map((h) => h.name)
    },
    settings: { getSettings: async () => ({ ssh: {}, ansible: { hostKeyChecking: false } }) },
    executors: {
      ensureReady: async () => undefined,
      create: async () => ({ kind: 'direct', runPlaybook })
    },
    events: { emit: () => undefined }
  } as unknown as RunServiceDeps)
}

const playbook = (hostPattern: string, name = '[n1] Server'): string =>
  `- name: "${name}"\n  hosts: ${hostPattern}\n  tasks: []\n`

async function limitOfRun(patterns: string[]): Promise<string> {
  const runs = service()
  const run = await runs.startWithPlaybook(
    { name: 'workflow-uji.yml', content: playbook('web1') },
    { playbook: '', limit: '', checkMode: false, verbosity: 0, extraVars: '' },
    { patterns }
  )
  await runs.waitFor(run.id)
  return runPlaybook.mock.calls.at(-1)![0].request.limit
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'seasible-run-'))
  data = { runs: [] }
  runPlaybook.mockClear()
})
afterEach(() => rm(dir, { recursive: true, force: true }))

describe('server yang dihubungi saat menjalankan workflow', () => {
  it('hanya server yang dicakup polanya', async () => {
    expect(await limitOfRun(['web2'])).toBe('web2')
    expect(await limitOfRun(['web'])).toBe('web')
    expect(await limitOfRun(['all'])).toBe('')
  })

  it('melewati server nonaktif, dan menolak bila tidak ada yang tersisa', async () => {
    expect(await limitOfRun(['web1,mati'])).toBe('web1')
    await expect(limitOfRun(['mati'])).rejects.toThrow('Tidak ada server aktif')
  })
})

describe('jalankan ulang riwayat versi lama tanpa limit', () => {
  async function rerun(content: string): Promise<string> {
    data = {
      runs: [
        { id: OLD_RUN, playbook: 'workflow-uji.yml', limit: '', checkMode: false } as RunSummary
      ]
    }
    await writeFile(join(dir, `${OLD_RUN}.playbook.yml`), content)
    const runs = service()
    await runs.waitFor((await runs.rerun(OLD_RUN)).id)
    return runPlaybook.mock.calls.at(-1)![0].request.limit
  }

  it('workflow memakai server di playbook-nya', async () => {
    expect(await rerun(playbook('web1'))).toBe('web1')
    expect(await rerun(playbook('all'))).toBe('')
  })

  it('playbook buatan sendiri tetap berjalan seperti semula', async () => {
    expect(await rerun(playbook('"{{ tujuan }}"', 'Pasang'))).toBe('')
  })
})

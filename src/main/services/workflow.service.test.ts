import { describe, expect, it, vi, type Mock } from 'vitest'
import type { PlaybookFile, RunRequest, WorkflowInput } from '@shared/types'
import { layoutWorkflow, type WorkflowPlan } from '@shared/workflow-layout'
import type { JsonStore } from '../storage/json-store'
import type { RunService, StartOptions } from './run.service'
import { WorkflowService, type WorkflowData } from './workflow.service'

const step = (
  recipeId: string,
  options: Record<string, string> = {}
): WorkflowPlan['steps'][number] => ({
  recipeId,
  label: recipeId,
  options
})
const uptime = step('command', { command: 'uptime' })

function workflow(...targets: string[]): WorkflowInput {
  return {
    name: 'Uji',
    description: '',
    ...layoutWorkflow(targets.map((target) => ({ target, steps: [uptime] })))
  }
}

type Start = (
  playbook: PlaybookFile,
  request: RunRequest,
  options: StartOptions
) => Promise<{ id: string }>

function setup(): { service: WorkflowService; start: Mock<Start> } {
  const start = vi.fn<Start>(async () => ({ id: 'r1' }))
  const runs = { startWithPlaybook: start } as unknown as RunService
  const service = new WorkflowService({} as JsonStore<WorkflowData>, runs)
  return { service, start }
}

describe('WorkflowService.run', () => {
  it('hanya menghubungi server yang dipilih', async () => {
    const { service, start } = setup()
    await service.run({ workflow: workflow('web1'), checkMode: false })
    const [playbook, , options] = start.mock.calls[0]
    expect(options.patterns).toEqual(['web1'])
    expect(playbook.content).toContain('hosts: web1')
  })

  it('beberapa alur: semua servernya, tanpa yang lain', async () => {
    const { service, start } = setup()
    await service.run({ workflow: workflow('web1,web2', 'db1'), checkMode: true })
    const [, request, options] = start.mock.calls[0]
    expect(request.checkMode).toBe(true)
    expect(options.patterns).toEqual(['web1,web2', 'db1'])
  })

  it('alur yang tidak dipilih tidak ikut dihubungi', async () => {
    const { service, start } = setup()
    const input = workflow('web1', 'db1')
    const second = input.nodes.filter((n) => n.data.kind === 'target')[1].id
    await service.run({ workflow: input, checkMode: false, targets: [second] })
    const [playbook, , options] = start.mock.calls[0]
    expect(options.patterns).toEqual(['db1'])
    expect(playbook.content).not.toContain('hosts: web1')
  })

  it('menolak bila servernya belum dipilih', async () => {
    const { service, start } = setup()
    await expect(service.run({ workflow: workflow(''), checkMode: false })).rejects.toThrow(
      'Pilih dulu server tujuan'
    )
    await expect(service.run({ workflow: workflow('web1', ''), checkMode: false })).rejects.toThrow(
      'Pilih dulu server tujuan'
    )
    expect(start).not.toHaveBeenCalled()
  })
})

describe('WorkflowService.check', () => {
  it('menandai langkah yang isiannya kurang, sisanya tidak', () => {
    const { service } = setup()
    const input: WorkflowInput = {
      name: 'Uji',
      description: '',
      ...layoutWorkflow([{ target: '', steps: [uptime, step('command'), step('nginx-site')] }])
    }
    const [, ok, empty, site] = input.nodes.map((n) => n.id)
    const problems = service.check(input)
    expect(Object.keys(problems).sort()).toEqual([empty, site].sort())
    expect(problems[empty]).toContain('perintah wajib diisi')
    expect(problems[ok]).toBeUndefined()
  })
})

describe('WorkflowService.preview', () => {
  it('menulis pengganti, bukan semua server, bila server belum dipilih', () => {
    const { service } = setup()
    const yaml = service.preview(workflow('', 'db1'))
    expect(yaml).toContain('hosts: pilih-server')
    expect(yaml).toContain('hosts: db1')
    expect(yaml).not.toContain('hosts: all')
    expect(service.preview(workflow('db1'))).not.toContain('pilih-server')
  })
})

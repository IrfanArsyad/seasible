import { randomUUID } from 'node:crypto'
import type {
  RunSummary,
  Workflow,
  WorkflowEdge,
  WorkflowInput,
  WorkflowNode,
  WorkflowRunRequest,
  WorkflowSummary
} from '@shared/types'
import type { JsonStore } from '../storage/json-store'
import { compileWorkflow } from '../workflow/compiler'
import type { RunService } from './run.service'
import { t } from '../app/locale'

export interface WorkflowData {
  workflows: Workflow[]
}

export const emptyWorkflows = (): WorkflowData => ({ workflows: [] })

const NODE_ID = /^[A-Za-z0-9_-]{1,32}$/

/** Ambil hanya field yang dikenal dari canvas, supaya data internal Svelte Flow tidak ikut tersimpan. */
function cleanGraph(input: WorkflowInput): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } {
  const nodes = (input.nodes ?? []).map((node): WorkflowNode => {
    if (!NODE_ID.test(node.id)) throw new Error(t('ID node "{id}" tidak valid.', { id: node.id }))
    const { kind, label, recipeId, options, limit } = node.data
    if (kind !== 'target' && kind !== 'recipe') throw new Error(t('Jenis node tidak dikenal.'))
    return {
      id: node.id,
      position: { x: Number(node.position?.x) || 0, y: Number(node.position?.y) || 0 },
      data:
        kind === 'target'
          ? { kind, label: String(label ?? '').trim(), limit: String(limit ?? '').trim() }
          : { kind, label: String(label ?? '').trim(), recipeId, options: { ...(options ?? {}) } }
    }
  })
  const ids = new Set(nodes.map((n) => n.id))
  if (ids.size !== nodes.length) throw new Error(t('Ada ID node yang ganda.'))

  const edges = (input.edges ?? [])
    .filter((e) => ids.has(e.source) && ids.has(e.target) && e.source !== e.target)
    .map((e) => ({ id: String(e.id), source: e.source, target: e.target }))

  return { nodes, edges }
}

function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'workflow'
  )
}

/** Simpan, muat, dan jalankan workflow dari canvas. */
export class WorkflowService {
  constructor(
    private readonly store: JsonStore<WorkflowData>,
    private readonly runs: RunService
  ) {}

  async list(): Promise<WorkflowSummary[]> {
    const { workflows } = await this.store.read()
    return [...workflows]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(({ id, name, description, nodes, updatedAt }) => ({
        id,
        name,
        description,
        nodeCount: nodes.length,
        updatedAt
      }))
  }

  async get(id: string): Promise<Workflow> {
    const workflow = (await this.store.read()).workflows.find((w) => w.id === id)
    if (!workflow) throw new Error(t('Workflow tidak ditemukan.'))
    return workflow
  }

  async save(input: WorkflowInput): Promise<Workflow> {
    const name = input.name?.trim()
    if (!name) throw new Error(t('Nama workflow wajib diisi.'))
    const graph = cleanGraph(input)
    let saved: Workflow | undefined

    await this.store.update((data) => {
      const now = new Date().toISOString()
      const existing = input.id ? data.workflows.find((w) => w.id === input.id) : undefined
      if (input.id && !existing) throw new Error(t('Workflow tidak ditemukan.'))

      saved = {
        id: existing?.id ?? randomUUID(),
        name,
        description: input.description?.trim() ?? '',
        ...graph,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now
      }
      data.workflows = existing
        ? data.workflows.map((w) => (w.id === saved!.id ? saved! : w))
        : [...data.workflows, saved]
    })

    return saved!
  }

  async remove(id: string): Promise<void> {
    await this.store.update((data) => {
      data.workflows = data.workflows.filter((w) => w.id !== id)
    })
  }

  preview(input: WorkflowInput): string {
    return compileWorkflow(cleanGraph(input))
  }

  run({ workflow, checkMode, targets }: WorkflowRunRequest): Promise<RunSummary> {
    const only = Array.isArray(targets) ? targets.filter((t) => typeof t === 'string') : undefined
    const content = compileWorkflow(cleanGraph(workflow), only)
    const name = `workflow-${slug(workflow.name || 'tanpa-nama')}.yml`
    return this.runs.startWithPlaybook(
      { name, content },
      { playbook: name, limit: '', checkMode, verbosity: 0, extraVars: '' }
    )
  }
}

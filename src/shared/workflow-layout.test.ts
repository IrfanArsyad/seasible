import { describe, expect, it } from 'vitest'
import type { WorkflowGraph, WorkflowNodeData } from './types'
import { describeWorkflow, layoutWorkflow, withTarget } from './workflow-layout'

const server = (label: string, limit: string): WorkflowNodeData => ({
  kind: 'target',
  label,
  limit
})

describe('withTarget', () => {
  it('nama bawaan mengikuti server, nama buatan pengguna tetap', () => {
    expect(withTarget(server('Server', ''), 'web1')).toEqual(server('Server: web1', 'web1'))
    expect(withTarget(server('Server: web1', 'web1'), 'all')).toEqual(server('Semua server', 'all'))
    expect(withTarget(server('Produksi', 'web1'), 'db1')).toEqual(server('Produksi', 'db1'))
  })

  it('workflow lama tanpa server tidak lagi bernama "Semua server"', () => {
    expect(withTarget(server('Semua server', ''), '')).toEqual(server('Server', ''))
  })
})

describe('describeWorkflow', () => {
  it('mengurutkan langkah menurut sambungan, bukan posisi atau urutan simpan', () => {
    const step = (recipeId: string): { recipeId: string; label: string; options: object } => ({
      recipeId,
      label: recipeId,
      options: {}
    })
    const graph = layoutWorkflow([
      { target: 'web1', steps: [step('a'), step('b'), step('c')] }
    ] as Parameters<typeof layoutWorkflow>[0])
    const shuffled: WorkflowGraph = { nodes: [...graph.nodes].reverse(), edges: graph.edges }
    const [plan] = describeWorkflow(shuffled)
    expect(plan.target).toBe('web1')
    expect(plan.steps.map((s) => s.recipeId)).toEqual(['a', 'b', 'c'])
  })
})

import { ALL_HOSTS } from './host-pattern'
import { tk } from './i18n'
import type { RecipeOptionValue, WorkflowGraph, WorkflowNode, WorkflowNodeData } from './types'
import { executionOrder, reachableFrom } from './workflow-chains'

/** Satu alur: node Server lalu langkah-langkah berurutan. */
export interface WorkflowPlan {
  /** Pola host: nama host, group, atau `all`. Kosong berarti dipilih saat dijalankan. */
  target: string
  steps: { recipeId: string; label: string; options: Record<string, RecipeOptionValue> }[]
}

/** Ukuran kartu node dan jarak antar node di canvas. */
export const WORKFLOW_LAYOUT = { width: 240, height: 64, gapX: 80, rowGap: 140 } as const

/** Nama bawaan node Server, mengikuti server yang dipilih. */
export function serverLabel(target: string): string {
  if (!target) return 'Server'
  return target === ALL_HOSTS ? tk('Semua server') : `Server: ${target}`
}

/**
 * Isi node Server dengan server lain. Nama bawaannya ikut berubah supaya canvas dan log tidak
 * menyebut server yang salah; nama buatan pengguna dibiarkan.
 */
export function withTarget<D extends WorkflowNodeData>(data: D, limit: string): D {
  const automatic = ['', 'Server', 'Semua server', serverLabel(data.limit ?? '')]
  return {
    ...data,
    limit,
    label: automatic.includes(data.label) ? serverLabel(limit) : data.label
  }
}

/**
 * Susun alur menjadi graf canvas: setiap alur satu baris, node Server di kiri lalu langkahnya
 * berderet ke kanan dan tersambung berurutan.
 */
export function layoutWorkflow(plans: WorkflowPlan[]): WorkflowGraph {
  const nodes: WorkflowNode[] = []
  const edges: WorkflowGraph['edges'] = []
  let counter = 0
  const nextId = (): string => `n${++counter}`
  const stepX = WORKFLOW_LAYOUT.width + WORKFLOW_LAYOUT.gapX

  plans.forEach((plan, row) => {
    const y = row * WORKFLOW_LAYOUT.rowGap
    const targetId = nextId()
    const target = plan.target.trim()
    nodes.push({
      id: targetId,
      position: { x: 0, y },
      data: {
        kind: 'target',
        label: serverLabel(target),
        limit: target
      }
    })
    let previous = targetId
    plan.steps.forEach((step, index) => {
      const id = nextId()
      nodes.push({
        id,
        position: { x: (index + 1) * stepX, y },
        data: {
          kind: 'recipe',
          label: step.label,
          recipeId: step.recipeId,
          options: { ...step.options }
        }
      })
      edges.push({ id: `e-${previous}-${id}`, source: previous, target: id })
      previous = id
    })
  })

  return { nodes, edges }
}

/** Ringkas graf menjadi alur per node Server, dengan langkah dalam urutan dijalankannya. */
export function describeWorkflow({ nodes, edges }: WorkflowGraph): WorkflowPlan[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))

  return nodes
    .filter((n) => n.data.kind === 'target')
    .map((target) => {
      const order =
        executionOrder(target.id, nodes, edges) ??
        [...reachableFrom(target.id, edges)].flatMap((id) => byId.get(id) ?? [])
      return {
        target: target.data.limit ?? '',
        steps: order.map((n) => ({
          recipeId: n.data.recipeId ?? '',
          label: n.data.label,
          options: n.data.options ?? {}
        }))
      }
    })
}

/**
 * Rapikan posisi node: setiap rangkaian yang tersambung jadi satu blok, kolom mengikuti urutan
 * langkah (jalur terpanjang dari awal), dan cabang ditumpuk ke bawah. ID dan sambungan tidak
 * berubah; hanya posisi.
 */
export function tidyPositions(
  nodes: { id: string; position: { x: number; y: number } }[],
  edges: { source: string; target: string }[]
): Map<string, { x: number; y: number }> {
  const stepX = WORKFLOW_LAYOUT.width + WORKFLOW_LAYOUT.gapX
  const ids = new Set(nodes.map((n) => n.id))
  const valid = edges.filter((e) => ids.has(e.source) && ids.has(e.target))
  const incoming = new Map<string, string[]>()
  const outgoing = new Map<string, string[]>()
  for (const e of valid) {
    incoming.set(e.target, [...(incoming.get(e.target) ?? []), e.source])
    outgoing.set(e.source, [...(outgoing.get(e.source) ?? []), e.target])
  }

  // Kolom = jalur terpanjang dari node awal (Kahn). Node dalam lingkaran (mestinya tidak ada)
  // tetap mendapat kolom 0.
  const column = new Map(nodes.map((n) => [n.id, 0]))
  const pending = new Map(nodes.map((n) => [n.id, incoming.get(n.id)?.length ?? 0]))
  const queue = nodes.filter((n) => !pending.get(n.id)).map((n) => n.id)
  while (queue.length) {
    const id = queue.shift()!
    for (const next of outgoing.get(id) ?? []) {
      column.set(next, Math.max(column.get(next)!, column.get(id)! + 1))
      pending.set(next, pending.get(next)! - 1)
      if (pending.get(next) === 0) queue.push(next)
    }
  }

  // Kelompokkan per rangkaian tersambung, urut dari posisi atas-kiri saat ini.
  const neighbours = (id: string): string[] => [
    ...(incoming.get(id) ?? []),
    ...(outgoing.get(id) ?? [])
  ]
  const ordered = [...nodes].sort(
    (a, b) => a.position.y - b.position.y || a.position.x - b.position.x
  )
  const seen = new Set<string>()
  const result = new Map<string, { x: number; y: number }>()
  let baseRow = 0
  for (const start of ordered) {
    if (seen.has(start.id)) continue
    const group: string[] = []
    const stack = [start.id]
    while (stack.length) {
      const id = stack.pop()!
      if (seen.has(id)) continue
      seen.add(id)
      group.push(id)
      stack.push(...neighbours(id))
    }
    // Urutan dalam kolom: ikuti urutan penelusuran dari node awal supaya cabang tetap berdekatan.
    const rowsUsed = new Map<number, number>()
    const visitOrder: string[] = []
    const visited = new Set<string>()
    const roots = group
      .filter((id) => !incoming.get(id)?.length)
      .sort((a, b) => positionOf(nodes, a).y - positionOf(nodes, b).y)
    const walk = (id: string): void => {
      if (visited.has(id)) return
      visited.add(id)
      visitOrder.push(id)
      const children = [...(outgoing.get(id) ?? [])].sort(
        (a, b) => positionOf(nodes, a).y - positionOf(nodes, b).y
      )
      for (const child of children) walk(child)
    }
    for (const root of roots.length ? roots : [group[0]]) walk(root)
    for (const id of group) if (!visited.has(id)) visitOrder.push(id)

    let height = 1
    const rowOf = new Map<string, number>()
    for (const id of visitOrder) {
      const col = column.get(id)!
      // Sejajarkan dengan induknya bila baris itu masih kosong di kolom ini.
      const parentRow = Math.max(0, ...(incoming.get(id) ?? []).map((p) => rowOf.get(p) ?? 0))
      const row = Math.max(rowsUsed.get(col) ?? 0, parentRow)
      rowOf.set(id, row)
      rowsUsed.set(col, row + 1)
      height = Math.max(height, row + 1)
      result.set(id, { x: col * stepX, y: (baseRow + row) * WORKFLOW_LAYOUT.rowGap })
    }
    baseRow += height
  }
  return result
}

function positionOf(
  nodes: { id: string; position: { x: number; y: number } }[],
  id: string
): { x: number; y: number } {
  return nodes.find((n) => n.id === id)?.position ?? { x: 0, y: 0 }
}

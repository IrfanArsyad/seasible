import type { WorkflowEdge, WorkflowNode } from './types'

type EdgeLike = Pick<WorkflowEdge, 'source' | 'target'>
type Placed = Pick<WorkflowNode, 'id' | 'position'>

/** ID semua node yang bisa dicapai dari `start` mengikuti arah sambungan, tanpa `start` sendiri. */
export function reachableFrom(start: string, edges: readonly EdgeLike[]): Set<string> {
  const outgoing = new Map<string, string[]>()
  for (const edge of edges)
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge.target])

  const reached = new Set<string>()
  const queue = [...(outgoing.get(start) ?? [])]
  while (queue.length > 0) {
    const id = queue.shift()!
    if (reached.has(id) || id === start) continue
    reached.add(id)
    queue.push(...(outgoing.get(id) ?? []))
  }
  return reached
}

const byPosition = (a: Placed, b: Placed): number =>
  a.position.x - b.position.x || a.position.y - b.position.y

/**
 * Langkah dari node Server `start` dalam urutan dijalankannya: mengikuti arah sambungan, dan
 * cabang yang sejajar diurutkan dari posisinya di canvas (algoritma Kahn). Dipakai compiler
 * playbook dan tampilan daftar, supaya urutan yang terlihat sama dengan yang dijalankan.
 * `null` bila sambungannya melingkar.
 */
export function executionOrder<N extends Placed>(
  start: string,
  nodes: readonly N[],
  edges: readonly EdgeLike[]
): N[] | null {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const reachable = reachableFrom(start, edges)
  const inside = edges.filter((e) => reachable.has(e.source) && reachable.has(e.target))

  const indegree = new Map<string, number>([...reachable].map((id) => [id, 0]))
  for (const edge of inside) indegree.set(edge.target, indegree.get(edge.target)! + 1)

  const ordered: N[] = []
  const ready = [...reachable]
    .filter((id) => indegree.get(id) === 0)
    .flatMap((id) => byId.get(id) ?? [])
  while (ready.length > 0) {
    ready.sort(byPosition)
    const node = ready.shift()!
    ordered.push(node)
    for (const edge of inside) {
      if (edge.source !== node.id) continue
      indegree.set(edge.target, indegree.get(edge.target)! - 1)
      const next = byId.get(edge.target)
      if (next && indegree.get(edge.target) === 0) ready.push(next)
    }
  }
  return ordered.length === reachable.size ? ordered : null
}

/**
 * True bila alur dari `start` lurus: tanpa cabang dan tidak berbagi langkah dengan alur lain.
 * Hanya alur lurus yang urutannya bisa diubah dengan memindahkan satu langkah.
 */
export function isLinear(start: string, edges: readonly EdgeLike[]): boolean {
  const members = [start, ...reachableFrom(start, edges)]
  return members.every(
    (id) =>
      edges.filter((e) => e.source === id).length <= 1 &&
      edges.filter((e) => e.target === id).length <= (id === start ? 0 : 1)
  )
}

export const edgeId = (source: string, target: string): string => `e-${source}-${target}`

/**
 * Sambungan setelah node `removed` dihapus. Langkah sebelum dan sesudahnya disambung kembali
 * supaya sisa alur tidak terputus.
 */
export function withoutNodes<E extends EdgeLike>(
  edges: readonly E[],
  removed: ReadonlySet<string>
): (E | WorkflowEdge)[] {
  let result: (E | WorkflowEdge)[] = [...edges]
  for (const id of removed) {
    const before = result.filter((e) => e.target === id && e.source !== id).map((e) => e.source)
    const after = result.filter((e) => e.source === id && e.target !== id).map((e) => e.target)
    result = result.filter((e) => e.source !== id && e.target !== id)
    for (const source of before) {
      for (const target of after) {
        if (result.some((e) => e.source === source && e.target === target)) continue
        result.push({ id: edgeId(source, target), source, target })
      }
    }
  }
  return result
}

import type { WorkflowEdge } from './types'

type EdgeLike = Pick<WorkflowEdge, 'source' | 'target'>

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

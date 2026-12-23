import type { WorkflowGraph, WorkflowNode } from '@shared/types'
import { reachableFrom } from '@shared/workflow-chains'
import { t } from '../app/locale'
import { buildRecipeTasks, renderPlaybook } from '../provisioning/composer'

/**
 * Tag di awal nama play/task, misalnya `[n3]`. Renderer membaca tag ini dari output
 * Ansible untuk menyalakan status node yang sedang berjalan.
 */
export const nodeTag = (node: WorkflowNode): string => `[${node.id}]`

const byPosition = (a: WorkflowNode, b: WorkflowNode): number =>
  a.position.x - b.position.x || a.position.y - b.position.y

const nodeName = (node: WorkflowNode): string => node.data.label || node.id

/**
 * Ubah graf canvas menjadi playbook:
 * - Setiap node Server menjadi satu play dengan `hosts` sesuai pilihannya.
 * - Node langkah yang terhubung dari node Server itu menjadi task, berurutan mengikuti arah panah.
 *
 * `only` berisi ID node Server yang dijalankan. Kosong atau tidak diisi berarti semua jalur,
 * dan hanya saat itu node yang belum tersambung dianggap kesalahan.
 */
export function compileWorkflow({ nodes, edges }: WorkflowGraph, only?: readonly string[]): string {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const allTargets = nodes.filter((n) => n.data.kind === 'target').sort(byPosition)
  if (allTargets.length === 0)
    throw new Error(t('Tambahkan node Server sebagai titik awal workflow.'))

  const chosen = only?.length ? new Set(only) : null
  const targets = chosen ? allTargets.filter((n) => chosen.has(n.id)) : allTargets
  if (targets.length === 0) throw new Error(t('Jalur yang dipilih sudah tidak ada di canvas.'))

  for (const edge of edges) {
    if (!byId.has(edge.source) || !byId.has(edge.target))
      throw new Error(t('Ada sambungan ke node yang sudah dihapus.'))
    if (byId.get(edge.target)!.data.kind === 'target')
      throw new Error(t('Node Server tidak boleh menerima sambungan masuk.'))
  }

  const outgoing = new Map<string, string[]>()
  for (const edge of edges)
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge.target])

  const reachedByAny = new Set<string>()

  const plays = targets.map((target) => {
    const reachable = reachableFrom(target.id, edges)
    if (reachable.size === 0)
      throw new Error(
        t('Server "{name}" belum tersambung ke langkah apa pun.', { name: nodeName(target) })
      )
    reachable.forEach((id) => reachedByAny.add(id))

    // Urutan topologis (algoritma Kahn), seri diputus berdasarkan posisi di canvas.
    const indegree = new Map<string, number>([...reachable].map((id) => [id, 0]))
    for (const edge of edges) {
      if (reachable.has(edge.source) && reachable.has(edge.target)) {
        indegree.set(edge.target, indegree.get(edge.target)! + 1)
      }
    }
    const ordered: WorkflowNode[] = []
    const ready = [...reachable].filter((id) => indegree.get(id) === 0).map((id) => byId.get(id)!)
    while (ready.length > 0) {
      ready.sort(byPosition)
      const node = ready.shift()!
      ordered.push(node)
      for (const next of outgoing.get(node.id) ?? []) {
        if (!reachable.has(next)) continue
        indegree.set(next, indegree.get(next)! - 1)
        if (indegree.get(next) === 0) ready.push(byId.get(next)!)
      }
    }
    if (ordered.length !== reachable.size)
      throw new Error(t('Workflow memiliki sambungan melingkar.'))

    const built = ordered.map((node) => {
      if (node.data.kind !== 'recipe' || !node.data.recipeId)
        throw new Error(t('Node "{name}" tidak valid.', { name: nodeName(node) }))
      return buildRecipeTasks(
        node.data.recipeId,
        node.data.options ?? {},
        `${nodeTag(node)} ${nodeName(node)}`
      )
    })

    return {
      name: `${nodeTag(target)} ${nodeName(target)}`,
      hosts: target.data.limit?.trim() || 'all',
      become: true,
      gather_facts: built.some((b) => b.needsFacts),
      tasks: built.flatMap((b) => b.tasks)
    }
  })

  const orphan = chosen
    ? undefined
    : nodes.find((n) => n.data.kind === 'recipe' && !reachedByAny.has(n.id))
  if (orphan)
    throw new Error(t('Node "{name}" belum tersambung ke node Server.', { name: nodeName(orphan) }))

  return renderPlaybook(plays)
}

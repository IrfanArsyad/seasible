import { toMessage } from '@shared/errors'
import { ALL_HOSTS } from '@shared/host-pattern'
import type { WorkflowGraph, WorkflowNode } from '@shared/types'
import { executionOrder } from '@shared/workflow-chains'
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

  const reachedByAny = new Set<string>()

  const plays = targets.map((target) => {
    const ordered = executionOrder(target.id, nodes, edges)
    if (!ordered) throw new Error(t('Workflow memiliki sambungan melingkar.'))
    if (ordered.length === 0)
      throw new Error(
        t('Server "{name}" belum tersambung ke langkah apa pun.', { name: nodeName(target) })
      )
    ordered.forEach((node) => reachedByAny.add(node.id))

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
      hosts: target.data.limit?.trim() || ALL_HOSTS,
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

/**
 * Pola host dari jalur yang dijalankan. RunService mengubahnya menjadi `--limit`; tanpa itu mode
 * langsung masuk (dan memasang Ansible) ke semua server di Inventory, walaupun workflow hanya
 * untuk satu server.
 */
export function targetPatterns({ nodes }: WorkflowGraph, only?: readonly string[]): string[] {
  const chosen = only?.length ? new Set(only) : null
  return nodes
    .filter((n) => n.data.kind === 'target' && (!chosen || chosen.has(n.id)))
    .map((n) => n.data.limit?.trim() ?? '')
}

/**
 * Langkah yang isiannya belum lengkap atau salah, dengan pesan dari resepnya sendiri. Dipakai
 * untuk menandai langkah sebelum workflow dijalankan.
 */
export function findStepProblems({ nodes }: WorkflowGraph): Record<string, string> {
  const problems: Record<string, string> = {}
  for (const node of nodes) {
    if (node.data.kind !== 'recipe') continue
    try {
      buildRecipeTasks(node.data.recipeId ?? '', node.data.options ?? {})
    } catch (error) {
      problems[node.id] = toMessage(error)
    }
  }
  return problems
}

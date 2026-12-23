import type { Edge, Node } from '@xyflow/svelte'
import type {
  RecipeMeta,
  RecipeOptionValue,
  RunStatus,
  RunSummary,
  WorkflowInput,
  WorkflowNodeData,
  WorkflowSummary
} from '@shared/types'
import { reachableFrom } from '@shared/workflow-chains'
import { layoutWorkflow, tidyPositions } from '@shared/workflow-layout'
import { api } from '../api/client'
import { t } from '../i18n/index.svelte'
import type { WorkflowTemplate } from '../utils/workflow-templates'
import { WorkflowRunTracker, type NodeRunStatus } from '../utils/workflow-tracker'
import { NODE_SIZE } from '../utils/workflow-constants'

/** Svelte Flow mewajibkan data node berupa record. */
type FlowData = WorkflowNodeData & Record<string, unknown>
export type FlowNode = Node<FlowData>
export type FlowEdge = Edge

const NODE_WIDTH = NODE_SIZE.width
const GAP_X = 80

const defaultsOf = (recipe: RecipeMeta): Record<string, RecipeOptionValue> =>
  Object.fromEntries(recipe.options.map((o) => [o.key, o.default]))

function starterNodes(): FlowNode[] {
  return [
    {
      id: 'n1',
      type: 'target',
      position: { x: 0, y: 0 },
      data: { kind: 'target', label: 'Server', limit: '' }
    }
  ]
}

/** Satu jalur di canvas: node Server dan langkah yang tersambung darinya. */
export interface WorkflowChain {
  id: string
  label: string
  /** Pola host node Server; kosong berarti semua server. */
  limit: string
  /** Node langkah berurutan kiri ke kanan. */
  steps: FlowNode[]
}

/** State editor canvas Workflow: graf, pilihan node, dan status run per node. */
class WorkflowStore {
  list = $state<WorkflowSummary[]>([])
  currentId = $state<string | null>(null)
  name = $state(t('Workflow baru'))
  description = $state('')
  nodes = $state.raw<FlowNode[]>(starterNodes())
  edges = $state.raw<FlowEdge[]>([])
  selectedId = $state<string | null>(null)
  checkMode = $state(false)
  /** Panduan di atas canvas: `auto` tampil selama canvas belum berisi langkah. */
  guide = $state<'auto' | 'open' | 'closed'>('auto')
  /** Naik setiap canvas diisi ulang (buka, baru, contoh), supaya tampilan di-zoom pas. */
  loadVersion = $state(0)
  /** Naik saat canvas perlu di-zoom pas tanpa memuat ulang (misalnya setelah dirapikan). */
  fitRequest = $state(0)
  /** Kunci canvas: node tidak bisa digeser, disambung, atau dihapus. */
  locked = $state(false)

  /** Riwayat undo/redo berisi potret graf (posisi, data, sambungan). */
  past = $state.raw<string[]>([])
  future = $state.raw<string[]>([])
  private committed = this.graphSnapshot()

  statuses = $state<Record<string, NodeRunStatus>>({})
  activeRun = $state<RunSummary | null>(null)

  private savedSnapshot = $state(this.serialize())
  private tracker: WorkflowRunTracker | null = null
  private subscribed = false
  /** Output yang tiba sebelum api.workflows.run selesai, diputar ulang setelah ID run diketahui. */
  private early: { runId: string; chunk: string }[] = []

  dirty = $derived(this.serialize() !== this.savedSnapshot)
  hasSelection = $derived(
    Boolean(this.selectedId) ||
      this.nodes.some((n) => n.selected) ||
      this.edges.some((e) => e.selected)
  )
  selectedNode = $derived(this.nodes.find((n) => n.id === this.selectedId) ?? null)
  running = $derived(this.activeRun?.status === 'running')
  /** Jalur yang punya minimal satu langkah, urut dari atas ke bawah. */
  chains = $derived.by((): WorkflowChain[] => {
    const byId = new Map(this.nodes.map((n) => [n.id, n]))
    return this.nodes
      .filter((n) => n.data.kind === 'target')
      .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x)
      .map((n) => ({
        id: n.id,
        label: n.data.label || 'Server',
        limit: n.data.limit?.trim() ?? '',
        steps: [...reachableFrom(n.id, this.edges)]
          .map((id) => byId.get(id))
          .filter((step): step is FlowNode => step?.data.kind === 'recipe')
          .sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y)
      }))
      .filter((chain) => chain.steps.length > 0)
  })

  /* ---------- Daftar & persistensi ---------- */

  async loadList(): Promise<void> {
    this.list = await api.workflows.list()
  }

  newWorkflow(): void {
    this.reset(null, t('Workflow baru'), '', starterNodes(), [])
  }

  /** Isi canvas dengan contoh siap pakai. Belum tersimpan sampai pengguna menekan Simpan. */
  useTemplate(template: WorkflowTemplate, catalog: RecipeMeta[]): void {
    const steps = template.steps.flatMap((step) => {
      const id = typeof step === 'string' ? step : step.id
      const recipe = catalog.find((r) => r.id === id)
      if (!recipe) return []
      const options = { ...defaultsOf(recipe), ...(typeof step === 'string' ? {} : step.options) }
      return [{ recipeId: id, label: recipe.label, options }]
    })
    const graph = layoutWorkflow([{ target: '', steps }])
    this.reset(
      null,
      t(template.title),
      t(template.description),
      graph.nodes.map((n) => ({
        id: n.id,
        type: n.data.kind,
        position: n.position,
        data: { ...n.data } as FlowData
      })),
      graph.edges
    )
    this.savedSnapshot = ''
  }

  /** True bila canvas belum berisi langkah apa pun. */
  get isEmpty(): boolean {
    return !this.nodes.some((n) => n.data.kind === 'recipe')
  }

  get guideVisible(): boolean {
    return this.guide === 'open' || (this.guide === 'auto' && this.isEmpty)
  }

  async open(id: string): Promise<void> {
    const wf = await api.workflows.get(id)
    this.reset(
      wf.id,
      wf.name,
      wf.description,
      wf.nodes.map((n) => ({
        id: n.id,
        type: n.data.kind,
        position: n.position,
        data: { ...n.data } as FlowData
      })),
      wf.edges.map((e) => ({ ...e }))
    )
  }

  async save(): Promise<void> {
    const saved = await api.workflows.save(this.toInput())
    this.currentId = saved.id
    this.savedSnapshot = this.serialize()
    await this.loadList()
  }

  async remove(id: string): Promise<void> {
    await api.workflows.remove(id)
    if (this.currentId === id) this.newWorkflow()
    await this.loadList()
  }

  /* ---------- Edit graf ---------- */

  addRecipeNode(recipe: RecipeMeta, position?: { x: number; y: number }): string {
    return this.addNode(
      { kind: 'recipe', label: recipe.label, recipeId: recipe.id, options: defaultsOf(recipe) },
      'recipe',
      position
    )
  }

  addTargetNode(position?: { x: number; y: number }): string {
    return this.addNode({ kind: 'target', label: 'Server', limit: '' }, 'target', position)
  }

  updateData(id: string, patch: Partial<WorkflowNodeData>): void {
    this.nodes = this.nodes.map((n) =>
      n.id === id ? { ...n, data: { ...n.data, ...patch } as FlowData } : n
    )
  }

  removeNode(id: string): void {
    this.nodes = this.nodes.filter((n) => n.id !== id)
    this.edges = this.edges.filter((e) => e.source !== id && e.target !== id)
    if (this.selectedId === id) this.selectedId = null
  }

  /* ---------- Alat canvas ---------- */

  /** Catat keadaan graf sekarang ke riwayat bila berbeda dari catatan terakhir. */
  commitHistory(): void {
    const snapshot = this.graphSnapshot()
    if (snapshot === this.committed) return
    this.past = [...this.past.slice(-49), this.committed]
    this.future = []
    this.committed = snapshot
  }

  undo(): void {
    this.commitHistory()
    const previous = this.past.at(-1)
    if (previous === undefined) return
    this.past = this.past.slice(0, -1)
    this.future = [...this.future, this.committed]
    this.applyGraph(previous)
  }

  redo(): void {
    const next = this.future.at(-1)
    if (next === undefined) return
    this.future = this.future.slice(0, -1)
    this.past = [...this.past, this.committed]
    this.applyGraph(next)
  }

  /** Susun ulang semua node supaya rapi mengikuti urutan sambungan. */
  tidy(): void {
    const positions = tidyPositions(this.nodes, this.edges)
    this.nodes = this.nodes.map((n) => ({ ...n, position: positions.get(n.id) ?? n.position }))
    this.fitRequest++
  }

  /** Gandakan node terpilih beserta sambungan di antara mereka. */
  duplicateSelection(): void {
    const chosen = this.nodes.filter((n) => n.selected || n.id === this.selectedId)
    if (!chosen.length) return
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- variabel lokal sementara, bukan state
    const ids = new Map<string, string>()
    let max = Math.max(0, ...this.nodes.map((n) => Number(n.id.replace(/^n/, '')) || 0))
    for (const n of chosen) ids.set(n.id, `n${++max}`)
    const copies: FlowNode[] = chosen.map((n) => ({
      id: ids.get(n.id)!,
      type: n.type,
      position: { x: n.position.x + 40, y: n.position.y + 100 },
      data: JSON.parse(JSON.stringify(n.data)) as FlowData,
      selected: true
    }))
    const copiedEdges = this.edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e) => {
        const source = ids.get(e.source)!
        const target = ids.get(e.target)!
        return { id: `e-${source}-${target}`, source, target }
      })
    this.nodes = [...this.nodes.map((n) => ({ ...n, selected: false })), ...copies]
    this.edges = [...this.edges.map((e) => ({ ...e, selected: false })), ...copiedEdges]
    this.selectedId = copies.length === 1 ? copies[0].id : null
  }

  /** Hapus node dan sambungan yang sedang dipilih. */
  deleteSelection(): void {
    const removed = new Set(
      this.nodes.filter((n) => n.selected || n.id === this.selectedId).map((n) => n.id)
    )
    this.nodes = this.nodes.filter((n) => !removed.has(n.id))
    this.edges = this.edges.filter(
      (e) => !e.selected && !removed.has(e.source) && !removed.has(e.target)
    )
    this.selectedId = null
  }

  /** True bila menyambung `source` ke `target` akan membuat lingkaran. */
  createsCycle(source: string, target: string): boolean {
    const stack = [target]
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- variabel lokal sementara, bukan state
    const seen = new Set<string>()
    while (stack.length) {
      const id = stack.pop()!
      if (id === source) return true
      if (seen.has(id)) continue
      seen.add(id)
      for (const e of this.edges) if (e.source === id) stack.push(e.target)
    }
    return false
  }

  /* ---------- Jalankan ---------- */

  preview(): Promise<string> {
    return api.workflows.preview(this.toInput())
  }

  /** ID node Server dari jalur yang memuat node terpilih di canvas. */
  chainsOfSelection(): string[] {
    const picked = new Set(
      this.nodes.filter((n) => n.selected || n.id === this.selectedId).map((n) => n.id)
    )
    return this.chains
      .filter((c) => picked.has(c.id) || c.steps.some((s) => picked.has(s.id)))
      .map((c) => c.id)
  }

  /** Jalankan jalur tertentu (ID node Server), atau semua jalur bila `targets` tidak diisi. */
  async run(targets?: string[]): Promise<RunSummary> {
    this.subscribe()
    const chosen = targets ? this.chains.filter((c) => targets.includes(c.id)) : this.chains
    const nodeIds = targets
      ? chosen.flatMap((c) => [c.id, ...c.steps.map((s) => s.id)])
      : this.nodes.map((n) => n.id)
    this.tracker = new WorkflowRunTracker(nodeIds)
    this.statuses = { ...this.tracker.statuses }
    this.early = []
    const run = await api.workflows.run({
      workflow: this.toInput(),
      checkMode: this.checkMode,
      targets
    })
    this.activeRun = run
    for (const e of this.early) if (e.runId === run.id) this.tracker.push(e.chunk)
    this.early = []
    this.statuses = { ...this.tracker.statuses }
    return run
  }

  clearRunState(): void {
    this.tracker = null
    this.activeRun = null
    this.statuses = {}
  }

  /* ---------- Internal ---------- */

  private addNode(
    data: WorkflowNodeData,
    type: string,
    position?: { x: number; y: number }
  ): string {
    const id = this.nextId()
    const anchor = this.selectedNode ?? this.lastNode()
    const pos =
      position ??
      (anchor
        ? { x: anchor.position.x + NODE_WIDTH + GAP_X, y: anchor.position.y }
        : { x: 0, y: 0 })

    this.nodes = [
      ...this.nodes.map((n) => ({ ...n, selected: false })),
      { id, type, position: pos, data: data as FlowData, selected: true }
    ]

    // Seperti n8n: node baru otomatis tersambung dari node yang sedang dipilih.
    if (!position && anchor && data.kind === 'recipe') {
      this.edges = [...this.edges, { id: `e-${anchor.id}-${id}`, source: anchor.id, target: id }]
    }
    this.selectedId = id
    return id
  }

  /** Node paling kanan yang belum punya sambungan keluar. */
  private lastNode(): FlowNode | undefined {
    const withOutgoing = new Set(this.edges.map((e) => e.source))
    return [...this.nodes]
      .filter((n) => !withOutgoing.has(n.id))
      .sort((a, b) => b.position.x - a.position.x)[0]
  }

  private nextId(): string {
    const max = Math.max(0, ...this.nodes.map((n) => Number(n.id.replace(/^n/, '')) || 0))
    return `n${max + 1}`
  }

  private reset(
    id: string | null,
    name: string,
    description: string,
    nodes: FlowNode[],
    edges: FlowEdge[]
  ): void {
    this.loadVersion++
    this.currentId = id
    this.name = name
    this.description = description
    this.nodes = nodes
    this.edges = edges
    this.selectedId = null
    this.clearRunState()
    this.savedSnapshot = this.serialize()
    this.past = []
    this.future = []
    this.committed = this.graphSnapshot()
  }

  private graphSnapshot(): string {
    return JSON.stringify({
      nodes: this.nodes.map((n) => ({
        id: n.id,
        type: n.type,
        position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
        data: n.data
      })),
      edges: this.edges.map((e) => ({ id: e.id, source: e.source, target: e.target }))
    })
  }

  private applyGraph(snapshot: string): void {
    const graph = JSON.parse(snapshot) as { nodes: FlowNode[]; edges: FlowEdge[] }
    this.nodes = graph.nodes
    this.edges = graph.edges
    this.committed = snapshot
    if (!this.nodes.some((n) => n.id === this.selectedId)) this.selectedId = null
  }

  toInput(): WorkflowInput {
    return {
      id: this.currentId ?? undefined,
      name: this.name,
      description: this.description,
      nodes: this.nodes.map((n) => ({
        id: n.id,
        position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
        data: JSON.parse(JSON.stringify(n.data)) as WorkflowNodeData
      })),
      edges: this.edges.map((e) => ({ id: e.id, source: e.source, target: e.target }))
    }
  }

  private serialize(): string {
    return JSON.stringify(this.toInput())
  }

  private subscribe(): void {
    if (this.subscribed) return
    this.subscribed = true
    api.runs.onOutput(({ runId, chunk }) => {
      if (!this.tracker) return
      if (!this.activeRun) {
        this.early.push({ runId, chunk })
        return
      }
      if (runId !== this.activeRun.id) return
      this.tracker.push(chunk)
      this.statuses = { ...this.tracker.statuses }
    })
    api.runs.onStatus((run) => {
      if (run.id !== this.activeRun?.id) return
      this.activeRun = run
      if (run.status !== 'running' && this.tracker) {
        this.tracker.finish(run.status as RunStatus)
        this.statuses = { ...this.tracker.statuses }
      }
    })
  }
}

export const workflows = new WorkflowStore()

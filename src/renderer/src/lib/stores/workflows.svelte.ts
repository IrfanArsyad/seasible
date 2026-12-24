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
import {
  edgeId,
  executionOrder,
  isLinear,
  reachableFrom,
  withoutNodes
} from '@shared/workflow-chains'
import { layoutWorkflow, tidyPositions, withTarget, WORKFLOW_LAYOUT } from '@shared/workflow-layout'
import { api } from '../api/client'
import { t } from '../i18n/index.svelte'
import type { WorkflowTemplate } from '../utils/workflow-templates'
import { WorkflowRunTracker, type NodeRunStatus } from '../utils/workflow-tracker'
import { NODE_SIZE } from '../utils/workflow-constants'

/** Svelte Flow mewajibkan data node berupa record. */
type FlowData = WorkflowNodeData & Record<string, unknown>
export type FlowNode = Node<FlowData>
export type FlowEdge = Edge

const STEP_X = NODE_SIZE.width + WORKFLOW_LAYOUT.gapX

/** `steps`: daftar langkah dari atas ke bawah. `canvas`: editor node. Isinya sama. */
export type WorkflowView = 'steps' | 'canvas'
const VIEW_KEY = 'seasible.workflowView'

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

/** Satu alur: node Server dan langkah yang tersambung darinya. */
export interface WorkflowChain {
  id: string
  label: string
  /** Pola host node Server; kosong berarti dipilih saat dijalankan. */
  limit: string
  /** Langkah dalam urutan dijalankannya. */
  steps: FlowNode[]
  /** Tanpa cabang, jadi urutannya bisa diubah dari daftar. */
  linear: boolean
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
  view = $state<WorkflowView>(localStorage.getItem(VIEW_KEY) === 'canvas' ? 'canvas' : 'steps')
  /** Server pilihan terakhir per node Server, untuk alur yang servernya dipilih saat dijalankan. */
  runLimits = $state.raw<Record<string, string>>({})
  /** Langkah yang isiannya belum lengkap: ID node ke pesan masalahnya. */
  problems = $state.raw<Record<string, string>>({})
  /** Panduan di atas canvas: `auto` tampil selama canvas belum berisi langkah. */
  guide = $state<'auto' | 'open' | 'closed'>('auto')
  /** Naik setiap canvas diisi ulang (buka, baru, contoh), supaya tampilan di-zoom pas. */
  loadVersion = $state(0)
  /** Naik saat canvas perlu di-zoom pas tanpa memuat ulang (misalnya setelah dirapikan). */
  fitRequest = $state(0)
  /** Naik saat langkah terpilih harus diperlihatkan, walaupun pilihannya tidak berubah. */
  revealRequest = $state(0)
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
  /** Semua alur, termasuk yang belum punya langkah, urut dari atas ke bawah. */
  lanes = $derived.by((): WorkflowChain[] => {
    const byId = new Map(this.nodes.map((n) => [n.id, n]))
    return this.nodes
      .filter((n) => n.data.kind === 'target')
      .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x)
      .map((n) => {
        const order =
          executionOrder(n.id, this.nodes, this.edges) ??
          [...reachableFrom(n.id, this.edges)].flatMap((id) => byId.get(id) ?? [])
        return {
          id: n.id,
          label: n.data.label || 'Server',
          limit: n.data.limit?.trim() ?? '',
          steps: order.filter((step) => step.data.kind === 'recipe'),
          linear: isLinear(n.id, this.edges)
        }
      })
  })
  /** Alur yang bisa dijalankan: punya minimal satu langkah. */
  chains = $derived(this.lanes.filter((lane) => lane.steps.length > 0))
  /** Langkah yang tidak tersambung ke node Server mana pun, jadi tidak akan dijalankan. */
  orphans = $derived.by((): FlowNode[] => {
    const used = new Set(this.lanes.flatMap((lane) => lane.steps.map((s) => s.id)))
    return this.nodes.filter((n) => n.data.kind === 'recipe' && !used.has(n.id))
  })

  /* ---------- Daftar & persistensi ---------- */

  async loadList(): Promise<void> {
    this.list = await api.workflows.list()
  }

  setView(view: WorkflowView): void {
    this.view = view
    if (this.guide === 'open') this.guide = 'closed'
    localStorage.setItem(VIEW_KEY, view)
  }

  newWorkflow(): void {
    // Tawarkan contoh lagi, seperti pertama kali halaman dibuka.
    this.guide = 'auto'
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
    this.guide = 'closed'
    this.reset(
      wf.id,
      wf.name,
      wf.description,
      wf.nodes.map((n) => ({
        id: n.id,
        type: n.data.kind,
        position: n.position,
        // Workflow lama menamai node tanpa server "Semua server"; sekarang artinya belum dipilih.
        data: {
          ...(n.data.kind === 'target' && !n.data.limit ? withTarget(n.data, '') : n.data)
        } as FlowData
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

  /** Data langkah baru dari resep, dengan semua opsi bawaannya. */
  recipeData(recipe: RecipeMeta): WorkflowNodeData {
    return { kind: 'recipe', label: recipe.label, recipeId: recipe.id, options: defaultsOf(recipe) }
  }

  addRecipeNode(recipe: RecipeMeta, position?: { x: number; y: number }): string {
    return this.addNode(this.recipeData(recipe), 'recipe', position)
  }

  addTargetNode(position?: { x: number; y: number }): string {
    return this.addNode({ kind: 'target', label: 'Server', limit: '' }, 'target', position)
  }

  updateData(id: string, patch: Partial<WorkflowNodeData>): void {
    this.nodes = this.nodes.map((n) =>
      n.id === id ? { ...n, data: { ...n.data, ...patch } as FlowData } : n
    )
  }

  /** Ganti server tujuan node Server. */
  setTarget(id: string, limit: string): void {
    const node = this.nodes.find((n) => n.id === id)
    if (node && node.data.limit !== limit) this.updateData(id, withTarget(node.data, limit))
  }

  /**
   * Pilih satu langkah dari luar canvas. Penanda pilihan milik Svelte Flow ikut disamakan, supaya
   * Hapus, Gandakan, dan Jalankan mengenai langkah yang sama dengan yang terlihat dipilih.
   */
  select(id: string | null): void {
    this.selectedId = id
    this.nodes = this.nodes.map((n) =>
      Boolean(n.selected) === (n.id === id) ? n : { ...n, selected: n.id === id }
    )
    if (this.edges.some((e) => e.selected))
      this.edges = this.edges.map((e) => (e.selected ? { ...e, selected: false } : e))
  }

  /** Pilih langkah lalu perlihatkan: digulir ke layar, atau digeser ke tengah canvas. */
  reveal(id: string): void {
    if (this.guide === 'open') this.guide = 'closed'
    this.select(id)
    this.revealRequest++
  }

  /** Hapus node. Langkah sebelum dan sesudahnya disambung kembali. */
  removeNode(id: string): void {
    this.removeNodes(new Set([id]))
  }

  private removeNodes(removed: ReadonlySet<string>): void {
    this.nodes = this.nodes.filter((n) => !removed.has(n.id))
    this.edges = withoutNodes(this.edges, removed)
    if (this.selectedId && removed.has(this.selectedId)) this.selectedId = null
  }

  /* ---------- Edit lewat daftar langkah ---------- */

  /**
   * Tambah langkah ke alur `laneId`, setelah `afterId` atau di akhir. Di alur bercabang langkah
   * baru selalu disambung setelah langkah yang dijalankan terakhir.
   */
  addStep(laneId: string, data: WorkflowNodeData, afterId?: string): string {
    const lane = this.lanes.find((l) => l.id === laneId)
    if (!lane) throw new Error(`Alur ${laneId} tidak ada.`)
    const chain = [laneId, ...lane.steps.map((s) => s.id)]
    const at = lane.linear && afterId ? chain.indexOf(afterId) : chain.length - 1
    const previous = this.nodes.find((n) => n.id === chain[at])!
    const later = new Set(chain.slice(at + 1))
    const id = this.nextId()

    this.nodes = [
      // Beri tempat: langkah sesudahnya bergeser satu kolom ke kanan.
      ...this.nodes.map((n) => ({
        ...n,
        selected: false,
        ...(later.has(n.id) ? { position: { ...n.position, x: n.position.x + STEP_X } } : {})
      })),
      {
        id,
        type: data.kind,
        position: { x: previous.position.x + STEP_X, y: previous.position.y },
        data: JSON.parse(JSON.stringify(data)) as FlowData,
        selected: true
      }
    ]
    const next = chain[at + 1]
    this.edges = [
      ...this.edges
        .filter((e) => !(next && e.source === previous.id && e.target === next))
        .map((e) => (e.selected ? { ...e, selected: false } : e)),
      this.edge(previous.id, id),
      ...(next ? [this.edge(id, next)] : [])
    ]
    this.selectedId = id
    return id
  }

  /** Naikkan (-1) atau turunkan (1) satu langkah dalam alur lurus. */
  moveStep(laneId: string, stepId: string, delta: -1 | 1): void {
    const lane = this.lanes.find((l) => l.id === laneId)
    if (!lane?.linear) return
    const order = lane.steps.map((s) => s.id)
    const from = order.indexOf(stepId)
    const to = from + delta
    if (from < 0 || to < 0 || to >= order.length) return
    order.splice(to, 0, ...order.splice(from, 1))
    this.relink(lane, order)
  }

  /** Masukkan langkah yang belum tersambung ke akhir alur, beserta langkah lepas sesudahnya. */
  attachStep(laneId: string, stepId: string): void {
    const lane = this.lanes.find((l) => l.id === laneId)
    const step = this.nodes.find((n) => n.id === stepId)
    if (!lane || !step) return
    const last = lane.steps.at(-1)?.id ?? laneId
    const anchor = this.nodes.find((n) => n.id === last)!
    const loose = new Set(this.orphans.map((n) => n.id))
    const group = new Set([
      stepId,
      ...[...reachableFrom(stepId, this.edges)].filter((id) => loose.has(id))
    ])
    // Sambungan yang keluar-masuk rangkaian ini diputus supaya tidak terjadi lingkaran.
    this.edges = [
      ...this.edges.filter((e) => group.has(e.source) === group.has(e.target)),
      this.edge(last, stepId)
    ]
    const dx = anchor.position.x + STEP_X - step.position.x
    const dy = anchor.position.y - step.position.y
    this.nodes = this.nodes.map((n) =>
      group.has(n.id) ? { ...n, position: { x: n.position.x + dx, y: n.position.y + dy } } : n
    )
  }

  /**
   * Alur lain yang juga melewati titik tambah ini (sesudah `after`, atau di akhir alur), jadi
   * langkah baru di sana ikut berjalan di servernya.
   */
  lanesSharing(laneId: string, after?: string): WorkflowChain[] {
    const at = after ?? this.lanes.find((l) => l.id === laneId)?.steps.at(-1)?.id
    return this.lanes.filter((l) => l.id !== laneId && l.steps.some((s) => s.id === at))
  }

  /** Tambah alur baru di bawah alur yang sudah ada. */
  addLane(): string {
    const bottom = Math.max(0, ...this.nodes.map((n) => n.position.y))
    return this.addTargetNode({ x: 0, y: bottom + WORKFLOW_LAYOUT.rowGap })
  }

  /** Hapus alur beserta langkahnya. Langkah yang juga dipakai alur lain dipertahankan. */
  removeLane(laneId: string): void {
    const shared = new Set(
      this.lanes.filter((l) => l.id !== laneId).flatMap((l) => l.steps.map((s) => s.id))
    )
    const lane = this.lanes.find((l) => l.id === laneId)
    if (!lane) return
    this.removeNodes(
      new Set([laneId, ...lane.steps.map((s) => s.id).filter((id) => !shared.has(id))])
    )
  }

  /** Sambung ulang alur lurus sesuai urutan baru; posisi di canvas ikut bertukar. */
  private relink(lane: WorkflowChain, order: string[]): void {
    const members = new Set([lane.id, ...order])
    const slots = lane.steps.map((s) => s.position)
    this.nodes = this.nodes.map((n) => {
      const index = order.indexOf(n.id)
      return index < 0 ? n : { ...n, position: { ...slots[index] } }
    })
    this.edges = [
      ...this.edges.filter((e) => !members.has(e.source) || !members.has(e.target)),
      ...order.map((id, i) => this.edge(i ? order[i - 1] : lane.id, id))
    ]
  }

  private edge(source: string, target: string): FlowEdge {
    return { id: edgeId(source, target), source, target }
  }

  /* ---------- Pemeriksaan isian ---------- */

  private checking = 0

  /** Tandai langkah yang isiannya belum lengkap, memakai aturan yang sama dengan saat dijalankan. */
  async check(): Promise<void> {
    const ticket = ++this.checking
    const problems = await api.workflows.check(this.toInput())
    if (ticket === this.checking) this.problems = problems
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
    for (const n of chosen) ids.set(n.id, this.nextId())
    const copies: FlowNode[] = chosen.map((n) => ({
      id: ids.get(n.id)!,
      type: n.type,
      position: { x: n.position.x + 40, y: n.position.y + 100 },
      data: JSON.parse(JSON.stringify(n.data)) as FlowData,
      selected: true
    }))
    const copiedEdges = this.edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e) => this.edge(ids.get(e.source)!, ids.get(e.target)!))
    this.nodes = [...this.nodes.map((n) => ({ ...n, selected: false })), ...copies]
    this.edges = [...this.edges.map((e) => ({ ...e, selected: false })), ...copiedEdges]
    this.selectedId = copies.length === 1 ? copies[0].id : null
  }

  /** Hapus node dan sambungan yang sedang dipilih. */
  deleteSelection(): void {
    this.removeElements(
      this.nodes.filter((n) => n.selected || n.id === this.selectedId).map((n) => n.id),
      this.edges.filter((e) => e.selected).map((e) => e.id)
    )
  }

  /** Hapus node dan sambungan tertentu; alur yang terputus karena node hilang disambung kembali. */
  removeElements(nodeIds: string[], edgeIds: string[]): void {
    const removed = new Set(nodeIds)
    this.edges = this.edges.filter(
      (e) => !edgeIds.includes(e.id) || removed.has(e.source) || removed.has(e.target)
    )
    this.removeNodes(removed)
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

  /**
   * Jalankan alur yang dipilih di server yang dipilih: ID node Server ke pola host. Pilihan ini
   * hanya untuk run ini; server yang tersimpan di workflow tidak berubah.
   */
  async run(limits: Record<string, string>): Promise<RunSummary> {
    this.subscribe()
    const targets = Object.keys(limits)
    const chosen = this.chains.filter((c) => targets.includes(c.id))
    const nodeIds = chosen.flatMap((c) => [c.id, ...c.steps.map((s) => s.id)])
    const workflow = this.toInput()
    for (const node of workflow.nodes) {
      if (node.data.kind === 'target' && limits[node.id])
        node.data = withTarget(node.data, limits[node.id])
    }
    this.runLimits = { ...this.runLimits, ...limits }
    this.tracker = new WorkflowRunTracker(nodeIds)
    this.statuses = { ...this.tracker.statuses }
    this.early = []
    const run = await api.workflows.run({
      workflow,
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
    const anchor = this.selectedNode ?? this.lastNode()
    // Node terpilih ada di tengah alur lurus: sisipkan, jangan ditumpuk di atas node berikutnya.
    if (!position && anchor && data.kind === 'recipe') {
      const lane = this.lanes.find(
        (l) => l.linear && (l.id === anchor.id || l.steps.some((s) => s.id === anchor.id))
      )
      if (lane) return this.addStep(lane.id, data, anchor.id)
    }
    const id = this.nextId()
    const pos =
      position ??
      (anchor ? { x: anchor.position.x + STEP_X, y: anchor.position.y } : { x: 0, y: 0 })

    this.nodes = [
      ...this.nodes.map((n) => ({ ...n, selected: false })),
      { id, type, position: pos, data: data as FlowData, selected: true }
    ]

    // Seperti n8n: node baru otomatis tersambung dari node yang sedang dipilih.
    if (!position && anchor && data.kind === 'recipe') {
      this.edges = [...this.edges, this.edge(anchor.id, id)]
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

  /** Nomor ID tertinggi yang pernah dipakai di workflow ini. */
  private lastId = 1

  /**
   * ID node yang sudah dihapus tidak dipakai lagi, supaya langkah baru tidak mewarisi status run
   * atau server pilihan milik node lama.
   */
  private nextId(): string {
    this.lastId = Math.max(this.lastId, this.highestId()) + 1
    return `n${this.lastId}`
  }

  private highestId(): number {
    return Math.max(0, ...this.nodes.map((n) => Number(n.id.replace(/^n/, '')) || 0))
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
    this.lastId = this.highestId()
    this.selectedId = null
    this.runLimits = {}
    this.problems = {}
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
    if (!graph.nodes.some((n) => n.id === this.selectedId)) this.selectedId = null
    this.nodes = graph.nodes.map((n) => ({ ...n, selected: n.id === this.selectedId }))
    this.edges = graph.edges
    this.committed = snapshot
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

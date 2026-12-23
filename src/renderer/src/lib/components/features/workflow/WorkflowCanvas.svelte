<script lang="ts">
  import '@xyflow/svelte/dist/style.css'
  import {
    Background,
    BackgroundVariant,
    Controls,
    MiniMap,
    SvelteFlow,
    useSvelteFlow,
    type Connection,
    type Edge,
    type NodeTypes
  } from '@xyflow/svelte'
  import { t } from '../../../i18n/index.svelte'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import { theme } from '../../../stores/theme.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { Icon } from '../../ui'
  import CanvasTools from './CanvasTools.svelte'
  import WorkflowNode from './WorkflowNode.svelte'
  import { DRAG_TYPE, NODE_SIZE, type PaletteDragPayload } from '../../../utils/workflow-constants'
  const nodeTypes: NodeTypes = { target: WorkflowNode, recipe: WorkflowNode }

  interface Props {
    /** Panel melayang yang menutupi tepi canvas; kontrol digeser agar tidak tertimpa. */
    paletteOpen?: boolean
    inspectorOpen?: boolean
    /** Dipanggil saat pengguna mengklik node di canvas. */
    onnodeselect?: (id: string) => void
  }

  let { paletteOpen = false, inspectorOpen = false, onnodeselect }: Props = $props()

  let width = $state(0)

  const { screenToFlowPosition, fitView } = useSvelteFlow()

  // Workflow baru dimuat atau dirapikan: tunggu node terukur, lalu zoom supaya semuanya terlihat.
  $effect(() => {
    if (workflows.loadVersion + workflows.fitRequest === 0) return
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => void fitView({ ...fitViewOptions, duration: 250 }))
    )
    return () => cancelAnimationFrame(frame)
  })

  // Catat riwayat undo setelah perubahan graf berhenti sejenak (geser node menghasilkan banyak
  // perubahan kecil; yang dicatat cukup posisi akhirnya).
  $effect(() => {
    void workflows.nodes
    void workflows.edges
    const timer = setTimeout(() => workflows.commitHistory(), 300)
    return () => clearTimeout(timer)
  })

  function isValidConnection(connection: Connection | Edge): boolean {
    const { source, target } = connection
    if (!source || !target || source === target) return false
    if (workflows.edges.some((e) => e.source === source && e.target === target)) return false
    return !workflows.createsCycle(source, target)
  }

  function onDragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes(DRAG_TYPE)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
  }

  function onDrop(event: DragEvent): void {
    const raw = event.dataTransfer?.getData(DRAG_TYPE)
    if (!raw) return
    event.preventDefault()
    const payload = JSON.parse(raw) as PaletteDragPayload
    const position = screenToFlowPosition({
      x: event.clientX - NODE_SIZE.width / 2,
      y: event.clientY - NODE_SIZE.height / 2
    })
    if (payload.kind === 'target') {
      workflows.addTargetNode(position)
    } else {
      const recipe = provisioning.catalog.find((r) => r.id === payload.recipeId)
      if (recipe) workflows.addRecipeNode(recipe, position)
    }
  }

  /**
   * Jangan zoom-out sampai node tak terbaca; sisanya bisa digeser. Padding kiri/kanan memberi
   * ruang untuk panel "Tambah node" dan inspector supaya node pertama tidak tertutup.
   */
  const fitViewOptions = $derived({
    padding: {
      top: '48px',
      bottom: '48px',
      left: paletteOpen ? '300px' : '48px',
      right: inspectorOpen ? '370px' : '48px'
    },
    minZoom: 0.5,
    maxZoom: 1
  } as const)

  const minimapColor = (node: { type?: string }): string =>
    node.type === 'target' ? '#00b896' : theme.resolved === 'dark' ? '#4f5d73' : '#9aa5b5'
</script>

<div
  bind:clientWidth={width}
  class={[
    'seasible-flow relative h-full w-full',
    workflows.running && 'is-running',
    paletteOpen && 'palette-open',
    inspectorOpen && 'inspector-open'
  ]}
  role="application"
  ondragover={onDragOver}
  ondrop={onDrop}
>
  <SvelteFlow
    bind:nodes={workflows.nodes}
    bind:edges={workflows.edges}
    {nodeTypes}
    {isValidConnection}
    forceColorMode={theme.resolved}
    fitView
    {fitViewOptions}
    minZoom={0.25}
    maxZoom={1.75}
    snapGrid={[20, 20]}
    deleteKey={workflows.locked ? null : ['Delete', 'Backspace']}
    nodesDraggable={!workflows.locked}
    nodesConnectable={!workflows.locked}
    edgesFocusable={!workflows.locked}
    defaultEdgeOptions={{ type: 'default' }}
    proOptions={{ hideAttribution: true }}
    onnodeclick={({ node }) => {
      workflows.selectedId = node.id
      onnodeselect?.(node.id)
    }}
    onpaneclick={() => (workflows.selectedId = null)}
    ondelete={({ nodes }) => {
      if (nodes.some((n) => n.id === workflows.selectedId)) workflows.selectedId = null
    }}
  >
    <Background variant={BackgroundVariant.Dots} gap={20} size={1.4} />
    <Controls showLock={false} {fitViewOptions} />
    {#if width - (paletteOpen ? 280 : 0) - (inspectorOpen ? 340 : 0) >= 520}
      <MiniMap nodeColor={minimapColor} pannable zoomable width={180} height={120} />
    {/if}
  </SvelteFlow>

  <div
    class="pointer-events-none absolute top-3 z-10 flex justify-center"
    style:left="{paletteOpen ? 280 : 160}px"
    style:right="{inspectorOpen ? 340 : 12}px"
  >
    <div class="pointer-events-auto">
      <CanvasTools />
    </div>
  </div>

  {#if workflows.nodes.length <= 1 && workflows.edges.length === 0}
    <div class="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
      <div
        class="flex items-center gap-2 rounded-full border border-border bg-card/90 px-4 py-2 text-center text-xs text-zinc-400 shadow-lg backdrop-blur"
      >
        <Icon name="sparkle" size={14} class="text-primary-400" />
        {t('Pilih node Server, lalu klik langkah di panel kiri. Node baru otomatis tersambung.')}
      </div>
    </div>
  {/if}
</div>

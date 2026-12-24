<script lang="ts">
  import { t } from '../lib/i18n/index.svelte'
  import { onMount, untrack } from 'svelte'
  import { fly } from 'svelte/transition'
  import { SvelteFlowProvider } from '@xyflow/svelte'
  import NodeInspector from '../lib/components/features/workflow/NodeInspector.svelte'
  import NodePalette from '../lib/components/features/workflow/NodePalette.svelte'
  import WorkflowCanvas from '../lib/components/features/workflow/WorkflowCanvas.svelte'
  import WorkflowIntro from '../lib/components/features/workflow/WorkflowIntro.svelte'
  import WorkflowSteps from '../lib/components/features/workflow/WorkflowSteps.svelte'
  import WorkflowToolbar from '../lib/components/features/workflow/WorkflowToolbar.svelte'
  import RunAccessCard from '../lib/components/features/runs/RunAccessCard.svelte'
  import { Button, Icon } from '../lib/components/ui'
  import { ai } from '../lib/stores/ai.svelte'
  import { confirmDialog } from '../lib/stores/confirm.svelte'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { layout } from '../lib/stores/layout.svelte'
  import { provisioning } from '../lib/stores/provisioning.svelte'
  import { workflows } from '../lib/stores/workflows.svelte'
  import { attempt } from '../lib/utils/action'
  import { isTyping } from '../lib/utils/typing'

  // Di layar sempit (atau saat panel AI terbuka) panel node disembunyikan dulu agar canvas lega.
  let paletteOpen = $state(layout.width >= 1200 && !ai.panelOpen)

  $effect(() => {
    if (ai.panelOpen && layout.width < 1600) paletteOpen = false
  })
  /** Di layar sempit hanya satu panel melayang yang tampil. */
  const narrow = $derived(layout.width < 1280)

  // Langkah yang diminta dilengkapi harus langsung terlihat isiannya.
  let revealed = workflows.revealRequest
  $effect(() => {
    if (workflows.revealRequest === revealed) return
    revealed = workflows.revealRequest
    if (untrack(() => narrow)) paletteOpen = false
  })
  const inspectorOpen = $derived(Boolean(workflows.selectedNode) && (!narrow || !paletteOpen))

  /** Run yang info aksesnya sudah ditutup pengguna. */
  let dismissedAccess = $state<string | null>(null)
  const access = $derived(
    workflows.activeRun?.status !== 'running' && workflows.activeRun?.id !== dismissedAccess
      ? (workflows.activeRun?.access ?? [])
      : []
  )

  const panelClass =
    'absolute top-3 bottom-3 z-10 overflow-hidden rounded-xl border border-border bg-card/95 shadow-popover backdrop-blur-md'

  onMount(() => {
    void attempt(() => Promise.all([provisioning.load(), inventory.load(), workflows.loadList()]))
  })

  // Setelah isi workflow berhenti berubah sejenak: catat riwayat undo (geser node menghasilkan
  // banyak perubahan kecil) dan tandai langkah yang isiannya belum lengkap.
  $effect(() => {
    void workflows.nodes
    void workflows.edges
    const timer = setTimeout(() => {
      workflows.commitHistory()
      void workflows.check().catch(() => undefined)
    }, 300)
    return () => clearTimeout(timer)
  })

  function onKeydown(event: KeyboardEvent): void {
    if (isTyping(event.target) || !(event.ctrlKey || event.metaKey)) return
    const key = event.key.toLowerCase()
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault()
      workflows.undo()
    } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
      event.preventDefault()
      workflows.redo()
    }
  }

  async function confirmLeave(): Promise<boolean> {
    if (!workflows.dirty) return true
    return confirmDialog.ask({
      title: t('Buang perubahan?'),
      message: t('Workflow ini punya perubahan yang belum disimpan.'),
      confirmLabel: t('Buang'),
      danger: true
    })
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="flex h-full flex-col">
  <WorkflowToolbar {confirmLeave} />
  <div class="relative min-h-0 flex-1 bg-base">
    {#if workflows.view === 'steps'}
      <WorkflowSteps />
    {:else}
      <SvelteFlowProvider>
        <WorkflowCanvas
          {paletteOpen}
          {inspectorOpen}
          onnodeselect={() => {
            if (narrow) paletteOpen = false
          }}
        />

        {#if paletteOpen}
          <div class={[panelClass, 'left-3 w-64']} transition:fly={{ x: -16, duration: 200 }}>
            <NodePalette onclose={() => (paletteOpen = false)} />
          </div>
        {:else}
          <div class="absolute top-3 left-3 z-10" transition:fly={{ x: -8, duration: 150 }}>
            <Button
              variant="primary"
              icon="plus"
              class="shadow-popover"
              onclick={() => (paletteOpen = true)}
            >
              {t('Tambah langkah')}
            </Button>
          </div>
        {/if}

        {#if workflows.selectedNode && inspectorOpen}
          <div class={[panelClass, 'right-3 w-80']} transition:fly={{ x: 16, duration: 200 }}>
            {#key workflows.selectedNode.id}
              <NodeInspector node={workflows.selectedNode} />
            {/key}
          </div>
        {/if}
      </SvelteFlowProvider>
    {/if}

    {#if workflows.guideVisible}
      <WorkflowIntro {confirmLeave} onclose={() => (workflows.guide = 'closed')} />
    {/if}

    {#if access.length}
      <div
        class="absolute bottom-3 left-1/2 z-20 max-h-[60%] w-[min(30rem,calc(100%-1.5rem))] -translate-x-1/2 overflow-y-auto rounded-xl border border-primary-500/30 bg-card shadow-popover"
        transition:fly={{ y: 16, duration: 200 }}
        role="status"
      >
        <button
          type="button"
          class="absolute top-2.5 right-2.5 z-10 flex size-6 items-center justify-center rounded-md text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
          aria-label={t('Tutup info akses')}
          onclick={() => (dismissedAccess = workflows.activeRun?.id ?? null)}
        >
          <Icon name="x" size={14} />
        </button>
        <RunAccessCard {access} bare />
      </div>
    {/if}
  </div>
</div>

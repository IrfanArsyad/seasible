<script lang="ts">
  import { t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'
  import { fly } from 'svelte/transition'
  import { SvelteFlowProvider } from '@xyflow/svelte'
  import NodeInspector from '../lib/components/features/workflow/NodeInspector.svelte'
  import NodePalette from '../lib/components/features/workflow/NodePalette.svelte'
  import WorkflowCanvas from '../lib/components/features/workflow/WorkflowCanvas.svelte'
  import WorkflowIntro from '../lib/components/features/workflow/WorkflowIntro.svelte'
  import WorkflowToolbar from '../lib/components/features/workflow/WorkflowToolbar.svelte'
  import RunAccessCard from '../lib/components/features/runs/RunAccessCard.svelte'
  import { Button, Icon } from '../lib/components/ui'
  import { ai } from '../lib/stores/ai.svelte'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { layout } from '../lib/stores/layout.svelte'
  import { provisioning } from '../lib/stores/provisioning.svelte'
  import { workflows } from '../lib/stores/workflows.svelte'
  import { attempt } from '../lib/utils/action'

  // Di layar sempit (atau saat panel AI terbuka) panel node disembunyikan dulu agar canvas lega.
  let paletteOpen = $state(layout.width >= 1200 && !ai.panelOpen)

  $effect(() => {
    if (ai.panelOpen && layout.width < 1600) paletteOpen = false
  })
  /** Di layar sempit hanya satu panel melayang yang tampil. */
  const narrow = $derived(layout.width < 1280)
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
</script>

<div class="flex h-full flex-col">
  <WorkflowToolbar />
  <SvelteFlowProvider>
    <div class="relative min-h-0 flex-1 bg-base">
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
            {t('Tambah node')}
          </Button>
        </div>
      {/if}

      {#if workflows.guideVisible}
        <WorkflowIntro onclose={() => (workflows.guide = 'closed')} />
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

      {#if workflows.selectedNode && inspectorOpen}
        <div class={[panelClass, 'right-3 w-80']} transition:fly={{ x: 16, duration: 200 }}>
          {#key workflows.selectedNode.id}
            <NodeInspector node={workflows.selectedNode} />
          {/key}
        </div>
      {/if}
    </div>
  </SvelteFlowProvider>
</div>

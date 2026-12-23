<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import type { RecipeMeta } from '@shared/types'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import {
    CATEGORY_LABELS,
    CATEGORY_ORDER,
    recipeVisual,
    TARGET_VISUAL,
    type Visual
  } from '../../../utils/recipe-visuals'
  import { Button, Icon, Input, SectionLabel } from '../../ui'
  import { useSvelteFlow } from '@xyflow/svelte'
  import { DRAG_TYPE, NODE_SIZE, type PaletteDragPayload } from '../../../utils/workflow-constants'

  const flow = useSvelteFlow()
  /** Setengah lebar panel palette beserta jaraknya dari tepi. */
  const PANEL_OFFSET = 140

  /** Geser viewport ke node baru agar langsung terlihat (seperti n8n). */
  function reveal(id: string): void {
    const node = workflows.nodes.find((n) => n.id === id)
    if (!node) return
    // Geser titik tengah ke kiri sebesar setengah lebar panel ini, agar node tampil
    // di tengah area canvas yang tidak tertutup panel.
    const zoom = flow.getZoom()
    flow.setCenter(
      node.position.x + NODE_SIZE.width / 2 - PANEL_OFFSET / zoom,
      node.position.y + NODE_SIZE.height / 2,
      { zoom, duration: 250 }
    )
  }

  function addTarget(): void {
    reveal(workflows.addTargetNode())
  }

  function addRecipe(recipe: RecipeMeta): void {
    reveal(workflows.addRecipeNode(recipe))
  }

  let { onclose }: { onclose?: () => void } = $props()

  let query = $state('')

  const sections = $derived.by(() => {
    const q = query.trim().toLowerCase()
    const match = (r: RecipeMeta): boolean =>
      !q ||
      [r.label, r.description, t(r.label), t(r.description)].some((s) =>
        s.toLowerCase().includes(q)
      )
    return CATEGORY_ORDER.map((category) => ({
      category,
      items: provisioning.catalog.filter((r) => r.category === category && match(r))
    })).filter((s) => s.items.length > 0)
  })

  function onDragStart(event: DragEvent, payload: PaletteDragPayload): void {
    event.dataTransfer?.setData(DRAG_TYPE, JSON.stringify(payload))
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
  }
</script>

{#snippet item(
  label: string,
  description: string,
  visual: Visual,
  onclick: () => void,
  ondragstart: (e: DragEvent) => void
)}
  <button
    type="button"
    draggable="true"
    {ondragstart}
    {onclick}
    class="group flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-white/[0.06] active:scale-[0.98]"
    title={t('Klik untuk menambah, atau seret ke canvas')}
  >
    <span class={['flex size-8 shrink-0 items-center justify-center rounded-md', visual.tile]}>
      <Icon name={visual.icon} size={16} />
    </span>
    <span class="min-w-0 flex-1">
      <span class="block truncate text-[13px] font-medium text-zinc-100">{label}</span>
      <span class="block truncate text-[11px] text-zinc-500">{description}</span>
    </span>
    <Icon
      name="plus"
      size={14}
      class="text-zinc-500 opacity-0 transition-opacity group-hover:opacity-100"
    />
  </button>
{/snippet}

<aside class="flex h-full w-full flex-col">
  <div class="flex flex-col gap-2.5 border-b border-border p-3">
    <div class="flex items-center justify-between">
      <p class="text-sm font-semibold text-zinc-50">{t('Tambah node')}</p>
      {#if onclose}
        <Button
          size="icon-sm"
          variant="ghost"
          icon="chevronLeft"
          tooltip={t('Sembunyikan panel')}
          aria-label={t('Sembunyikan panel node')}
          onclick={onclose}
        />
      {/if}
    </div>
    <Input
      icon="search"
      placeholder={t('Cari node...')}
      bind:value={query}
      aria-label={t('Cari node')}
    />
  </div>

  <div class="flex-1 overflow-y-auto px-2 py-2.5">
    {#if !query.trim() || 'server target'.includes(query.trim().toLowerCase())}
      <SectionLabel as="p" class="px-2 pb-1">{t('Titik awal')}</SectionLabel>
      {@render item('Server', t('Pilih host atau group tujuan'), TARGET_VISUAL, addTarget, (e) =>
        onDragStart(e, { kind: 'target' })
      )}
    {/if}

    {#each sections as section (section.category)}
      <SectionLabel as="p" class="px-2 pt-4 pb-1">
        {t(CATEGORY_LABELS[section.category])}
      </SectionLabel>
      {#each section.items as recipe (recipe.id)}
        {@render item(
          t(recipe.label),
          t(recipe.description),
          recipeVisual(recipe.id, recipe.category),
          () => addRecipe(recipe),
          (e) => onDragStart(e, { kind: 'recipe', recipeId: recipe.id })
        )}
      {/each}
    {/each}
  </div>
</aside>

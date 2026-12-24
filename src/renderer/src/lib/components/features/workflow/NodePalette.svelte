<script lang="ts">
  import { useSvelteFlow } from '@xyflow/svelte'
  import type { RecipeMeta } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { TARGET_VISUAL } from '../../../utils/recipe-visuals'
  import { DRAG_TYPE, NODE_SIZE, type PaletteDragPayload } from '../../../utils/workflow-constants'
  import { Button, SectionLabel } from '../../ui'
  import StepPicker from './StepPicker.svelte'

  let { onclose }: { onclose?: () => void } = $props()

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
    void flow.setCenter(
      node.position.x + NODE_SIZE.width / 2 - PANEL_OFFSET / zoom,
      node.position.y + NODE_SIZE.height / 2,
      { zoom, duration: 250 }
    )
  }

  function onDragStart(event: DragEvent, payload: PaletteDragPayload): void {
    event.dataTransfer?.setData(DRAG_TYPE, JSON.stringify(payload))
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
  }
</script>

<aside class="flex h-full w-full flex-col">
  <div class="flex items-center justify-between px-3 pt-3">
    <p class="text-sm font-semibold text-zinc-50">{t('Tambah langkah')}</p>
    {#if onclose}
      <Button
        size="icon-sm"
        variant="ghost"
        icon="chevronLeft"
        tooltip={t('Sembunyikan panel')}
        aria-label={t('Sembunyikan panel langkah')}
        onclick={onclose}
      />
    {/if}
  </div>

  <StepPicker
    onpick={(recipe: RecipeMeta) => reveal(workflows.addRecipeNode(recipe))}
    ondragstart={(e, recipe) => onDragStart(e, { kind: 'recipe', recipeId: recipe.id })}
  >
    {#snippet before(query, row)}
      {#if !query || 'server target'.includes(query)}
        <SectionLabel as="p" class="px-2 pb-1">{t('Titik awal')}</SectionLabel>
        {@render row(
          'Server',
          t('Alur baru untuk server lain'),
          TARGET_VISUAL,
          () => reveal(workflows.addLane()),
          (e) => onDragStart(e, { kind: 'target' })
        )}
      {/if}
    {/snippet}
  </StepPicker>
</aside>

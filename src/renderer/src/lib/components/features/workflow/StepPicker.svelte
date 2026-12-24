<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { RecipeMeta } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import {
    CATEGORY_LABELS,
    CATEGORY_ORDER,
    recipeVisual,
    type Visual
  } from '../../../utils/recipe-visuals'
  import { Icon, Input, SectionLabel } from '../../ui'

  type Row = Snippet<
    [
      label: string,
      description: string,
      visual: Visual,
      onclick: () => void,
      dragstart?: (event: DragEvent) => void
    ]
  >

  /** Daftar langkah dari katalog dengan pencarian: dipakai panel canvas dan dialog tambah. */
  interface Props {
    onpick: (recipe: RecipeMeta) => void
    /** Diisi bila item boleh diseret (ke canvas). */
    ondragstart?: (event: DragEvent, recipe: RecipeMeta) => void
    /** Item di atas daftar, misalnya node Server. Menerima kata pencarian. */
    before?: Snippet<[query: string, row: Row]>
  }

  let { onpick, ondragstart, before }: Props = $props()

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
</script>

{#snippet item(
  label: string,
  description: string,
  visual: Visual,
  onclick: () => void,
  dragstart?: (e: DragEvent) => void
)}
  <button
    type="button"
    draggable={Boolean(dragstart)}
    ondragstart={dragstart}
    {onclick}
    class="group flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-white/[0.06] active:scale-[0.98]"
    title={dragstart ? t('Klik untuk menambah, atau seret ke canvas') : undefined}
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

<div class="border-b border-border p-3">
  <Input
    icon="search"
    placeholder={t('Cari langkah...')}
    bind:value={query}
    aria-label={t('Cari langkah')}
  />
</div>

<div class="min-h-0 flex-1 overflow-y-auto px-2 py-2.5">
  {@render before?.(query.trim().toLowerCase(), item)}

  {#each sections as section (section.category)}
    <SectionLabel as="p" class="px-2 pt-4 pb-1 first:pt-0">
      {t(CATEGORY_LABELS[section.category])}
    </SectionLabel>
    {#each section.items as recipe (recipe.id)}
      {@render item(
        t(recipe.label),
        t(recipe.description),
        recipeVisual(recipe.id, recipe.category),
        () => onpick(recipe),
        ondragstart && ((e) => ondragstart(e, recipe))
      )}
    {/each}
  {:else}
    <p class="py-6 text-center text-xs text-zinc-500">{t('Tidak ada yang cocok.')}</p>
  {/each}
</div>

<script lang="ts">
  import { slide } from 'svelte/transition'
  import type { RecipeMeta } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import { CATEGORY_LABELS, recipeVisual } from '../../../utils/recipe-visuals'
  import { Icon } from '../../ui'
  import RecipeOptionField from './RecipeOptionField.svelte'

  let { recipe, showCategory = false }: { recipe: RecipeMeta; showCategory?: boolean } = $props()

  const selected = $derived(provisioning.isSelected(recipe.id))
  const visual = $derived(recipeVisual(recipe.id, recipe.category))
</script>

<div class={['border-b border-border last:border-b-0', selected && 'bg-primary-500/[0.04]']}>
  <label
    class="flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.03] has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-inset"
  >
    <input
      type="checkbox"
      class="sr-only"
      checked={selected}
      onchange={(e) => provisioning.toggle(recipe, e.currentTarget.checked)}
    />
    <span
      class={[
        'flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors',
        selected
          ? 'border-primary-500 bg-primary-500 text-on-primary'
          : 'border-white/20 text-transparent'
      ]}
      aria-hidden="true"
    >
      <Icon name="check" size={12} />
    </span>
    <span class={['flex size-7 shrink-0 items-center justify-center rounded-md', visual.tile]}>
      <Icon name={visual.icon} size={14} />
    </span>
    <span class="min-w-0 flex-1">
      <span class="flex items-center gap-2">
        <span class="truncate text-sm font-medium text-zinc-100">{t(recipe.label)}</span>
        {#if showCategory}
          <span class="shrink-0 text-[11px] text-zinc-500">
            {t(CATEGORY_LABELS[recipe.category])}
          </span>
        {/if}
      </span>
      <span class="block truncate text-xs text-zinc-500" title={t(recipe.description)}>
        {t(recipe.description)}
      </span>
    </span>
  </label>

  {#if selected && recipe.options.length > 0}
    <div
      class="grid gap-3 px-4 pt-1 pb-4 pl-[4.25rem] sm:grid-cols-2"
      transition:slide={{ duration: 150 }}
    >
      {#each recipe.options as option (option.key)}
        <div class={option.type === 'textarea' || option.type === 'boolean' ? 'sm:col-span-2' : ''}>
          <RecipeOptionField {option} bind:value={provisioning.selected[recipe.id][option.key]} />
        </div>
      {/each}
    </div>
  {/if}
</div>

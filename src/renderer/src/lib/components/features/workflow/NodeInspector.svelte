<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { untrack } from 'svelte'
  import type { RecipeOptionValue } from '@shared/types'
  import type { FlowNode } from '../../../stores/workflows.svelte'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { recipeVisual, TARGET_VISUAL } from '../../../utils/recipe-visuals'
  import { Button, Icon, Input } from '../../ui'
  import TargetSelect from '../inventory/TargetSelect.svelte'
  import RecipeOptionField from '../provisioning/RecipeOptionField.svelte'

  let { node }: { node: FlowNode } = $props()

  const recipe = $derived(provisioning.catalog.find((r) => r.id === node.data.recipeId))
  const visual = $derived(
    node.data.kind === 'target'
      ? TARGET_VISUAL
      : recipeVisual(node.data.recipeId ?? '', recipe?.category ?? 'actions')
  )

  // ID dan jenis node tetap selama panel terbuka (komponen di-key berdasarkan ID node).
  const nodeId = untrack(() => node.id)
  const kind = untrack(() => node.data.kind)

  // Salinan lokal yang bisa di-bind ke form, lalu disinkronkan ke graf setiap kali berubah.
  let label = $state(untrack(() => node.data.label))
  let limit = $state(untrack(() => node.data.limit ?? ''))
  let options = $state<Record<string, RecipeOptionValue>>(
    untrack(() => ({ ...(node.data.options ?? {}) }))
  )

  $effect(() => {
    const patch =
      kind === 'target'
        ? { label, limit }
        : { label, options: $state.snapshot(options) as Record<string, RecipeOptionValue> }
    untrack(() => workflows.updateData(nodeId, patch))
  })
</script>

<aside class="flex h-full w-full flex-col">
  <header class="flex items-center gap-3 border-b border-border px-4 py-3.5">
    <span class={['flex size-9 shrink-0 items-center justify-center rounded-lg', visual.tile]}>
      <Icon name={visual.icon} size={18} />
    </span>
    <div class="min-w-0 flex-1">
      <p class="truncate text-sm font-semibold text-zinc-50">
        {t(node.data.label) || t('Tanpa nama')}
      </p>
      <p class="truncate text-[11px] text-zinc-500">
        {node.data.kind === 'target'
          ? t('Server (titik awal)')
          : recipe
            ? t(recipe.label)
            : t('Resep')} · {node.id}
      </p>
    </div>
    <Button
      size="icon-sm"
      variant="ghost"
      icon="x"
      tooltip={t('Tutup panel')}
      onclick={() => (workflows.selectedId = null)}
    />
  </header>

  <div class="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
    <Input label={t('Nama node')} bind:value={label} />

    {#if node.data.kind === 'target'}
      <TargetSelect label={t('Jalankan di')} bind:value={limit} />
      <p class="text-xs leading-relaxed text-zinc-500">
        {t(
          'Semua langkah yang tersambung dari node ini akan dijalankan di host yang dipilih, berurutan mengikuti arah panah.'
        )}
      </p>
    {:else if recipe}
      <p class="text-xs leading-relaxed text-zinc-500">{t(recipe.description)}</p>
      {#each recipe.options as option (option.key)}
        <RecipeOptionField {option} bind:value={options[option.key]} />
      {:else}
        <p class="rounded-lg border border-dashed border-border p-3 text-xs text-zinc-500">
          {t('Langkah ini tidak punya pengaturan.')}
        </p>
      {/each}
    {/if}
  </div>

  <footer class="border-t border-border p-3">
    <Button
      variant="ghost"
      icon="trash"
      class="w-full text-red-400 hover:bg-red-500/10 hover:text-red-300"
      onclick={() => workflows.removeNode(node.id)}
    >
      {t('Hapus node')}
    </Button>
  </footer>
</aside>

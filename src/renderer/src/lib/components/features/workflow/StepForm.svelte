<script lang="ts">
  import type { RecipeOptionValue } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import { workflows, type FlowNode } from '../../../stores/workflows.svelte'
  import RecipeOptionField from '../provisioning/RecipeOptionField.svelte'
  import NodeNameInput from './NodeNameInput.svelte'

  /** Isian satu langkah: opsi resep lalu namanya. Langsung tersimpan ke workflow yang terbuka. */
  let { node }: { node: FlowNode } = $props()

  const recipe = $derived(provisioning.catalog.find((r) => r.id === node.data.recipeId))

  function setOption(key: string, value: RecipeOptionValue): void {
    workflows.updateData(node.id, { options: { ...node.data.options, [key]: value } })
  }
</script>

{#each recipe?.options ?? [] as option (option.key)}
  <RecipeOptionField
    {option}
    bind:value={
      () => node.data.options?.[option.key] ?? option.default,
      (value) => setOption(option.key, value)
    }
  />
{:else}
  <p class="rounded-lg border border-dashed border-border p-3 text-xs text-zinc-500">
    {t('Langkah ini tidak punya pengaturan.')}
  </p>
{/each}

<NodeNameInput {node} label={t('Nama langkah')} />

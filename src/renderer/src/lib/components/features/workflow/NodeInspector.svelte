<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import { workflows, type FlowNode } from '../../../stores/workflows.svelte'
  import { recipeVisual, TARGET_VISUAL } from '../../../utils/recipe-visuals'
  import { Alert, Button, Icon, SectionLabel } from '../../ui'
  import ServerPicker from '../inventory/ServerPicker.svelte'
  import NodeNameInput from './NodeNameInput.svelte'
  import StepForm from './StepForm.svelte'

  let { node }: { node: FlowNode } = $props()

  const isTarget = $derived(node.data.kind === 'target')
  const recipe = $derived(provisioning.catalog.find((r) => r.id === node.data.recipeId))
  const visual = $derived(
    isTarget ? TARGET_VISUAL : recipeVisual(node.data.recipeId ?? '', recipe?.category ?? 'actions')
  )
  const problem = $derived(workflows.problems[node.id])
</script>

<!-- `nokey`: Delete/Backspace di sini tidak menghapus node di canvas. -->
<aside class="nokey flex h-full w-full flex-col">
  <header class="flex items-center gap-3 border-b border-border px-4 py-3.5">
    <span class={['flex size-9 shrink-0 items-center justify-center rounded-lg', visual.tile]}>
      <Icon name={visual.icon} size={18} />
    </span>
    <div class="min-w-0 flex-1">
      <p class="truncate text-sm font-semibold text-zinc-50">
        {t(node.data.label) || t('Tanpa nama')}
      </p>
      <p class="truncate text-[11px] text-zinc-500">
        {isTarget ? t('Server (titik awal)') : recipe ? t(recipe.label) : t('Resep')} · {node.id}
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
    {#if isTarget}
      <div class="flex flex-col gap-2.5">
        <SectionLabel as="p">{t('Jalankan di')}</SectionLabel>
        <ServerPicker
          bind:value={() => node.data.limit ?? '', (limit) => workflows.setTarget(node.id, limit)}
        />
        <p class="text-xs leading-relaxed text-zinc-500">
          {t('Boleh dikosongkan: Seasible akan bertanya setiap kali dijalankan.')}
        </p>
      </div>
      <NodeNameInput {node} label={t('Nama')} />
    {:else if recipe}
      <p class="text-xs leading-relaxed text-zinc-500">{t(recipe.description)}</p>
      {#if problem}<Alert tone="warning">{problem}</Alert>{/if}
      <StepForm {node} />
    {/if}
  </div>

  <footer class="border-t border-border p-3">
    <Button
      variant="ghost"
      icon="trash"
      class="w-full text-red-400 hover:bg-red-500/10 hover:text-red-300"
      onclick={() => workflows.removeNode(node.id)}
    >
      {isTarget ? t('Hapus server ini') : t('Hapus langkah')}
    </Button>
  </footer>
</aside>

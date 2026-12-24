<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { Handle, Position, type NodeProps } from '@xyflow/svelte'
  import type { FlowNode } from '../../../stores/workflows.svelte'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { keys } from '../../../utils/platform'
  import { targetHosts, targetText } from '../../../utils/host-target'
  import { CATEGORY_LABELS, recipeVisual, TARGET_VISUAL } from '../../../utils/recipe-visuals'
  import { Icon, Spinner } from '../../ui'

  let { id, data, selected }: NodeProps<FlowNode> = $props()

  const isTarget = $derived(data.kind === 'target')
  const recipe = $derived(provisioning.catalog.find((r) => r.id === data.recipeId))
  const visual = $derived(
    isTarget ? TARGET_VISUAL : recipeVisual(data.recipeId ?? '', recipe?.category ?? 'actions')
  )
  const status = $derived(workflows.statuses[id] ?? 'idle')
  const problem = $derived(isTarget ? undefined : workflows.problems[id])
  const subtitle = $derived(
    isTarget
      ? data.limit
        ? `${targetText(data.limit)} · ${t('{n} server', { n: targetHosts(data.limit).length })}`
        : targetText('')
      : recipe
        ? data.label !== recipe.label
          ? t(recipe.label)
          : t(CATEGORY_LABELS[recipe.category])
        : t('Resep tidak dikenal')
  )
</script>

<div
  class={[
    'group relative flex w-60 items-center gap-3 rounded-xl border bg-card px-3 py-3 shadow-card-hover transition-all',
    selected
      ? 'border-primary-400/80 ring-2 ring-primary-500/30'
      : 'border-input hover:border-white/15',
    status === 'running' && 'ring-2 ring-sky-400/50',
    problem && status === 'idle' && !selected && 'border-amber-500/60',
    status === 'failed' && 'border-red-500/70',
    status === 'success' && 'border-emerald-500/60'
  ]}
>
  {#if !isTarget}
    <Handle type="target" position={Position.Left} class="seasible-handle" />
  {/if}

  <div class={['flex size-10 shrink-0 items-center justify-center rounded-lg', visual.tile]}>
    <Icon name={visual.icon} size={20} />
  </div>

  <div class="min-w-0 flex-1">
    <p class="truncate text-[13px] font-semibold text-zinc-50">
      {t(data.label) || t('Tanpa nama')}
    </p>
    <p
      class={['truncate text-[11px]', problem ? 'text-amber-400' : 'text-zinc-500']}
      title={problem}
    >
      {problem ? t('Perlu diisi') : subtitle}
    </p>
  </div>

  {#if status === 'idle' && !workflows.locked && !workflows.running}
    <!-- Hapus cepat: muncul saat node disorot atau dipilih. Undo (Ctrl+Z) bisa mengembalikannya. -->
    <button
      type="button"
      aria-label={t('Hapus langkah')}
      title={t('Hapus ({keys} untuk batal)', { keys: keys('Ctrl+Z') })}
      class={[
        'nodrag nopan absolute -top-2.5 -right-2.5 z-10 flex size-5 items-center justify-center rounded-full border border-red-500/40 bg-card text-red-400 shadow-popover transition-[opacity,background-color,color]',
        'hover:border-red-500/60 hover:bg-red-500 hover:text-solid-white',
        selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
      ]}
      onpointerdown={(e) => e.stopPropagation()}
      onclick={(e) => {
        e.stopPropagation()
        workflows.removeNode(id)
      }}
    >
      <Icon name="x" size={11} />
    </button>
  {/if}

  {#if status !== 'idle'}
    <div
      class={[
        'absolute -top-2.5 -right-2.5 flex size-6 items-center justify-center rounded-full border-2 border-base',
        status === 'running' && 'bg-sky-500 text-solid-white',
        status === 'success' && 'bg-emerald-500 text-solid-white',
        status === 'failed' && 'bg-red-500 text-solid-white',
        status === 'skipped' && 'bg-zinc-600 text-zinc-200'
      ]}
      title={status}
    >
      {#if status === 'running'}
        <Spinner size={12} />
      {:else if status === 'success'}
        <Icon name="check" size={12} />
      {:else if status === 'failed'}
        <Icon name="x" size={12} />
      {:else}
        <span class="text-[10px] leading-none font-bold">–</span>
      {/if}
    </div>
  {/if}

  {#if isTarget}
    <span
      class="absolute -top-2 left-3 rounded-full bg-primary-500 px-1.5 py-px text-[9px] font-bold tracking-wider text-on-primary uppercase"
    >
      {t('Mulai')}
    </span>
  {/if}

  <Handle type="source" position={Position.Right} class="seasible-handle" />
</div>

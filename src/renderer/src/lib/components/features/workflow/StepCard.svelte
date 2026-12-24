<script lang="ts">
  import { slide } from 'svelte/transition'
  import { tk } from '@shared/i18n'
  import { t } from '../../../i18n/index.svelte'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import { workflows, type FlowNode } from '../../../stores/workflows.svelte'
  import { recipeVisual } from '../../../utils/recipe-visuals'
  import { stepSummary } from '../../../utils/step-summary'
  import type { NodeRunStatus } from '../../../utils/workflow-tracker'
  import { Badge, Button, DropdownMenu, Icon, Spinner, type MenuItem } from '../../ui'
  import StepForm from './StepForm.svelte'

  interface Props {
    node: FlowNode
    /** Urutan dijalankan, mulai dari 1. */
    order?: number
    /** `undefined` berarti langkah tidak bisa dipindah ke arah itu. */
    onup?: () => void
    ondown?: () => void
    oninsert?: () => void
    onduplicate?: () => void
    /** Alur yang bisa dimasuki, untuk langkah yang belum tersambung ke alur mana pun. */
    attach?: { label: string; onselect: () => void }[]
    onremove: () => void
  }

  let { node, order, onup, ondown, oninsert, onduplicate, attach = [], onremove }: Props = $props()

  const recipe = $derived(provisioning.catalog.find((r) => r.id === node.data.recipeId))
  const visual = $derived(recipeVisual(node.data.recipeId ?? '', recipe?.category ?? 'actions'))
  const expanded = $derived(workflows.selectedId === node.id)
  const problem = $derived(workflows.problems[node.id])
  const status = $derived(workflows.statuses[node.id] ?? 'idle')

  const STATUS: Record<NodeRunStatus, { label: string; class: string }> = {
    idle: { label: '', class: 'bg-white/[0.06] text-zinc-300' },
    running: { label: tk('Berjalan'), class: 'bg-sky-500 text-solid-white' },
    success: { label: tk('Sukses'), class: 'bg-emerald-500 text-solid-white' },
    failed: { label: tk('Gagal'), class: 'bg-red-500 text-solid-white' },
    skipped: { label: tk('Dilewati'), class: 'bg-zinc-600 text-zinc-200' }
  }

  const menu = $derived.by((): MenuItem[] => [
    ...(oninsert
      ? [{ label: t('Sisipkan langkah di bawahnya'), icon: 'plus' as const, onselect: oninsert }]
      : []),
    ...(onduplicate
      ? [{ label: t('Gandakan'), icon: 'copy' as const, onselect: onduplicate }]
      : []),
    { label: t('Hapus langkah'), icon: 'trash', danger: true, onselect: onremove }
  ])

  let card = $state<HTMLElement | null>(null)
  // Langkah yang baru ditambah atau diminta dilengkapi digulir sampai terlihat.
  $effect(() => {
    if (!expanded) return
    void workflows.revealRequest
    const timer = setTimeout(
      () => card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
      180
    )
    return () => clearTimeout(timer)
  })
</script>

<li
  bind:this={card}
  class={[
    'scroll-my-4 rounded-lg border bg-card transition-colors',
    status === 'failed'
      ? 'border-red-500/60'
      : status === 'running'
        ? 'border-sky-500/60'
        : problem
          ? 'border-amber-500/50'
          : expanded
            ? 'border-primary-500/50'
            : 'border-border hover:border-white/15'
  ]}
>
  <div class="flex items-center gap-1 pr-2">
    <button
      type="button"
      class="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-2.5 pl-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      aria-expanded={expanded}
      onclick={() => workflows.select(expanded ? null : node.id)}
    >
      <span
        class={[
          'flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums',
          STATUS[status].class
        ]}
        title={STATUS[status].label ? t(STATUS[status].label) : undefined}
      >
        {#if status === 'running'}
          <Spinner size={12} />
        {:else if status === 'success'}
          <Icon name="check" size={12} />
        {:else if status === 'failed'}
          <Icon name="x" size={12} />
        {:else}
          {order ?? '–'}
        {/if}
      </span>
      <span class={['flex size-8 shrink-0 items-center justify-center rounded-md', visual.tile]}>
        <Icon name={visual.icon} size={16} />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-[13px] font-medium text-zinc-100">
          {t(node.data.label) || t('Tanpa nama')}
        </span>
        <span class={['block truncate text-xs', problem ? 'text-amber-400' : 'text-zinc-500']}>
          {problem ?? (recipe ? stepSummary(recipe, node.data.options) : t('Resep tidak dikenal'))}
        </span>
      </span>
      {#if problem}
        <Badge tone="warning">{t('Perlu diisi')}</Badge>
      {/if}
      <Icon
        name="chevronDown"
        size={14}
        class={['shrink-0 text-zinc-500 transition-transform', expanded && 'rotate-180']}
      />
    </button>
    {#if attach.length === 1}
      <Button size="sm" onclick={attach[0].onselect}>{t('Masukkan ke alur')}</Button>
    {:else if attach.length}
      <DropdownMenu items={attach}>
        {#snippet trigger(props)}
          <Button {...props} size="sm">{t('Masukkan ke alur')}</Button>
        {/snippet}
      </DropdownMenu>
    {/if}
    {#if onup || ondown}
      <Button
        size="icon-sm"
        variant="ghost"
        icon="arrowUp"
        tooltip={t('Naikkan')}
        disabled={!onup}
        onclick={() => onup?.()}
      />
      <Button
        size="icon-sm"
        variant="ghost"
        icon="arrowDown"
        tooltip={t('Turunkan')}
        disabled={!ondown}
        onclick={() => ondown?.()}
      />
    {/if}
    <DropdownMenu items={menu}>
      {#snippet trigger(props)}
        <Button
          {...props}
          size="icon-sm"
          variant="ghost"
          icon="more"
          aria-label={t('Menu langkah {name}', { name: t(node.data.label) })}
        />
      {/snippet}
    </DropdownMenu>
  </div>

  {#if expanded}
    <div
      class="flex flex-col gap-4 border-t border-border px-4 py-4"
      transition:slide={{ duration: 160 }}
    >
      {#if recipe}<p class="text-xs leading-relaxed text-zinc-500">{t(recipe.description)}</p>{/if}
      <StepForm {node} />
    </div>
  {/if}
</li>

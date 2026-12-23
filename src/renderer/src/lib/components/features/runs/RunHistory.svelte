<script lang="ts">
  import type { RunSummary } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { formatDateTime, formatDuration } from '../../../utils/format'
  import { EmptyState, ListItem } from '../../ui'
  import RunStatusBadge from './RunStatusBadge.svelte'

  interface Props {
    items: RunSummary[]
    selectedId?: string | null
    onselect?: (run: RunSummary) => void
  }

  let { items, selectedId = null, onselect }: Props = $props()
</script>

{#if items.length === 0}
  <EmptyState
    icon="terminal"
    title={t('Belum ada run')}
    description={t('Riwayat run akan muncul di sini.')}
  />
{:else}
  <ul class="flex flex-col">
    {#each items as run (run.id)}
      <li>
        <ListItem
          variant="divided"
          selected={selectedId === run.id}
          onclick={() => onselect?.(run)}
        >
          <span class="flex items-center justify-between gap-2">
            <span
              class="truncate font-mono text-xs text-zinc-100"
              title={run.label ?? run.playbook}
            >
              {run.label ?? run.playbook}
            </span>
            <RunStatusBadge status={run.status} />
          </span>
          <span class="flex items-center gap-2 text-[11px] text-zinc-500">
            <span>{formatDateTime(run.startedAt)}</span>
            <span>·</span>
            <span class="truncate">{run.limit || t('semua host')}</span>
            {#if run.finishedAt}
              <span>·</span>
              <span>{formatDuration(run.startedAt, run.finishedAt)}</span>
            {/if}
            {#if run.checkMode}<span class="text-amber-400">check</span>{/if}
          </span>
        </ListItem>
      </li>
    {/each}
  </ul>
{/if}

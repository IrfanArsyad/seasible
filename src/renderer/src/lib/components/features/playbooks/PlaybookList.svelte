<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import type { PlaybookMeta } from '@shared/types'
  import { formatBytes, formatDateTime } from '../../../utils/format'
  import { EmptyState, ListItem } from '../../ui'

  interface Props {
    items: PlaybookMeta[]
    selected: string | null
    onselect: (name: string) => void
  }

  let { items, selected, onselect }: Props = $props()
</script>

{#if items.length === 0}
  <EmptyState icon="file" title={t('Belum ada playbook')} />
{:else}
  <ul class="flex flex-col p-2">
    {#each items as item (item.name)}
      <li>
        <ListItem icon="file" selected={selected === item.name} onclick={() => onselect(item.name)}>
          <span class="truncate font-mono text-xs">{item.name}</span>
          <span class="text-[11px] text-zinc-500">
            {formatBytes(item.size)} · {formatDateTime(item.updatedAt)}
          </span>
        </ListItem>
      </li>
    {/each}
  </ul>
{/if}

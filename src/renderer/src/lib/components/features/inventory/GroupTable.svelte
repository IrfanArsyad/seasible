<script lang="ts">
  import type { Group } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { Button, DataTable, EmptyState, type Column } from '../../ui'

  interface Props {
    groups: Group[]
    onedit: (group: Group) => void
    ondelete: (group: Group) => void
    oncreate: () => void
  }

  let { groups, onedit, ondelete, oncreate }: Props = $props()

  const columns: Column[] = $derived([
    { key: 'name', label: t('Nama') },
    { key: 'description', label: t('Deskripsi') },
    { key: 'members', label: t('Host'), class: 'w-20' },
    { key: 'vars', label: t('Variabel'), class: 'w-24' },
    { key: 'actions', label: '', class: 'w-24 text-right' }
  ])

  const memberCount = (id: string): number =>
    inventory.hosts.filter((h) => h.groupIds.includes(id)).length
</script>

<DataTable rows={groups} {columns} rowKey={(g) => g.id}>
  {#snippet cell(group, column)}
    {#if column.key === 'name'}
      <span class="font-mono text-xs font-medium text-zinc-100">{group.name}</span>
    {:else if column.key === 'description'}
      <span class="text-zinc-400">{group.description || '-'}</span>
    {:else if column.key === 'members'}
      <span class="text-zinc-300">{memberCount(group.id)}</span>
    {:else if column.key === 'vars'}
      <span class="text-zinc-400">{Object.keys(group.vars).length}</span>
    {:else if column.key === 'actions'}
      <div class="flex justify-end gap-1">
        <Button
          size="icon-sm"
          variant="ghost"
          icon="pencil"
          tooltip={t('Edit')}
          onclick={() => onedit(group)}
        />
        <Button
          size="icon-sm"
          variant="ghost"
          icon="trash"
          tooltip={t('Hapus')}
          class="hover:bg-red-500/10 hover:text-red-400"
          onclick={() => ondelete(group)}
        />
      </div>
    {/if}
  {/snippet}
  {#snippet empty()}
    <EmptyState
      icon="layers"
      title={t('Belum ada group')}
      description={t('Group memudahkan menjalankan playbook ke banyak server sekaligus.')}
    >
      {#snippet action()}
        <Button variant="primary" icon="plus" onclick={oncreate}>{t('Tambah group')}</Button>
      {/snippet}
    </EmptyState>
  {/snippet}
</DataTable>

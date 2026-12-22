<script lang="ts">
  import type { Host } from '@shared/types'
  import { dialogs } from '../../../stores/dialogs.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { attempt } from '../../../utils/action'
  import { Badge, Button, DataTable, EmptyState, Icon, Switch, type Column } from '../../ui'
  import AiActionsModal from '../ai/AiActionsModal.svelte'

  interface Props {
    hosts: Host[]
    onedit: (host: Host) => void
    ondelete: (host: Host) => void
    oncreate: () => void
  }

  let { hosts, onedit, ondelete, oncreate }: Props = $props()

  let historyOpen = $state(false)
  let historyHost = $state('')

  const columns: Column[] = [
    { key: 'status', label: 'Status', class: 'w-32' },
    { key: 'name', label: 'Nama' },
    { key: 'address', label: 'Alamat' },
    { key: 'user', label: 'User' },
    { key: 'groups', label: 'Group' },
    { key: 'actions', label: '', class: 'w-32 text-right' }
  ]
</script>

<DataTable rows={hosts} {columns} rowKey={(h) => h.id}>
  {#snippet cell(host, column)}
    {#if column.key === 'status'}
      <div class="flex items-center gap-2">
        <Switch
          label={host.disabled ? `Aktifkan ${host.name}` : `Nonaktifkan ${host.name}`}
          hideLabel
          checked={!host.disabled}
          onchange={(on) =>
            attempt(
              () => inventory.setHostDisabled(host.id, !on),
              on
                ? `${host.name} aktif lagi.`
                : `${host.name} dinonaktifkan. Seasible tidak akan menghubunginya.`
            )}
        />
        <span class={['text-xs', host.disabled ? 'text-zinc-500' : 'text-emerald-400']}>
          {host.disabled ? 'Nonaktif' : 'Aktif'}
        </span>
      </div>
    {:else if column.key === 'name'}
      <span class="inline-flex flex-wrap items-center gap-2">
        <span class={['font-medium', host.disabled ? 'text-zinc-500' : 'text-zinc-100']}>
          {host.name}
        </span>
        {#if host.keyLocked}
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-px text-[11px] font-medium text-amber-300 transition-colors outline-none hover:bg-amber-500/20 focus-visible:ring-2 focus-visible:ring-ring"
            title="Key host ini dikunci passphrase yang belum diisi"
            onclick={() => dialogs.editHost(host, 'passphrase')}
          >
            <Icon name="lock" size={11} />
            Isi passphrase
          </button>
        {/if}
      </span>
    {:else if column.key === 'address'}
      <span class="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-300">
        {host.address}:{host.port}
        {#if host.privateKeyPath}
          <span
            title={`Key: ${host.privateKeyPath}${host.hasPassphrase ? ' (passphrase tersimpan)' : ''}`}
            class="inline-flex items-center gap-0.5 text-primary-400"
          >
            <Icon name="key" size={12} />
            {#if host.hasPassphrase}<Icon name="lock" size={11} />{/if}
          </span>
        {/if}
        {#if host.authMethod === 'password' || host.authMethod === 'both'}
          <span
            title={host.hasPassword
              ? host.authMethod === 'both'
                ? 'Password SSH tersimpan, dipakai bila key ditolak'
                : 'Login dengan password SSH'
              : 'Password SSH belum diisi'}
            class={host.hasPassword ? 'text-sky-400' : 'text-amber-400'}
          >
            <Icon name="keyboard" size={12} />
          </span>
        {/if}
      </span>
    {:else if column.key === 'user'}
      <span class="text-zinc-400">{host.user || '-'}</span>
    {:else if column.key === 'groups'}
      <div class="flex flex-wrap gap-1">
        {#each host.groupIds as id (id)}
          <Badge>{inventory.groupName(id) ?? '?'}</Badge>
        {:else}
          <span class="text-xs text-zinc-500">-</span>
        {/each}
      </div>
    {:else if column.key === 'actions'}
      <div class="flex justify-end gap-1">
        <Button
          size="icon-sm"
          variant="ghost"
          icon="clock"
          tooltip="Riwayat aksi AI"
          onclick={() => {
            historyHost = host.name
            historyOpen = true
          }}
        />
        <Button
          size="icon-sm"
          variant="ghost"
          icon="pencil"
          tooltip="Edit"
          onclick={() => onedit(host)}
        />
        <Button
          size="icon-sm"
          variant="ghost"
          icon="trash"
          tooltip="Hapus"
          class="hover:bg-red-500/10 hover:text-red-400"
          onclick={() => ondelete(host)}
        />
      </div>
    {/if}
  {/snippet}
  {#snippet empty()}
    <EmptyState
      icon="server"
      title="Belum ada host"
      description="Tambahkan server yang ingin dikelola."
    >
      {#snippet action()}
        <Button variant="primary" icon="plus" onclick={oncreate}>Tambah host</Button>
      {/snippet}
    </EmptyState>
  {/snippet}
</DataTable>

<AiActionsModal bind:open={historyOpen} host={historyHost} />

<script lang="ts">
  import type { Host } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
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

  const columns: Column[] = $derived([
    { key: 'status', label: t('Status'), class: 'w-32' },
    { key: 'name', label: t('Nama') },
    { key: 'address', label: t('Alamat') },
    { key: 'user', label: t('User') },
    { key: 'groups', label: t('Group') },
    { key: 'actions', label: '', class: 'w-32 text-right' }
  ])
</script>

<DataTable rows={hosts} {columns} rowKey={(h) => h.id}>
  {#snippet cell(host, column)}
    {#if column.key === 'status'}
      <div class="flex items-center gap-2">
        <Switch
          label={host.disabled
            ? t('Aktifkan {name}', { name: host.name })
            : t('Nonaktifkan {name}', { name: host.name })}
          hideLabel
          checked={!host.disabled}
          onchange={(on) =>
            attempt(
              () => inventory.setHostDisabled(host.id, !on),
              on
                ? t('{name} aktif lagi.', { name: host.name })
                : t('{name} dinonaktifkan. Seasible tidak akan menghubunginya.', {
                    name: host.name
                  })
            )}
        />
        <span class={['text-xs', host.disabled ? 'text-zinc-500' : 'text-emerald-400']}>
          {host.disabled ? t('Nonaktif') : t('Aktif')}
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
            title={t('Key host ini dikunci passphrase yang belum diisi')}
            onclick={() => dialogs.editHost(host, 'passphrase')}
          >
            <Icon name="lock" size={11} />
            {t('Isi passphrase')}
          </button>
        {/if}
      </span>
    {:else if column.key === 'address'}
      <span class="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-300">
        {host.address}:{host.port}
        {#if host.privateKeyPath}
          <span
            title={host.hasPassphrase
              ? t('Key: {path} (passphrase tersimpan)', { path: host.privateKeyPath })
              : t('Key: {path}', { path: host.privateKeyPath })}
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
                ? t('Password SSH tersimpan, dipakai bila key ditolak')
                : t('Login dengan password SSH')
              : t('Password SSH belum diisi')}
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
          tooltip={t('Riwayat aksi AI')}
          onclick={() => {
            historyHost = host.name
            historyOpen = true
          }}
        />
        <Button
          size="icon-sm"
          variant="ghost"
          icon="pencil"
          tooltip={t('Edit')}
          onclick={() => onedit(host)}
        />
        <Button
          size="icon-sm"
          variant="ghost"
          icon="trash"
          tooltip={t('Hapus')}
          class="hover:bg-red-500/10 hover:text-red-400"
          onclick={() => ondelete(host)}
        />
      </div>
    {/if}
  {/snippet}
  {#snippet empty()}
    <EmptyState
      icon="server"
      title={t('Belum ada host')}
      description={t('Tambahkan server yang ingin dikelola.')}
    >
      {#snippet action()}
        <Button variant="primary" icon="plus" onclick={oncreate}>{t('Tambah host')}</Button>
      {/snippet}
    </EmptyState>
  {/snippet}
</DataTable>

<AiActionsModal bind:open={historyOpen} host={historyHost} />

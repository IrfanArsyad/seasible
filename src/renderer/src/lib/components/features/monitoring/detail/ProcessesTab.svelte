<script lang="ts">
  import type { InspectProcess } from '@shared/types'
  import { t } from '../../../../i18n/index.svelte'
  import { api } from '../../../../api/client'
  import { confirmDialog } from '../../../../stores/confirm.svelte'
  import { formatKb } from '../../../../utils/format'
  import { DataTable, EmptyState, Input, Select, type Column } from '../../../ui'
  import RowMenu from './RowMenu.svelte'
  import SectionFrame from './SectionFrame.svelte'
  import type { HostInspector } from './inspect.svelte'
  import { matches, sortBy } from './tabs'

  let { inspector }: { inspector: HostInspector } = $props()

  let query = $state('')
  let sort = $state<'cpu' | 'memory' | 'pid' | 'user'>('cpu')
  let busy = $state<number | null>(null)

  const columns: Column[] = $derived([
    { key: 'pid', label: 'PID', class: 'w-16 text-zinc-500 tabular-nums' },
    { key: 'user', label: 'User', class: 'w-24' },
    { key: 'cpu', label: 'CPU', class: 'w-16 text-right tabular-nums' },
    { key: 'memory', label: 'RAM', class: 'w-28 text-right tabular-nums' },
    { key: 'elapsed', label: t('Berjalan'), class: 'w-24 text-zinc-400 tabular-nums' },
    { key: 'command', label: t('Perintah'), class: 'w-full max-w-0' },
    { key: 'actions', label: '', class: 'w-10 text-right' }
  ])

  function rows(all: InspectProcess[]): InspectProcess[] {
    const list = all.filter((p) => matches(query, p.command, p.user, p.pid))
    return sortBy(list, sort, sort === 'cpu' || sort === 'memory')
  }

  async function stop(p: InspectProcess, force: boolean): Promise<void> {
    const ok = await confirmDialog.ask({
      title: force
        ? t('Paksa hentikan PID {pid}?', { pid: p.pid })
        : t('Hentikan PID {pid}?', { pid: p.pid }),
      message: force
        ? t(
            'Proses "{command}" langsung dimatikan (SIGKILL) tanpa sempat menyimpan data. Pakai bila "Hentikan" tidak berhasil.',
            { command: p.command.slice(0, 120) }
          )
        : t(
            'Proses "{command}" diminta berhenti (SIGTERM). Bila proses ini dijalankan oleh systemd, lebih baik hentikan service-nya.',
            { command: p.command.slice(0, 120) }
          ),
      confirmLabel: force ? t('Paksa hentikan') : t('Hentikan'),
      danger: true
    })
    if (!ok) return
    busy = p.pid
    await inspector.act(() => api.monitoring.processAction(inspector.hostId, p.pid, force), {
      reload: 'processes'
    })
    busy = null
  }
</script>

<SectionFrame {inspector} section="processes">
  {#snippet toolbar(data)}
    <Input
      icon="search"
      placeholder={t('Cari perintah, user, atau PID')}
      bind:value={query}
      class="w-64"
      aria-label={t('Cari proses')}
    />
    <Select
      aria-label={t('Urutkan')}
      bind:value={sort}
      triggerClass="w-36"
      options={[
        { value: 'cpu', label: t('CPU tertinggi') },
        { value: 'memory', label: t('RAM tertinggi') },
        { value: 'pid', label: 'PID' },
        { value: 'user', label: 'User' }
      ]}
    />
    <span class="text-[11px] text-zinc-500">
      {t('{n} proses', { n: data.processes?.length ?? 0 })}
    </span>
  {/snippet}
  {#snippet children(data)}
    {@const list = rows(data.processes ?? [])}
    <div class="overflow-hidden rounded-lg border border-border">
      <DataTable dense rows={list} {columns} rowKey={(p) => String(p.pid)}>
        {#snippet cell(p, column)}
          {#if column.key === 'pid'}
            {p.pid}
          {:else if column.key === 'user'}
            <span class={p.user === 'root' ? 'text-amber-300' : 'text-zinc-300'}>{p.user}</span>
          {:else if column.key === 'cpu'}
            <span class={p.cpu >= 50 ? 'text-red-400' : p.cpu >= 10 ? 'text-amber-300' : ''}>
              {p.cpu.toFixed(1)}%
            </span>
          {:else if column.key === 'memory'}
            <span class="text-zinc-200">{p.memory.toFixed(1)}%</span>
            <span class="ml-1 text-[11px] text-zinc-500">{formatKb(p.rssKb)}</span>
          {:else if column.key === 'elapsed'}
            {p.elapsed}
          {:else if column.key === 'command'}
            <span class="block truncate font-mono text-xs text-zinc-200" title={p.command}>
              {p.command}
            </span>
          {:else}
            <RowMenu
              label={t('Aksi untuk PID {pid}', { pid: p.pid })}
              busy={busy === p.pid}
              items={[
                { heading: `PID ${p.pid}` },
                {
                  label: t('Salin perintah'),
                  icon: 'copy',
                  onselect: () => navigator.clipboard.writeText(p.command)
                },
                { separator: true },
                { label: t('Hentikan (TERM)'), icon: 'stop', onselect: () => stop(p, false) },
                {
                  label: t('Paksa hentikan (KILL)'),
                  icon: 'x',
                  danger: true,
                  onselect: () => stop(p, true)
                }
              ]}
            />
          {/if}
        {/snippet}
        {#snippet empty()}
          <EmptyState compact icon="search" title={t('Tidak ada proses yang cocok')} />
        {/snippet}
      </DataTable>
    </div>
    <p class="text-[11px] text-zinc-600">
      {t(
        'CPU diukur sesaat (top, 0,5 detik). Nilai di atas 100% berarti memakai lebih dari satu core.'
      )}
    </p>
  {/snippet}
</SectionFrame>

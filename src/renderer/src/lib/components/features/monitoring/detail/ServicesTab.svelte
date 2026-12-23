<script lang="ts">
  import type { InspectService, ServiceAction } from '@shared/types'
  import { t } from '../../../../i18n/index.svelte'
  import { api } from '../../../../api/client'
  import { confirmDialog } from '../../../../stores/confirm.svelte'
  import { monitoring } from '../../../../stores/monitoring.svelte'
  import { Badge, DataTable, EmptyState, Input, type Column, type MenuItem } from '../../../ui'
  import ActionOutput from './ActionOutput.svelte'
  import FilterChips from './FilterChips.svelte'
  import RowMenu from './RowMenu.svelte'
  import SectionFrame from './SectionFrame.svelte'
  import type { HostInspector } from './inspect.svelte'
  import { matches } from './tabs'

  type Filter = 'all' | 'running' | 'failed' | 'stopped'

  let { inspector, initial = 'all' }: { inspector: HostInspector; initial?: Filter } = $props()

  // svelte-ignore state_referenced_locally
  let filter = $state<Filter>(initial)
  let query = $state('')
  let busy = $state<Record<string, ServiceAction | undefined>>({})

  const columns: Column[] = $derived([
    { key: 'unit', label: t('Service') },
    { key: 'description', label: t('Keterangan'), class: 'w-full max-w-0' },
    { key: 'enabled', label: t('Saat boot'), class: 'w-24' },
    { key: 'state', label: t('Status'), class: 'w-28' },
    { key: 'actions', label: '', class: 'w-10 text-right' }
  ])

  const isRunning = (s: InspectService): boolean => s.active === 'active'
  const isFailed = (s: InspectService): boolean => s.active === 'failed'

  function rows(all: InspectService[]): InspectService[] {
    return all.filter(
      (s) =>
        (filter === 'all' ||
          (filter === 'running' && isRunning(s)) ||
          (filter === 'failed' && isFailed(s)) ||
          (filter === 'stopped' && !isRunning(s) && !isFailed(s))) &&
        matches(query, s.unit, s.description)
    )
  }

  const RISKY = /^(ssh|sshd|networking|systemd-networkd|NetworkManager|dbus)\.service$/

  async function act(s: InspectService, action: ServiceAction): Promise<void> {
    if (action === 'stop' || (action === 'restart' && RISKY.test(s.unit))) {
      const ok = await confirmDialog.ask({
        title:
          action === 'stop'
            ? t('Hentikan {unit}?', { unit: s.unit })
            : t('Restart {unit}?', { unit: s.unit }),
        message: RISKY.test(s.unit)
          ? s.unit.startsWith('ssh')
            ? t(
                '{unit} dipakai untuk koneksi ke server ini. Bila gagal jalan lagi, Seasible bisa kehilangan akses ke SSH server.',
                { unit: s.unit }
              )
            : t(
                '{unit} dipakai untuk koneksi ke server ini. Bila gagal jalan lagi, Seasible bisa kehilangan akses ke jaringan server.',
                { unit: s.unit }
              )
          : t('{name} akan berhenti sampai dijalankan lagi atau server reboot.', {
              name: s.description || s.unit
            }),
        confirmLabel: action === 'stop' ? t('Hentikan') : t('Restart'),
        danger: true
      })
      if (!ok) return
    }
    busy = { ...busy, [s.unit]: action }
    await inspector.act(() => api.monitoring.serviceAction(inspector.hostId, s.unit, action), {
      reload: action === 'logs' ? undefined : 'services',
      quiet: action === 'logs'
    })
    busy = { ...busy, [s.unit]: undefined }
    if (action !== 'logs') monitoring.refresh()
  }

  function menu(s: InspectService): MenuItem[] {
    return [
      { heading: s.unit },
      { label: t('Lihat log'), icon: 'file', onselect: () => act(s, 'logs') },
      { separator: true },
      isRunning(s)
        ? { label: t('Restart'), icon: 'refresh', onselect: () => act(s, 'restart') }
        : { label: t('Jalankan'), icon: 'play', onselect: () => act(s, 'start') },
      ...(isRunning(s)
        ? [
            {
              label: t('Hentikan'),
              icon: 'stop' as const,
              danger: true,
              onselect: () => act(s, 'stop')
            }
          ]
        : []),
      ...(isFailed(s)
        ? [
            {
              label: t('Abaikan status gagal'),
              icon: 'eyeOff' as const,
              onselect: () => act(s, 'reset')
            }
          ]
        : [])
    ]
  }
</script>

<SectionFrame {inspector} section="services">
  {#snippet toolbar(data)}
    {@const all = data.services ?? []}
    <FilterChips
      bind:value={filter}
      options={[
        { id: 'all', label: t('Semua'), count: all.length },
        { id: 'running', label: t('Berjalan'), count: all.filter(isRunning).length },
        { id: 'failed', label: t('Gagal'), count: all.filter(isFailed).length, tone: 'danger' },
        {
          id: 'stopped',
          label: t('Mati'),
          count: all.filter((s) => !isRunning(s) && !isFailed(s)).length
        }
      ]}
    />
    <Input
      icon="search"
      placeholder={t('Cari service')}
      bind:value={query}
      class="w-52"
      aria-label={t('Cari service')}
    />
  {/snippet}
  {#snippet children(data)}
    {#if inspector.result}
      <ActionOutput result={inspector.result} onclose={() => (inspector.result = null)} />
    {/if}
    <div class="overflow-hidden rounded-lg border border-border">
      <DataTable dense rows={rows(data.services ?? [])} {columns} rowKey={(s) => s.unit}>
        {#snippet cell(s, column)}
          {#if column.key === 'unit'}
            <span class="flex items-center gap-2">
              <span
                class={[
                  'size-1.5 shrink-0 rounded-full',
                  isFailed(s) ? 'bg-red-500' : isRunning(s) ? 'bg-emerald-400' : 'bg-zinc-600'
                ]}
              ></span>
              <span class="truncate font-mono text-xs text-zinc-100">
                {s.unit.replace(/\.service$/, '')}
              </span>
            </span>
          {:else if column.key === 'description'}
            <span class="block truncate text-zinc-400" title={s.description}>
              {s.description}
            </span>
          {:else if column.key === 'enabled'}
            <span class={['text-xs', s.enabled === 'enabled' ? 'text-zinc-300' : 'text-zinc-500']}>
              {s.enabled || '–'}
            </span>
          {:else if column.key === 'state'}
            <Badge tone={isFailed(s) ? 'danger' : isRunning(s) ? 'success' : 'neutral'}>
              {s.sub}
            </Badge>
          {:else}
            <RowMenu
              label={t('Aksi untuk {name}', { name: s.unit })}
              busy={Boolean(busy[s.unit])}
              items={menu(s)}
            />
          {/if}
        {/snippet}
        {#snippet empty()}
          <EmptyState
            compact
            icon={filter === 'failed' ? 'check' : 'search'}
            title={filter === 'failed'
              ? t('Tidak ada service yang gagal')
              : t('Tidak ada service yang cocok')}
          />
        {/snippet}
      </DataTable>
    </div>
  {/snippet}
</SectionFrame>

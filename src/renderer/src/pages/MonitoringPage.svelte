<script lang="ts">
  import { tk } from '@shared/i18n'
  import { i18n, t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import HostDetailSheet from '../lib/components/features/monitoring/HostDetailSheet.svelte'
  import HostMonitorCard from '../lib/components/features/monitoring/HostMonitorCard.svelte'
  import type { DetailTab } from '../lib/components/features/monitoring/detail/tabs'
  import ServerAlerts from '../lib/components/features/monitoring/ServerAlerts.svelte'
  import {
    Button,
    EmptyState,
    Input,
    Select,
    StatCard,
    Tabs,
    type TabItem
  } from '../lib/components/ui'
  import type { Host, HostMetrics } from '@shared/types'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { metricsLine, providePageContext } from '../lib/stores/page-context.svelte'
  import {
    fullestDisk,
    INTERVAL_OPTIONS,
    memoryPercent,
    monitoring,
    needsAttention
  } from '../lib/stores/monitoring.svelte'
  import { router } from '../lib/stores/router.svelte'
  import { terminals } from '../lib/stores/terminal.svelte'
  import { attempt } from '../lib/utils/action'

  type Filter = 'all' | 'online' | 'attention' | 'down'
  type Sort = 'name' | 'cpu' | 'ram' | 'disk' | 'problem'

  let group = $state('all')
  let filter = $state<Filter>('all')
  let query = $state('')
  let sort = $state<Sort>('problem')
  let openHostId = $state<string | null>(null)
  let openFocus = $state<DetailTab | undefined>(undefined)

  providePageContext('monitoring', () => {
    const host = openHostId ? inventory.hosts.find((h) => h.id === openHostId) : null
    return [
      `Filter: group ${group}, status ${filter}${query ? `, cari "${query}"` : ''}`,
      host
        ? `Detail server yang sedang dibuka: ${host.name}. ${metricsLine(host.name, monitoring.metrics.get(host.id))}`
        : ''
    ]
  })

  const SORT_OPTIONS: { value: Sort; label: string }[] = [
    { value: 'problem', label: tk('Bermasalah dulu') },
    { value: 'name', label: tk('Nama') },
    { value: 'cpu', label: tk('CPU tertinggi') },
    { value: 'ram', label: tk('RAM tertinggi') },
    { value: 'disk', label: tk('Disk terpenuh') }
  ]
  const sortOptions = $derived(SORT_OPTIONS.map((o) => ({ ...o, label: t(o.label) })))
  const intervalOptions = $derived(INTERVAL_OPTIONS.map((o) => ({ ...o, label: t(o.label) })))

  /** Host aktif di group terpilih; dasar polling dan angka ringkasan. */
  const inGroup = $derived(
    group === 'all'
      ? inventory.activeHosts
      : inventory.activeHosts.filter((h) => h.groupIds.includes(group))
  )
  const disabledHosts = $derived(inventory.hosts.filter((h) => h.disabled))

  onMount(() => {
    void attempt(() => inventory.load())
    return monitoring.subscribe(() => inGroup.map((h) => h.id))
  })

  const tabs = $derived<TabItem<string>[]>([
    { id: 'all', label: t('Semua'), count: inventory.activeHosts.length },
    ...inventory.groups.map((g) => ({
      id: g.id,
      label: g.name,
      count: inventory.activeHosts.filter((h) => h.groupIds.includes(g.id)).length
    }))
  ])

  const metricsOf = (h: Host): HostMetrics | undefined => monitoring.metrics.get(h.id)
  const results = $derived(inGroup.map(metricsOf).filter((m) => m !== undefined))
  const onlineCount = $derived(results.filter((m) => m.status === 'online').length)
  const downCount = $derived(results.filter((m) => m.status !== 'online').length)
  const attention = $derived(results.filter(needsAttention).length)

  function matches(h: Host): boolean {
    const m = metricsOf(h)
    if (filter === 'online' && m?.status !== 'online') return false
    if (filter === 'attention' && !(m && needsAttention(m))) return false
    if (filter === 'down' && (!m || m.status === 'online')) return false
    const q = query.trim().toLowerCase()
    return !q || h.name.toLowerCase().includes(q) || h.address.toLowerCase().includes(q)
  }

  /** Skor urut: makin besar makin atas. */
  function score(h: Host): number {
    const m = metricsOf(h)
    if (sort === 'cpu') return m?.cpuPercent ?? -1
    if (sort === 'ram') return (m && memoryPercent(m)) ?? -1
    if (sort === 'disk') return (m && fullestDisk(m)?.percent) ?? -1
    if (!m) return 1
    return m.status !== 'online' ? 3 : needsAttention(m) ? 2 : 0
  }

  const visible = $derived(
    inGroup
      .filter(matches)
      .sort((a, b) =>
        sort === 'name'
          ? a.name.localeCompare(b.name)
          : score(b) - score(a) || a.name.localeCompare(b.name)
      )
  )

  const toggle = (next: Filter): void => {
    filter = filter === next ? 'all' : next
  }

  const updated = $derived(
    monitoring.lastUpdated
      ? new Date(monitoring.lastUpdated).toLocaleTimeString(i18n.tag, {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      : null
  )
  const openHost = $derived(inventory.hosts.find((h) => h.id === openHostId) ?? null)

  function open(host: Host, focus?: DetailTab): void {
    openFocus = focus
    openHostId = host.id
  }

  async function openTerminal(host: Host): Promise<void> {
    router.go('terminal')
    await attempt(() => terminals.open(host.id))
  }
</script>

<Page
  title={t('Monitoring')}
  description={t('Kondisi server langsung lewat SSH dari komputer ini, tanpa Ansible.')}
>
  {#snippet actions()}
    <Select
      aria-label={t('Interval pembaruan')}
      options={intervalOptions}
      value={String(monitoring.interval)}
      onchange={(value) => monitoring.setInterval(Number(value))}
      triggerClass="w-40"
    />
    <Button
      icon={monitoring.paused ? 'play' : 'stop'}
      tooltip={monitoring.paused ? t('Lanjutkan pembaruan otomatis') : t('Jeda pembaruan otomatis')}
      onclick={() => monitoring.togglePause()}
    >
      {monitoring.paused ? t('Lanjut') : t('Jeda')}
    </Button>
    <Button
      variant="primary"
      icon="refresh"
      loading={monitoring.loading}
      disabled={!inGroup.length}
      onclick={() => monitoring.refresh()}
    >
      {t('Perbarui')}
    </Button>
  {/snippet}

  {#if inventory.hosts.length === 0}
    <EmptyState
      icon="activity"
      title={t('Belum ada host untuk dipantau')}
      description={t(
        'Tambah host atau import dari SSH config. Monitoring memakai user dan private key yang sama dengan host di Inventory.'
      )}
    >
      {#snippet action()}
        <Button variant="primary" icon="server" onclick={() => router.go('inventory')}>
          {t('Buka Inventory')}
        </Button>
      {/snippet}
    </EmptyState>
  {:else}
    <ServerAlerts />
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard
        label={t('Online')}
        value={`${onlineCount}/${inGroup.length}`}
        icon="activity"
        tone="emerald"
        hint={updated ? t('Diperbarui {time}', { time: updated }) : t('Menghubungkan…')}
        active={filter === 'online'}
        onclick={() => toggle('online')}
      />
      <StatCard
        label={t('Perlu perhatian')}
        value={attention}
        icon="alert"
        tone="amber"
        hint={t('Disk/RAM ≥ 90%, service gagal')}
        active={filter === 'attention'}
        onclick={() => toggle('attention')}
      />
      <StatCard
        label={t('Offline / error')}
        value={downCount}
        icon="power"
        tone="red"
        hint={t('Tidak bisa diambil datanya')}
        active={filter === 'down'}
        onclick={() => toggle('down')}
      />
      <StatCard
        label={t('Nonaktif')}
        value={disabledHosts.length}
        icon="eyeOff"
        tone="neutral"
        hint={t('Tidak dipantau')}
        onclick={disabledHosts.length ? () => router.go('inventory') : undefined}
      />
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if inventory.groups.length}
        <Tabs {tabs} bind:active={group} />
      {/if}
      <Input
        icon="search"
        placeholder={t('Cari nama atau IP')}
        bind:value={query}
        class="w-full max-w-64 min-w-40 flex-1"
      />
      <Select
        aria-label={t('Urutkan')}
        options={sortOptions}
        bind:value={sort}
        triggerClass="w-44"
      />
      {#if filter !== 'all'}
        <Button size="sm" variant="ghost" icon="x" onclick={() => (filter = 'all')}>
          {t('Hapus filter')}
        </Button>
      {/if}
    </div>

    <div class="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
      {#each visible as host (host.id)}
        <HostMonitorCard
          {host}
          metrics={monitoring.metrics.get(host.id)}
          history={monitoring.history.get(host.id)}
          onopen={(focus) => open(host, focus)}
          onterminal={() => openTerminal(host)}
        />
      {:else}
        <p class="col-span-full py-8 text-center text-sm text-zinc-500">
          {inGroup.length
            ? t('Tidak ada host yang cocok dengan filter.')
            : t('Group ini belum punya host aktif.')}
        </p>
      {/each}
    </div>

    {#if disabledHosts.length}
      <div class="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <span>{t('Nonaktif, tidak dipantau:')}</span>
        {#each disabledHosts as host (host.id)}
          <span
            class="inline-flex items-center gap-1.5 rounded-full border border-border py-0.5 pr-1 pl-2.5 text-zinc-400"
          >
            {host.name}
            <button
              type="button"
              class="rounded-full px-1.5 py-px text-[11px] font-medium text-primary-400 hover:bg-primary-500/15"
              onclick={() =>
                attempt(
                  () => inventory.setHostDisabled(host.id, false),
                  t('{name} aktif lagi.', { name: host.name })
                )}
            >
              {t('Aktifkan')}
            </button>
          </span>
        {/each}
      </div>
    {/if}

    <p class="text-xs leading-relaxed text-zinc-500">
      {t(
        'Pemantauan hanya membaca /proc dan perintah standar; server baru berubah bila Anda menjalankan aksi atau perbaikan. Koneksi memakai user dan private key host (atau ssh-agent dan key default), dan fingerprint server dicek terhadap ~/.ssh/known_hosts.'
      )}
    </p>
  {/if}
</Page>

{#if openHost}
  <HostDetailSheet host={openHost} focus={openFocus} onclose={() => (openHostId = null)} />
{/if}

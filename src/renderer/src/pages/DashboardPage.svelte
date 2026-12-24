<script lang="ts">
  import { tk } from '@shared/i18n'
  import { t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import ConnectionTestPanel from '../lib/components/features/settings/ConnectionTestPanel.svelte'
  import ServerStatusPanel from '../lib/components/features/monitoring/ServerStatusPanel.svelte'
  import RunHistory from '../lib/components/features/runs/RunHistory.svelte'
  import SetupGuide from '../lib/components/features/setup/SetupGuide.svelte'
  import { Button, Card, Icon, StatCard, type IconName } from '../lib/components/ui'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { playbooks } from '../lib/stores/playbooks.svelte'
  import { router, type PageId } from '../lib/stores/router.svelte'
  import { runs } from '../lib/stores/runs.svelte'
  import { settings } from '../lib/stores/settings.svelte'
  import { workflows } from '../lib/stores/workflows.svelte'
  import { attempt } from '../lib/utils/action'
  import { HUE_TILE } from '../lib/utils/hues'

  onMount(() => {
    void attempt(() =>
      Promise.all([
        inventory.load(),
        playbooks.load(),
        runs.load(),
        settings.load(),
        workflows.loadList()
      ])
    )
  })

  const recent = $derived(runs.items.slice(0, 6))
  const successRate = $derived.by(() => {
    const done = runs.items.filter((r) => r.status === 'success' || r.status === 'failed')
    if (done.length === 0) return '-'
    return `${Math.round((done.filter((r) => r.status === 'success').length / done.length) * 100)}%`
  })

  interface QuickAction {
    icon: IconName
    title: string
    description: string
    tile: string
    page: PageId
    before?: () => void
  }

  const quickActions: QuickAction[] = [
    {
      icon: 'workflow',
      title: tk('Buat workflow'),
      description: tk('Susun langkah, pilih server, lalu jalankan.'),
      tile: HUE_TILE.mint,
      page: 'workflow',
      before: () => workflows.newWorkflow()
    },
    {
      icon: 'package',
      title: tk('Pasang paket'),
      description: tk('Nginx, Docker, VPN, database, firewall, dan lainnya.'),
      tile: HUE_TILE.orange,
      page: 'provisioning'
    },
    {
      icon: 'users',
      title: tk('User database'),
      description: tk('Buat user PostgreSQL atau MySQL.'),
      tile: HUE_TILE.amber,
      page: 'database'
    },
    {
      icon: 'server',
      title: tk('Kelola server'),
      description: tk('Tambah host atau import SSH config.'),
      tile: HUE_TILE.blue,
      page: 'inventory'
    }
  ]
</script>

<Page title={t('Dashboard')} description={t('Ringkasan server dan aktivitas Ansible.')}>
  {#snippet actions()}
    <Button icon="server" onclick={() => router.go('inventory')}>{t('Inventory')}</Button>
    <Button
      variant="primary"
      icon="workflow"
      onclick={() => {
        workflows.newWorkflow()
        router.go('workflow')
      }}
    >
      {t('Workflow baru')}
    </Button>
  {/snippet}

  <SetupGuide />

  <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
    <StatCard
      label={t('Host')}
      value={inventory.hosts.length}
      icon="server"
      tone="sky"
      hint={t('{n} group', { n: inventory.groups.length })}
      onclick={() => router.go('inventory')}
    />
    <StatCard
      label={t('Workflow')}
      value={workflows.list.length}
      icon="workflow"
      tone="primary"
      hint={t('{n} playbook', { n: playbooks.items.length })}
      onclick={() => router.go('workflow')}
    />
    <StatCard
      label={t('Run berjalan')}
      value={runs.activeCount}
      icon="terminal"
      tone="violet"
      hint={t('{n} di riwayat', { n: runs.items.length })}
      onclick={() => router.go('runs')}
    />
    <StatCard
      label={t('Tingkat sukses')}
      value={successRate}
      icon="check"
      tone="emerald"
      hint={t('Dari run yang selesai')}
    />
  </div>

  <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
    {#each quickActions as action, index (action.title)}
      <button
        type="button"
        style:animation-delay="{index * 40}ms"
        class="group flex min-w-0 items-start gap-3 rounded-xl border border-border bg-card p-4 text-left shadow-card transition-[border-color,box-shadow] duration-200 outline-none animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-backwards hover:border-white/15 hover:shadow-card-hover focus-visible:ring-[3px] focus-visible:ring-ring"
        onclick={() => {
          action.before?.()
          router.go(action.page)
        }}
      >
        <span class={['flex size-9 shrink-0 items-center justify-center rounded-lg', action.tile]}>
          <Icon name={action.icon} size={17} />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-medium text-zinc-100">{t(action.title)}</span>
          <span class="mt-0.5 line-clamp-2 block text-xs text-zinc-500">
            {t(action.description)}
          </span>
        </span>
        <Icon
          name="arrowRight"
          size={14}
          class="mt-0.5 shrink-0 text-zinc-600 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-primary-400"
        />
      </button>
    {/each}
  </div>

  <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <Card title={t('Run terbaru')} padded={false}>
      {#snippet actions()}
        <Button size="sm" variant="ghost" onclick={() => router.go('runs')}>
          {t('Lihat semua')}
        </Button>
      {/snippet}
      <RunHistory
        items={recent}
        onselect={(run) => {
          runs.selectedId = run.id
          router.go('runs')
        }}
      />
    </Card>

    <div class="flex min-w-0 flex-col gap-6">
      <ServerStatusPanel />
      <ConnectionTestPanel showSettingsLink />
    </div>
  </div>
</Page>

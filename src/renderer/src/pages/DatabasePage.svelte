<script lang="ts">
  import { i18n, t } from '../lib/i18n/index.svelte'
  import type { DbDatabase, DbEngine, DbOperation, DbUser } from '@shared/types'
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import ConnectionCard from '../lib/components/features/database/ConnectionCard.svelte'
  import CreateDatabaseModal from '../lib/components/features/database/CreateDatabaseModal.svelte'
  import CreateUserModal from '../lib/components/features/database/CreateUserModal.svelte'
  import DatabaseTable from '../lib/components/features/database/DatabaseTable.svelte'
  import GrantModal from '../lib/components/features/database/GrantModal.svelte'
  import PasswordModal from '../lib/components/features/database/PasswordModal.svelte'
  import PortModal from '../lib/components/features/database/PortModal.svelte'
  import TaskSheet from '../lib/components/features/database/TaskSheet.svelte'
  import UserTable from '../lib/components/features/database/UserTable.svelte'
  import TargetSelect from '../lib/components/features/inventory/TargetSelect.svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import {
    Alert,
    Badge,
    Button,
    Card,
    EmptyState,
    Icon,
    Skeleton,
    Tabs,
    type TabItem
  } from '../lib/components/ui'
  import { confirmDialog } from '../lib/stores/confirm.svelte'
  import {
    database,
    describeOperation,
    ENGINE_INSTALL_LABELS,
    ENGINE_LABELS
  } from '../lib/stores/database.svelte'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { router } from '../lib/stores/router.svelte'
  import { runs } from '../lib/stores/runs.svelte'
  import { toast } from '../lib/stores/toast.svelte'
  import { attempt } from '../lib/utils/action'

  let createUserOpen = $state(false)
  let createDbOpen = $state(false)
  let grantOpen = $state(false)
  let passwordOpen = $state(false)
  let portOpen = $state(false)
  let sheetOpen = $state(false)
  let grantPreset = $state({ user: '', database: '' })
  let passwordUser = $state<DbUser | null>(null)

  onMount(() => {
    void attempt(() => inventory.load())
  })

  const engineTabs: TabItem<DbEngine>[] = $derived(
    (['postgresql', 'mysql'] as DbEngine[]).map((id) => ({
      id,
      label: ENGINE_LABELS[id],
      count: engineCount(id)
    }))
  )

  /** Jumlah user di semua instance mesin ini (di server dan container) pada host terpilih. */
  function engineCount(engine: DbEngine): number | undefined {
    const host = database.host
    if (!host) return undefined
    const states = [
      ...(host[engine].installed ? [host[engine]] : []),
      ...(host.docker?.[engine] ?? [])
    ]
    return states.length ? states.reduce((sum, s) => sum + s.users.length, 0) : undefined
  }

  const busy = $derived(database.loading || database.taskRunning)
  const targetHosts = $derived(database.hosts.length)

  function load(): void {
    void attempt(() => database.inspect())
  }

  function viewInspectLog(): void {
    if (!database.inspectRun) return
    runs.selectedId = database.inspectRun.id
    router.go('runs')
  }

  async function execute(operation: DbOperation, limit?: string): Promise<void> {
    sheetOpen = true
    const finished = await attempt(() => database.apply(operation, limit))
    if (!finished) return
    const title = describeOperation(operation)
    if (finished.status === 'success') toast.success(t('{title} berhasil', { title }))
    else if (finished.status === 'cancelled') toast.info(t('{title} dibatalkan', { title }))
    else toast.error(t('{title} gagal', { title }), t('Lihat log di panel untuk penyebabnya.'))
  }

  async function dropUser(user: DbUser): Promise<void> {
    const name = `${user.name}${user.host ? '@' + user.host : ''}`
    const ok = await confirmDialog.ask({
      title: t('Hapus user {name}?', { name: user.name }),
      message:
        targetHosts > 1
          ? t(
              'User {name} akan dihapus dari {n} host. Aplikasi yang memakai user ini tidak bisa konek lagi.',
              { name, n: targetHosts }
            )
          : t(
              'User {name} akan dihapus dari server. Aplikasi yang memakai user ini tidak bisa konek lagi.',
              { name }
            ),
      confirmLabel: t('Hapus user'),
      danger: true
    })
    if (ok) await execute({ kind: 'dropUser', user: user.name, host: user.host })
  }

  async function dropDatabase(db: DbDatabase): Promise<void> {
    const ok = await confirmDialog.ask({
      title: t('Hapus database {name}?', { name: db.name }),
      message: t(
        'Semua tabel dan data di database ini akan hilang permanen. Pastikan sudah ada backup.'
      ),
      confirmLabel: t('Hapus permanen'),
      danger: true
    })
    if (ok) await execute({ kind: 'dropDatabase', name: db.name })
  }

  async function installEngine(): Promise<void> {
    const host = database.host?.host
    if (!host) return
    const label = ENGINE_INSTALL_LABELS[database.engine]
    sheetOpen = true
    const finished = await attempt(() => database.installEngine(host))
    if (!finished) return
    if (finished.status === 'success')
      toast.success(t('{engine} terpasang di {host}', { engine: label, host }))
    else
      toast.error(
        t('Gagal memasang {engine}', { engine: label }),
        t('Lihat log di panel untuk penyebabnya.')
      )
  }

  /** `postgres:16-alpine` → `postgres:16-alpine`; `ghcr.io/org/db:1` → `db:1`. */
  function shortImage(image: string): string {
    return image.split('@')[0].split('/').at(-1) ?? image
  }

  function openGrant(preset: { user?: string; database?: string }): void {
    grantPreset = { user: preset.user ?? '', database: preset.database ?? '' }
    grantOpen = true
  }
</script>

<Page
  title={t('Database')}
  description={t('Kelola user dan database PostgreSQL atau MySQL/MariaDB di server.')}
>
  {#snippet actions()}
    <TargetSelect
      label=""
      value={database.limit}
      onchange={(value) => database.setLimit(value)}
      triggerClass="w-56"
    />
    <Button
      variant={database.loadedAt ? 'secondary' : 'primary'}
      icon="refresh"
      loading={database.loading}
      onclick={load}
    >
      {database.loadedAt ? t('Muat ulang') : t('Muat dari server')}
    </Button>
  {/snippet}

  {#if database.loading && database.hosts.length === 0}
    <!-- Memuat pertama kali -->
    <div class="flex flex-col gap-4" in:fade={{ duration: 150 }}>
      <Alert tone="info" loading>
        {t('Membaca user dan database dari server lewat Ansible...')}
        {#snippet action()}
          <Button size="sm" variant="ghost" icon="terminal" onclick={viewInspectLog}>
            {t('Lihat log')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon="stop"
            onclick={() => attempt(() => database.cancelInspect())}
          >
            {t('Batalkan')}
          </Button>
        {/snippet}
      </Alert>
      <div class="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {#each [0, 1] as card (card)}
          <div class="rounded-xl border border-border bg-card p-5">
            <Skeleton class="h-4 w-24" />
            <Skeleton class="mt-2 h-3 w-40" />
            <div class="mt-6 flex flex-col gap-4">
              {#each [0, 1, 2, 3] as row (row)}
                <div class="flex items-center gap-3">
                  <Skeleton class="size-8 rounded-full" />
                  <Skeleton class="h-3 flex-1" />
                  <Skeleton class="h-3 w-16" />
                </div>
              {/each}
            </div>
          </div>
        {/each}
      </div>
    </div>
  {:else if !database.loadedAt && !database.error}
    <!-- Belum dimuat -->
    <Card>
      <EmptyState
        icon="database"
        title={t('Pilih server, lalu muat datanya')}
        description={t(
          'Seasible membaca daftar user dan database PostgreSQL serta MySQL/MariaDB dari server lewat Ansible. Tidak ada yang diubah saat membaca.'
        )}
      >
        {#snippet action()}
          <Button variant="primary" icon="refresh" onclick={load}>{t('Muat dari server')}</Button>
        {/snippet}
      </EmptyState>
    </Card>
  {:else if database.error && database.hosts.length === 0}
    <Card>
      <EmptyState icon="alert" title={t('Gagal membaca server')} description={database.error}>
        {#snippet action()}
          <Button icon="terminal" onclick={viewInspectLog}>{t('Lihat log')}</Button>
          <Button variant="primary" icon="refresh" onclick={load}>{t('Coba lagi')}</Button>
        {/snippet}
      </EmptyState>
    </Card>
  {:else}
    <!-- Data dimuat -->
    <div class="flex flex-col gap-5" in:fade={{ duration: 150 }}>
      <div class="flex flex-wrap items-center gap-3">
        <Tabs tabs={engineTabs} bind:active={database.engine} />
        {#if database.hosts.length > 1}
          <div
            class="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label={t('Pilih host')}
          >
            {#each database.hosts as h (h.host)}
              {@const active = database.host?.host === h.host}
              <button
                type="button"
                onclick={() => (database.selectedHost = h.host)}
                class={[
                  'flex h-8 items-center gap-2 rounded-md border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
                  active
                    ? 'border-primary-500/50 bg-primary-500/10 text-zinc-50'
                    : 'border-border text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                ]}
              >
                <span
                  class={['size-1.5 rounded-full', h.reachable ? 'bg-emerald-400' : 'bg-red-400']}
                ></span>
                {h.host}
              </button>
            {/each}
          </div>
        {/if}
        <span class="ml-auto flex items-center gap-1.5 text-xs text-zinc-500">
          {#if database.loading}
            <Icon name="refresh" size={12} class="animate-spin" />
            {t('Memuat ulang...')}
          {:else if database.loadedAt}
            <Icon name="clock" size={12} />
            {t('Dimuat {time}', {
              time: database.loadedAt.toLocaleTimeString(i18n.tag, {
                hour: '2-digit',
                minute: '2-digit'
              })
            })}
          {/if}
        </span>
      </div>

      {#if database.instances.length > 1 || database.container}
        <div
          class="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={t('Pilih instance')}
        >
          <span class="mr-1 text-xs text-zinc-500">Instance</span>
          {#each database.instances as item (item.key)}
            {@const active = database.state === item.state}
            <button
              type="button"
              onclick={() => (database.instance = item.key)}
              title={item.state.container?.image}
              class={[
                'flex h-8 items-center gap-2 rounded-md border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
                active
                  ? 'border-primary-500/50 bg-primary-500/10 text-zinc-50'
                  : 'border-border text-zinc-400 hover:border-white/15 hover:text-zinc-200'
              ]}
            >
              <Icon
                name={item.state.container ? 'container' : 'server'}
                size={13}
                class={item.state.container ? 'text-sky-400' : 'text-primary-400'}
              />
              {item.label}
              {#if item.state.container}
                <span class="font-normal text-zinc-500">
                  {shortImage(item.state.container.image)}
                </span>
              {/if}
              {#if item.state.error}<span class="size-1.5 rounded-full bg-red-400"></span>{/if}
            </button>
          {/each}
        </div>
      {/if}

      {#if database.container}
        <Alert tone="info">
          {t('{engine} ini berjalan di container Docker', {
            engine: ENGINE_LABELS[database.engine]
          })}
          <strong class="font-semibold">{database.container}</strong>
          {t('di {host}.', { host: database.host?.host })}
          {t('Operasi dijalankan lewat')} <code>docker exec</code>
          {t('ke container itu saja, memakai login superuser dari environment container.')}
        </Alert>
      {:else if targetHosts > 1}
        <Alert tone="info">
          {t('Target berisi {n} host. Operasi seperti buat user dijalankan ke', { n: targetHosts })}
          <strong class="font-semibold">{t('semua host')}</strong>
          {t('di target, bukan hanya host yang sedang ditampilkan.')}
        </Alert>
      {/if}

      {#if database.host && !database.host.reachable}
        <Card>
          <EmptyState
            icon="alert"
            title={t('{host} tidak bisa dijangkau', { host: database.host.host })}
            description={database.host.error}
          >
            {#snippet action()}
              <Button icon="terminal" onclick={viewInspectLog}>{t('Lihat log')}</Button>
            {/snippet}
          </EmptyState>
        </Card>
      {:else if database.state && !database.state.installed}
        <Card>
          <EmptyState
            icon="package"
            title={t('{engine} belum terpasang', { engine: ENGINE_LABELS[database.engine] })}
            description={t(
              'Tidak ditemukan di {host}, baik terpasang langsung maupun sebagai container Docker yang sedang berjalan. Pasang {engine} sekarang dengan pengaturan aman (hanya bisa diakses dari server itu sendiri), lalu data dimuat ulang otomatis.',
              { host: database.host?.host, engine: ENGINE_INSTALL_LABELS[database.engine] }
            )}
          >
            {#snippet action()}
              <Button variant="ghost" icon="settings" onclick={() => router.go('provisioning')}>
                {t('Atur opsi di Paket')}
              </Button>
              <Button
                variant="primary"
                icon="download"
                loading={database.taskRunning}
                disabled={busy}
                onclick={installEngine}
              >
                {t('Pasang {engine} di {host}', {
                  engine: ENGINE_INSTALL_LABELS[database.engine],
                  host: database.host?.host
                })}
              </Button>
            {/snippet}
          </EmptyState>
        </Card>
      {:else if database.state}
        {#if database.state.error}
          <Alert
            tone="danger"
            title={t('Gagal membaca {engine}', { engine: ENGINE_LABELS[database.engine] })}
          >
            <span class="font-mono text-xs break-words">{database.state.error}</span>
          </Alert>
        {/if}
        {#if database.state.connection && database.host}
          <ConnectionCard
            engine={database.engine}
            connection={database.state.connection}
            host={database.host.host}
            container={database.state.container}
            {busy}
            onconfigure={database.container ? undefined : () => (portOpen = true)}
          />
        {/if}
        <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <UserTable
            engine={database.engine}
            users={database.state.users}
            {busy}
            oncreate={() => (createUserOpen = true)}
            onpassword={(user) => {
              passwordUser = user
              passwordOpen = true
            }}
            ongrant={(user) => openGrant({ user: `${user.name}@${user.host ?? ''}` })}
            ondrop={dropUser}
          />
          <DatabaseTable
            engine={database.engine}
            databases={database.state.databases}
            {busy}
            oncreate={() => (createDbOpen = true)}
            ongrant={(db) => openGrant({ database: db.name })}
            ondrop={dropDatabase}
          />
        </div>
        {#if database.task}
          <Button
            size="sm"
            variant="ghost"
            icon="terminal"
            class="-ml-3 self-start"
            onclick={() => (sheetOpen = true)}
          >
            {t('Operasi terakhir: {title}', { title: database.task.title })}
            {#if database.taskRunning}<Badge tone="info" dot pulse>{t('Berjalan')}</Badge>{/if}
          </Button>
        {/if}
      {/if}
    </div>
  {/if}
</Page>

<CreateUserModal
  bind:open={createUserOpen}
  engine={database.engine}
  defaultHost={database.container ? '%' : undefined}
  onsubmit={execute}
/>
<CreateDatabaseModal
  bind:open={createDbOpen}
  engine={database.engine}
  users={database.state?.users ?? []}
  onsubmit={execute}
/>
<GrantModal
  bind:open={grantOpen}
  users={database.state?.users ?? []}
  databases={database.state?.databases ?? []}
  presetUser={grantPreset.user}
  presetDatabase={grantPreset.database}
  onsubmit={execute}
/>
<PasswordModal bind:open={passwordOpen} user={passwordUser} onsubmit={execute} />
{#if database.state?.connection && database.host}
  <PortModal
    bind:open={portOpen}
    engine={database.engine}
    connection={database.state.connection}
    host={database.host.host}
    onsubmit={(operation) => execute(operation, database.host?.host)}
  />
{/if}
<TaskSheet bind:open={sheetOpen} />

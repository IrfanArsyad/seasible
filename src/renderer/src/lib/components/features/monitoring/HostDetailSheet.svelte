<script lang="ts">
  import type { Host } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { commands } from '../../../stores/commands.svelte'
  import { hostFixes } from '../../../stores/host-fix.svelte'
  import { monitoring } from '../../../stores/monitoring.svelte'
  import { router } from '../../../stores/router.svelte'
  import { terminals } from '../../../stores/terminal.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import {
    canForgetHostKey,
    forgetHostKey,
    hostFix,
    needsSudoPassword,
    sudoFix,
    type Fix
  } from '../../../utils/fixes'
  import { formatUptime } from '../../../utils/format'
  import { Alert, Button, Sheet, Tabs } from '../../ui'
  import HostStatusBadge from './HostStatusBadge.svelte'
  import DockerTab from './detail/DockerTab.svelte'
  import FixProgress from './detail/FixProgress.svelte'
  import LogsTab from './detail/LogsTab.svelte'
  import NetworkTab from './detail/NetworkTab.svelte'
  import OverviewTab from './detail/OverviewTab.svelte'
  import ProcessesTab from './detail/ProcessesTab.svelte'
  import SecurityTab from './detail/SecurityTab.svelte'
  import ServicesTab from './detail/ServicesTab.svelte'
  import StorageTab from './detail/StorageTab.svelte'
  import { HostInspector } from './detail/inspect.svelte'
  import { DETAIL_TABS, type DetailTab } from './detail/tabs'

  /**
   * Detail lengkap satu server. Ringkasan memakai data polling monitoring; tab lain diambil
   * lewat SSH saat pertama dibuka dan diperbarui dengan tombol refresh.
   */
  let { host, focus, onclose }: { host: Host; focus?: DetailTab; onclose: () => void } = $props()

  // svelte-ignore state_referenced_locally
  let tab = $state<DetailTab>(focus ?? 'overview')
  // svelte-ignore state_referenced_locally
  const inspector = new HostInspector(host.id)

  // Output aksi dan posisi gulir milik tab sebelumnya tidak terbawa ke tab lain.
  let body = $state<HTMLElement>()
  $effect(() => {
    void tab
    inspector.result = null
    if (body) body.scrollTop = 0
  })

  const metrics = $derived(monitoring.metrics.get(host.id))
  const history = $derived(monitoring.history.get(host.id))
  const online = $derived(metrics?.status === 'online')
  const keyChanged = $derived(canForgetHostKey(metrics))
  const fix = $derived(keyChanged || online ? null : hostFix(host, metrics))
  const job = $derived(hostFixes.jobs.get(host.id))
  const failed = $derived(metrics?.failedServices?.length ?? 0)

  const tabs = $derived(
    DETAIL_TABS.map((item) => ({
      ...item,
      label: t(item.label),
      ...(item.id === 'services' && failed ? { count: failed } : {})
    }))
  )

  async function openTerminal(): Promise<void> {
    onclose()
    router.go('terminal')
    await attempt(() => terminals.open(host.id))
  }

  function apply(action: Fix): void {
    if (action.opensForm) onclose()
    action.run()
  }

  /** Perbaikan dibuka di halaman Perintah, siap dijalankan sebagai root di host ini. */
  function openFix(command: string): void {
    commands.draft = { command, limit: host.name, become: true }
    onclose()
    router.go('commands')
    toast.info(t('Perintah perbaikan sudah diisi'), t('Periksa dulu, lalu tekan Jalankan.'))
  }
</script>

<Sheet
  open
  title={host.name}
  description={`${host.user || 'root'}@${host.address}:${host.port}`}
  width="max-w-none"
  {onclose}
>
  {#snippet header()}
    <div class="mt-2 flex flex-wrap items-center gap-2">
      <HostStatusBadge {metrics} />
      {#if online && metrics}
        <span class="text-xs text-zinc-500">
          {metrics.os ?? ''}{metrics.uptimeSeconds
            ? ` · ${t('aktif {time}', { time: formatUptime(metrics.uptimeSeconds) })}`
            : ''}
        </span>
      {/if}
      <Button size="sm" variant="soft" icon="terminal" class="ml-auto" onclick={openTerminal}>
        Terminal
      </Button>
    </div>
  {/snippet}

  {#if online}
    <div class="border-b border-border px-5 py-2">
      <Tabs {tabs} bind:active={tab} />
    </div>
  {/if}

  <div bind:this={body} class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
    {#if metrics && !online}
      <Alert
        tone={metrics.status === 'offline' ? 'danger' : 'warning'}
        title={metrics.issue === 'passphrase'
          ? t('Private key masih terkunci')
          : metrics.status === 'offline'
            ? t('Host tidak bisa dihubungi')
            : t('Gagal mengambil data')}
      >
        <p class="break-words">{metrics.error}</p>
        {#if keyChanged}
          <Button
            size="sm"
            variant="danger"
            class="mt-3"
            icon="shield"
            onclick={() => forgetHostKey(host)}
          >
            {t('Lupakan fingerprint lama')}
          </Button>
        {:else if fix}
          <Button
            size="sm"
            variant="primary"
            class="mt-3"
            icon={fix.icon}
            onclick={() => apply(fix)}
          >
            {fix.label}
          </Button>
        {/if}
      </Alert>
    {/if}

    {#if needsSudoPassword(host, metrics)}
      {@const sudo = sudoFix(host)}
      <Alert tone="warning" icon="shield" title={t('Sudo meminta password')}>
        <p>
          {t(
            'Detail server tetap tampil, tetapi sebagian data (log, firewall, proses user lain) dan aksi service butuh akses root. Simpan password sudo user {user}.',
            { user: host.user || 'root' }
          )}
        </p>
        <Button
          size="sm"
          variant="primary"
          class="mt-3"
          icon={sudo.icon}
          onclick={() => apply(sudo)}
        >
          {sudo.label}
        </Button>
      </Alert>
    {/if}

    <!-- Tetap tampil saat server tidak terhubung, misalnya sedang restart karena perbaikan ini. -->
    {#if job && (tab === 'security' || !online)}
      <FixProgress {host} {job} onopenform={onclose} />
    {/if}

    {#if online && metrics}
      {#if tab === 'overview'}
        <OverviewTab {host} {metrics} {history} onnavigate={(next) => (tab = next)} />
      {:else if tab === 'processes'}
        <ProcessesTab {inspector} />
      {:else if tab === 'services'}
        <ServicesTab {inspector} initial={failed ? 'failed' : 'all'} />
      {:else if tab === 'network'}
        <NetworkTab {inspector} />
      {:else if tab === 'storage'}
        <StorageTab {inspector} />
      {:else if tab === 'logs'}
        <LogsTab {inspector} />
      {:else if tab === 'security'}
        <SecurityTab {host} {inspector} onmanual={openFix} />
      {:else if tab === 'docker'}
        <DockerTab {inspector} />
      {/if}
    {:else if !metrics}
      <p class="text-xs text-zinc-500">{t('Menghubungkan ke {name}…', { name: host.name })}</p>
    {/if}
  </div>
</Sheet>

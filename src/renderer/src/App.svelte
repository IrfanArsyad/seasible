<script lang="ts">
  import { onMount, type Component } from 'svelte'
  import { fly } from 'svelte/transition'
  import AppShell from './lib/components/layout/AppShell.svelte'
  import HostFormModal from './lib/components/features/inventory/HostFormModal.svelte'
  import ImportSshConfigModal from './lib/components/features/ssh/ImportSshConfigModal.svelte'
  import { ConfirmDialog, Spinner, Toaster } from './lib/components/ui'
  import { dialogs } from './lib/stores/dialogs.svelte'
  import { router, type PageId } from './lib/stores/router.svelte'
  import { api } from './lib/api/client'
  import { runs } from './lib/stores/runs.svelte'
  import { toast } from './lib/stores/toast.svelte'
  import { ai } from './lib/stores/ai.svelte'
  import { alerts } from './lib/stores/alerts.svelte'
  import { terminals } from './lib/stores/terminal.svelte'
  import { files } from './lib/stores/files.svelte'
  import { hostFixes } from './lib/stores/host-fix.svelte'
  import { updates } from './lib/stores/update.svelte'
  import UpdateDialog from './lib/components/layout/UpdateDialog.svelte'
  import PageError from './lib/components/layout/PageError.svelte'
  import { logError } from './lib/utils/error-log'
  import { t } from './lib/i18n/index.svelte'

  type PageModule = { default: Component }

  /** Halaman dimuat saat dibuka, supaya aplikasi terbuka cepat (editor, canvas, terminal berat). */
  const loaders: Record<PageId, () => Promise<PageModule>> = {
    dashboard: () => import('./pages/DashboardPage.svelte'),
    inventory: () => import('./pages/InventoryPage.svelte'),
    monitoring: () => import('./pages/MonitoringPage.svelte'),
    files: () => import('./pages/FilesPage.svelte'),
    database: () => import('./pages/DatabasePage.svelte'),
    clone: () => import('./pages/ClonePage.svelte'),
    workflow: () => import('./pages/WorkflowPage.svelte'),
    provisioning: () => import('./pages/ProvisioningPage.svelte'),
    playbooks: () => import('./pages/PlaybooksPage.svelte'),
    commands: () => import('./pages/CommandsPage.svelte'),
    terminal: () => import('./pages/TerminalPage.svelte'),
    cloudflare: () => import('./pages/CloudflarePage.svelte'),
    assistant: () => import('./pages/AssistantPage.svelte'),
    runs: () => import('./pages/RunsPage.svelte'),
    settings: () => import('./pages/SettingsPage.svelte')
  }

  let pages = $state.raw<Partial<Record<PageId, Component>>>({})
  let loadError = $state<string | null>(null)

  async function loadPage(id: PageId): Promise<void> {
    if (pages[id]) return
    try {
      const mod = await loaders[id]()
      pages = { ...pages, [id]: mod.default }
    } catch (error) {
      if (router.current === id) loadError = (error as Error).message
    }
  }

  $effect(() => {
    loadError = null
    void loadPage(router.current)
  })

  const CurrentPage = $derived(pages[router.current])

  onMount(() => {
    // Setelah halaman pertama tampil, muat halaman lain di latar supaya pindah halaman tetap instan.
    const prefetch = setTimeout(() => {
      for (const id of Object.keys(loaders) as PageId[]) void loadPage(id)
    }, 2500)
    const offRuns = runs.connect()
    const offTerminals = terminals.connect()
    const offFiles = files.connect()
    const offAi = ai.connect()
    const offAlerts = alerts.connect()
    const offUpdates = updates.connect()
    const offFixes = hostFixes.connect()
    // Error tak terduga di main process tampil sebagai notifikasi, bukan dialog crash.
    const offErrors = api.app.onError((message) =>
      toast.error(
        t('Terjadi kesalahan'),
        t('{message} Detail tersimpan di logs/main.log.', { message })
      )
    )
    return () => {
      clearTimeout(prefetch)
      offRuns()
      offTerminals()
      offFiles()
      offAi()
      offAlerts()
      offUpdates()
      offFixes()
      offErrors()
    }
  })
</script>

<AppShell>
  {#key router.current}
    <div class="h-full" in:fly={{ y: 6, duration: 220, opacity: 0 }}>
      {#if CurrentPage}
        <!--
          Error di satu halaman hanya merusak halaman itu: sidebar dan halaman lain tetap
          bisa diklik, dan detailnya tercatat di logs/main.log.
        -->
        <svelte:boundary onerror={(error) => logError(`halaman ${router.current}`, error)}>
          <CurrentPage />
          {#snippet failed(error, reset)}
            <PageError {error} {reset} />
          {/snippet}
        </svelte:boundary>
      {:else if loadError}
        <div class="flex h-full items-center justify-center p-6 text-sm text-red-400">
          {t('Halaman gagal dimuat: {error}', { error: loadError })}
        </div>
      {:else}
        <div class="flex h-full items-center justify-center"><Spinner /></div>
      {/if}
    </div>
  {/key}

  <!-- Di dalam AppShell supaya dapat konteks Tooltip.Provider. -->
  {#if dialogs.hostForm}
    <HostFormModal
      host={dialogs.hostForm.host}
      focus={dialogs.hostForm.focus}
      onclose={() => (dialogs.hostForm = null)}
    />
  {/if}
  {#if dialogs.importSsh}
    <ImportSshConfigModal onclose={() => (dialogs.importSsh = false)} />
  {/if}
  <UpdateDialog />
</AppShell>

<Toaster />
<ConfirmDialog />

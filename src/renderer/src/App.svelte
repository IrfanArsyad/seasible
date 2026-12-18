<script lang="ts">
  import { onMount, type Component } from 'svelte'
  import { fly } from 'svelte/transition'
  import AppShell from './lib/components/layout/AppShell.svelte'
  import HostFormModal from './lib/components/features/inventory/HostFormModal.svelte'
  import ImportSshConfigModal from './lib/components/features/ssh/ImportSshConfigModal.svelte'
  import { ConfirmDialog, Toaster } from './lib/components/ui'
  import { dialogs } from './lib/stores/dialogs.svelte'
  import { router, type PageId } from './lib/stores/router.svelte'
  import { api } from './lib/api/client'
  import { runs } from './lib/stores/runs.svelte'
  import { toast } from './lib/stores/toast.svelte'
  import CommandsPage from './pages/CommandsPage.svelte'
  import DashboardPage from './pages/DashboardPage.svelte'
  import DatabasePage from './pages/DatabasePage.svelte'
  import ClonePage from './pages/ClonePage.svelte'
  import InventoryPage from './pages/InventoryPage.svelte'
  import MonitoringPage from './pages/MonitoringPage.svelte'
  import PlaybooksPage from './pages/PlaybooksPage.svelte'
  import ProvisioningPage from './pages/ProvisioningPage.svelte'
  import RunsPage from './pages/RunsPage.svelte'
  import SettingsPage from './pages/SettingsPage.svelte'
  import TerminalPage from './pages/TerminalPage.svelte'
  import CloudflarePage from './pages/CloudflarePage.svelte'
  import AssistantPage from './pages/AssistantPage.svelte'
  import { ai } from './lib/stores/ai.svelte'
  import { terminals } from './lib/stores/terminal.svelte'
  import { updates } from './lib/stores/update.svelte'
  import UpdateDialog from './lib/components/layout/UpdateDialog.svelte'
  import WorkflowPage from './pages/WorkflowPage.svelte'

  const pages: Record<PageId, Component> = {
    dashboard: DashboardPage,
    inventory: InventoryPage,
    monitoring: MonitoringPage,
    database: DatabasePage,
    clone: ClonePage,
    workflow: WorkflowPage,
    provisioning: ProvisioningPage,
    playbooks: PlaybooksPage,
    commands: CommandsPage,
    terminal: TerminalPage,
    cloudflare: CloudflarePage,
    assistant: AssistantPage,
    runs: RunsPage,
    settings: SettingsPage
  }

  const CurrentPage = $derived(pages[router.current])

  onMount(() => {
    const offRuns = runs.connect()
    const offTerminals = terminals.connect()
    const offAi = ai.connect()
    const offUpdates = updates.connect()
    // Error tak terduga di main process tampil sebagai notifikasi, bukan dialog crash.
    const offErrors = api.app.onError((message) =>
      toast.error('Terjadi kesalahan', `${message} Detail tersimpan di logs/main.log.`)
    )
    return () => {
      offRuns()
      offTerminals()
      offAi()
      offUpdates()
      offErrors()
    }
  })
</script>

<AppShell>
  {#key router.current}
    <div class="h-full" in:fly={{ y: 6, duration: 220, opacity: 0 }}>
      <CurrentPage />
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

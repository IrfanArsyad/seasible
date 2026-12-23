<script lang="ts">
  import { t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import RunConsole from '../lib/components/features/runs/RunConsole.svelte'
  import RunHistory from '../lib/components/features/runs/RunHistory.svelte'
  import RunLauncher from '../lib/components/features/runs/RunLauncher.svelte'
  import { Button, Card } from '../lib/components/ui'
  import { confirmDialog } from '../lib/stores/confirm.svelte'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { playbooks } from '../lib/stores/playbooks.svelte'
  import { runs } from '../lib/stores/runs.svelte'
  import { settings } from '../lib/stores/settings.svelte'
  import { attempt } from '../lib/utils/action'

  const finished = $derived(runs.items.filter((r) => r.status !== 'running').length)

  async function clearHistory(): Promise<void> {
    const ok = await confirmDialog.ask({
      title: t('Hapus semua riwayat run?'),
      message: t(
        '{n} run yang sudah selesai beserta log-nya akan dihapus. Run yang masih berjalan tidak ikut dihapus, dan server tidak diubah.',
        { n: finished }
      ),
      confirmLabel: t('Hapus semua'),
      danger: true
    })
    if (ok) await attempt(() => runs.clear(), t('Riwayat run dihapus.'))
  }

  onMount(() => {
    void attempt(() =>
      Promise.all([runs.load(), playbooks.load(), inventory.load(), settings.load()])
    )
  })
</script>

<Page
  title={t('Runs')}
  description={t('Jalankan playbook dan pantau output-nya secara langsung.')}
  layout="fill"
>
  <RunLauncher />

  <div class="grid min-h-0 flex-1 grid-cols-[320px_1fr] gap-6">
    <Card title={t('Riwayat')} padded={false} class="min-h-0">
      {#snippet actions()}
        {#if finished > 0}
          <Button size="sm" variant="ghost" icon="trash" onclick={clearHistory}>
            {t('Hapus semua')}
          </Button>
        {/if}
      {/snippet}
      <div class="h-full overflow-y-auto">
        <RunHistory
          items={runs.items}
          selectedId={runs.selectedId}
          onselect={(run) => (runs.selectedId = run.id)}
        />
      </div>
    </Card>
    <Card padded={false} class="min-h-0 overflow-hidden">
      <RunConsole run={runs.selected} />
    </Card>
  </div>
</Page>

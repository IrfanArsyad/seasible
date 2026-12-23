<script lang="ts">
  import { t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'
  import CommandForm from '../lib/components/features/commands/CommandForm.svelte'
  import RunConsole from '../lib/components/features/runs/RunConsole.svelte'
  import RunHistory from '../lib/components/features/runs/RunHistory.svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import { Card } from '../lib/components/ui'
  import { commands, isCommandRun } from '../lib/stores/commands.svelte'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { runs } from '../lib/stores/runs.svelte'
  import { settings } from '../lib/stores/settings.svelte'
  import { attempt } from '../lib/utils/action'

  /** Hanya run dari halaman ini yang ditampilkan di console. */
  const selected = $derived(isCommandRun(runs.selected) ? runs.selected : null)

  onMount(() => {
    void attempt(async () => {
      await Promise.all([runs.load(), inventory.load(), settings.load()])
      if (!isCommandRun(runs.selected)) runs.selectedId = commands.history[0]?.id ?? null
    })
  })
</script>

<Page
  title={t('Perintah')}
  description={t(
    'Jalankan perintah bash di server sebagai root, ke satu atau banyak server sekaligus.'
  )}
  layout="fill"
>
  <CommandForm />

  <div class="grid min-h-0 flex-1 grid-cols-[320px_1fr] gap-6">
    <Card title={t('Riwayat perintah')} padded={false} class="min-h-0">
      <div class="h-full overflow-y-auto">
        <RunHistory
          items={commands.history}
          selectedId={selected?.id ?? null}
          onselect={(run) => (runs.selectedId = run.id)}
        />
      </div>
    </Card>
    <Card padded={false} class="min-h-0 overflow-hidden">
      <RunConsole run={selected} />
    </Card>
  </div>
</Page>

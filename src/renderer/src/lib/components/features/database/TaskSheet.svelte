<script lang="ts">
  import { database } from '../../../stores/database.svelte'
  import { router } from '../../../stores/router.svelte'
  import { runs } from '../../../stores/runs.svelte'
  import { Button, Sheet } from '../../ui'
  import RunConsole from '../runs/RunConsole.svelte'

  let { open = $bindable(false) }: { open?: boolean } = $props()

  const run = $derived(
    database.task
      ? (runs.items.find((r) => r.id === database.task?.run.id) ?? database.task.run)
      : null
  )

  function openInRuns(): void {
    if (!run) return
    runs.selectedId = run.id
    open = false
    router.go('runs')
  }
</script>

<Sheet
  bind:open
  title={database.task?.title ?? 'Operasi database'}
  description={`Target: ${database.limit || 'semua host'}`}
  width="max-w-2xl"
>
  <div class="min-h-0 flex-1">
    <RunConsole {run} />
  </div>
  {#snippet footer()}
    <Button variant="ghost" icon="terminal" onclick={openInRuns}>Buka di Runs</Button>
    <Button onclick={() => (open = false)}>Tutup</Button>
  {/snippet}
</Sheet>

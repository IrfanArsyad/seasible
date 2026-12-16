<script lang="ts">
  import { workflows } from '../../../stores/workflows.svelte'
  import { Alert, Button, Checkbox, Modal } from '../../ui'

  interface Props {
    open?: boolean
    /** Jalur yang langsung tercentang saat modal dibuka. */
    initial: string[]
    onrun: (targets: string[]) => void
  }

  let { open = $bindable(false), initial, onrun }: Props = $props()

  let picked = $state<string[]>([])

  $effect(() => {
    if (open) picked = [...initial]
  })

  const chains = $derived(workflows.chains)
  const all = $derived(chains.length > 0 && picked.length === chains.length)

  function toggle(id: string, on: boolean): void {
    picked = on ? [...picked.filter((p) => p !== id), id] : picked.filter((p) => p !== id)
  }

  function toggleAll(on: boolean): void {
    picked = on ? chains.map((c) => c.id) : []
  }

  function submit(): void {
    if (!picked.length) return
    // Kirim dalam urutan canvas, bukan urutan klik.
    onrun(chains.filter((c) => picked.includes(c.id)).map((c) => c.id))
    open = false
  }
</script>

<Modal
  bind:open
  size="sm"
  title="Jalankan jalur mana?"
  description={`Workflow "${workflows.name}" punya ${chains.length} jalur.`}
>
  <div class="flex flex-col gap-3">
    <div class="flex items-center justify-between px-1">
      <Checkbox
        label="Pilih semua"
        checked={all}
        indeterminate={picked.length > 0 && !all}
        onchange={toggleAll}
      />
      <span class="text-xs text-zinc-500">{picked.length} dipilih</span>
    </div>

    <ul class="flex flex-col gap-1.5">
      {#each chains as chain (chain.id)}
        {@const on = picked.includes(chain.id)}
        <li
          class={[
            'rounded-lg border px-3 py-2.5 transition-colors',
            on
              ? 'border-primary-500/50 bg-primary-500/[0.06]'
              : 'border-border hover:bg-white/[0.02]'
          ]}
        >
          <Checkbox
            checked={on}
            onchange={(value) => toggle(chain.id, value)}
            label={`${chain.label} · ${chain.limit || 'semua host'}`}
            description={`${chain.steps.length} langkah: ${chain.steps.map((s) => s.data.label).join(' → ')}`}
          />
        </li>
      {/each}
    </ul>

    {#if workflows.checkMode}
      <Alert tone="info">Check mode aktif: hanya simulasi, server tidak diubah.</Alert>
    {/if}
  </div>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>Batal</Button>
    <Button variant="primary" icon="play" disabled={!picked.length} onclick={submit}>
      Jalankan{picked.length ? ` (${picked.length})` : ''}
    </Button>
  {/snippet}
</Modal>

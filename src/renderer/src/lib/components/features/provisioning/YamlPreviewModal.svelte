<script lang="ts">
  import { toast } from '../../../stores/toast.svelte'
  import { Button, Modal } from '../../ui'

  let { yaml, onclose }: { yaml: string; onclose: () => void } = $props()

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(yaml)
    toast.success('Playbook disalin.')
  }
</script>

<Modal
  open
  title="Pratinjau playbook"
  description="Playbook yang akan dijalankan."
  size="lg"
  {onclose}
>
  <pre
    class="max-h-[60vh] overflow-auto rounded-md border border-border bg-zinc-950 p-4 font-mono text-xs leading-5 text-zinc-300">{yaml}</pre>
  {#snippet footer()}
    <Button icon="copy" onclick={copy}>Salin</Button>
    <Button variant="primary" onclick={onclose}>Tutup</Button>
  {/snippet}
</Modal>

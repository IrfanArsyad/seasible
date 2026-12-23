<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { Button, Modal } from '../../ui'

  let { yaml, onclose }: { yaml: string; onclose: () => void } = $props()

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(yaml)
    toast.success(t('Playbook disalin.'))
  }
</script>

<Modal
  open
  title={t('Pratinjau playbook')}
  description={t('Playbook yang akan dijalankan.')}
  size="lg"
  {onclose}
>
  <pre
    class="max-h-[60vh] overflow-auto rounded-md border border-border bg-zinc-950 p-4 font-mono text-xs leading-5 text-zinc-300">{yaml}</pre>
  {#snippet footer()}
    <Button icon="copy" onclick={copy}>{t('Salin')}</Button>
    <Button variant="primary" onclick={onclose}>{t('Tutup')}</Button>
  {/snippet}
</Modal>

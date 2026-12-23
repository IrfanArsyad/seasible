<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { Button } from '../../ui'

  let content = $state('')

  // Muat ulang pratinjau setiap kali data inventory berubah.
  $effect(() => {
    void inventory.hosts
    void inventory.groups
    void attempt(() => inventory.exportIni()).then((ini) => {
      if (ini !== undefined) content = ini
    })
  })

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(content)
    toast.success(t('Inventory disalin.'))
  }
</script>

<div class="flex flex-col gap-3 p-4">
  <div class="flex items-center justify-between">
    <p class="text-xs text-zinc-500">
      {t('File inventory yang dikirim ke Ansible setiap kali run.')}
    </p>
    <Button size="sm" icon="copy" onclick={copy}>{t('Salin')}</Button>
  </div>
  <pre
    class="overflow-auto rounded-md border border-border bg-zinc-950 p-4 font-mono text-xs leading-5 text-zinc-300">{content}</pre>
</div>

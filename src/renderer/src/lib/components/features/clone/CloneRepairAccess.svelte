<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { clone } from '../../../stores/clone.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { Alert, Button } from '../../ui'

  interface Props {
    sourceId: string
    targetId: string
    /** Nama server baru. */
    target: string
    /** Dipanggil setelah akses root pulih, misalnya untuk memeriksa ulang. */
    onrepaired?: () => void
  }

  let { sourceId, targetId, target, onrepaired }: Props = $props()
  let log = $state('')

  async function repair(): Promise<void> {
    const result = await attempt(() => clone.repairAccess(sourceId, targetId))
    if (!result) return
    log = result.log
    toast.success(result.message)
    onrepaired?.()
  }
</script>

<!-- Server baru kehilangan akses root: pulihkan lewat user login server lama yang ikut dibuat clone. -->
<Alert tone="danger" title={t('{target} tidak punya akses root', { target })}>
  {t(
    'Bila ini terjadi setelah clone sebelumnya, sudoers user login {target} kemungkinan tertimpa sudoers server lama. Seasible bisa memulihkannya: masuk sebagai user login server lama (ikut dibuat clone), mengembalikan sudo user login {target}, lalu menghapus user lama itu. Username dan password user login {target} tidak diubah.',
    { target }
  )}
  {#if log}
    <pre
      class="mt-2 max-h-40 overflow-auto rounded-md bg-black/30 px-2.5 py-2 font-mono text-[11px] whitespace-pre-wrap text-zinc-300">{log}</pre>
  {/if}
  {#snippet action()}
    <Button size="sm" icon="key" loading={clone.repairing} onclick={repair}>
      {t('Pulihkan akses root')}
    </Button>
  {/snippet}
</Alert>

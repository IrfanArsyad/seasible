<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import { confirmDialog, type ConfirmOptions } from '../../stores/confirm.svelte'
  import Button from './Button.svelte'
  import Modal from './Modal.svelte'

  // Simpan permintaan terakhir agar isi dialog tetap tampil selama animasi tutup.
  let last = $state<ConfirmOptions | null>(null)
  $effect(() => {
    if (confirmDialog.pending) last = confirmDialog.pending
  })
</script>

<Modal
  open={Boolean(confirmDialog.pending)}
  title={last?.title ?? ''}
  size="sm"
  topmost
  onclose={() => confirmDialog.settle(false)}
>
  <p class="text-sm leading-relaxed text-zinc-300">{last?.message}</p>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => confirmDialog.settle(false)}>{t('Batal')}</Button>
    <Button
      variant={last?.danger ? 'danger' : 'primary'}
      data-autofocus
      onclick={() => confirmDialog.settle(true)}
    >
      {last?.confirmLabel ?? t('Lanjutkan')}
    </Button>
  {/snippet}
</Modal>

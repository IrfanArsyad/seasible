<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { untrack } from 'svelte'
  import { PLAYBOOK_FILENAME } from '@shared/validation'
  import { Button, Input, Modal } from '../../ui'

  interface Props {
    title: string
    initialName?: string
    confirmLabel?: string
    onsubmit: (name: string) => Promise<boolean>
    onclose: () => void
  }

  let { title, initialName = '', confirmLabel, onsubmit, onclose }: Props = $props()

  let name = $state(untrack(() => initialName))
  let busy = $state(false)

  const normalized = $derived(/\.ya?ml$/.test(name.trim()) ? name.trim() : `${name.trim()}.yml`)
  const error = $derived(
    name.trim() && !PLAYBOOK_FILENAME.test(normalized)
      ? t('Gunakan huruf, angka, titik, garis bawah, atau tanda hubung.')
      : undefined
  )

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    if (!name.trim() || error) return
    busy = true
    const ok = await onsubmit(normalized)
    busy = false
    if (ok) onclose()
  }
</script>

<Modal open {title} size="sm" {onclose}>
  <form id="playbook-name-form" onsubmit={submit}>
    <Input
      label={t('Nama file')}
      placeholder="deploy-app.yml"
      bind:value={name}
      {error}
      hint={name.trim()
        ? t('Disimpan sebagai {name}', { name: normalized })
        : t('Ekstensi .yml ditambahkan otomatis.')}
      autofocus
    />
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={onclose}>{t('Batal')}</Button>
    <Button
      variant="primary"
      type="submit"
      form="playbook-name-form"
      loading={busy}
      disabled={!name.trim() || Boolean(error)}
    >
      {confirmLabel ?? t('Simpan')}
    </Button>
  {/snippet}
</Modal>

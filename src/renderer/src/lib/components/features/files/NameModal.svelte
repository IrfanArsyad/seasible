<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { Button, Input, Modal } from '../../ui'

  /** Isian satu nama (folder baru, ganti nama). Tetap terbuka bila `onsubmit` gagal. */
  interface Props {
    open?: boolean
    title: string
    description?: string
    label: string
    initial?: string
    confirmLabel: string
    onsubmit: (name: string) => Promise<boolean>
  }

  let {
    open = $bindable(false),
    title,
    description,
    label,
    initial = '',
    confirmLabel,
    onsubmit
  }: Props = $props()

  let name = $state('')
  let busy = $state(false)
  let touched = $state(false)

  $effect(() => {
    if (open) {
      name = initial
      touched = false
    }
  })

  const error = $derived.by(() => {
    const value = name.trim()
    if (!touched) return undefined
    if (!value) return t('Nama wajib diisi.')
    if (value.includes('/')) return t('Nama tidak boleh berisi /.')
    if (value === '.' || value === '..') return t('Nama tidak valid.')
    return undefined
  })

  async function submit(event?: Event): Promise<void> {
    event?.preventDefault()
    touched = true
    if (error || !name.trim() || busy) return
    busy = true
    try {
      if (await onsubmit(name.trim())) open = false
    } finally {
      busy = false
    }
  }
</script>

<Modal bind:open {title} {description} size="sm">
  <form onsubmit={submit}>
    <Input {label} bind:value={name} {error} mono oninput={() => (touched = true)} />
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>{t('Batal')}</Button>
    <Button variant="primary" loading={busy} onclick={() => submit()}>{confirmLabel}</Button>
  {/snippet}
</Modal>

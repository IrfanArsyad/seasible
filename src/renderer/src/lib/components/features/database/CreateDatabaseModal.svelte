<script lang="ts">
  import type { DbEngine, DbOperation, DbUser } from '@shared/types'
  import { DB_NAME } from '@shared/validation'
  import { t } from '../../../i18n/index.svelte'
  import { Button, Input, Modal, Select } from '../../ui'

  interface Props {
    open?: boolean
    engine: DbEngine
    users: DbUser[]
    onsubmit: (operation: DbOperation) => void
  }

  let { open = $bindable(false), engine, users, onsubmit }: Props = $props()

  let name = $state('')
  let owner = $state('')
  let submitted = $state(false)

  $effect(() => {
    if (!open) return
    name = ''
    owner = ''
    submitted = false
  })

  const error = $derived(
    DB_NAME.test(name.trim())
      ? undefined
      : t('Huruf kecil, angka, atau _, diawali huruf/_ (maks. 63).')
  )

  const ownerOptions = $derived([
    { value: '', label: 'postgres', description: t('Bawaan') },
    ...users
      .filter((u) => u.name !== 'postgres' && u.canLogin !== false)
      .map((u) => ({ value: u.name, label: u.name }))
  ])

  function submit(event: SubmitEvent): void {
    event.preventDefault()
    submitted = true
    if (error) return
    onsubmit({
      kind: 'createDatabase',
      name: name.trim(),
      ...(engine === 'postgresql' && owner ? { owner } : {})
    })
    open = false
  }
</script>

<Modal bind:open title={t('Buat database')} size="sm">
  <form id="create-db" class="flex flex-col gap-4" onsubmit={submit}>
    <Input
      label={t('Nama database')}
      placeholder="app_db"
      bind:value={name}
      spellcheck="false"
      autocomplete="off"
      error={submitted ? error : undefined}
      hint={engine === 'mysql' ? t('Memakai charset utf8mb4.') : t('Memakai encoding UTF-8.')}
    />
    {#if engine === 'postgresql'}
      <Select label={t('Pemilik')} bind:value={owner} options={ownerOptions} />
    {/if}
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>{t('Batal')}</Button>
    <Button variant="primary" type="submit" form="create-db" icon="plus">
      {t('Buat database')}
    </Button>
  {/snippet}
</Modal>

<script lang="ts">
  import type { DbOperation, DbUser } from '@shared/types'
  import { DB_PASSWORD_MAX, DB_PASSWORD_MIN } from '@shared/validation'
  import { t } from '../../../i18n/index.svelte'
  import { Button, Modal, PasswordInput } from '../../ui'

  interface Props {
    open?: boolean
    user: DbUser | null
    onsubmit: (operation: DbOperation) => void
  }

  let { open = $bindable(false), user, onsubmit }: Props = $props()

  let password = $state('')
  let submitted = $state(false)

  $effect(() => {
    if (!open) return
    password = ''
    submitted = false
  })

  const error = $derived(
    password.length < DB_PASSWORD_MIN
      ? t('Minimal {n} karakter.', { n: DB_PASSWORD_MIN })
      : password.length > DB_PASSWORD_MAX || /[\r\n]/.test(password)
        ? t('Password tidak valid.')
        : undefined
  )

  function submit(event: SubmitEvent): void {
    event.preventDefault()
    submitted = true
    if (error || !user) return
    onsubmit({ kind: 'setPassword', user: user.name, host: user.host, password })
    open = false
  }
</script>

<Modal
  bind:open
  size="sm"
  title={t('Ganti password')}
  description={user ? `User ${user.name}${user.host ? '@' + user.host : ''}` : ''}
>
  <form id="db-password" onsubmit={submit}>
    <PasswordInput
      label={t('Password baru')}
      bind:value={password}
      error={submitted ? error : undefined}
    />
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>{t('Batal')}</Button>
    <Button variant="primary" type="submit" form="db-password" icon="key">
      {t('Simpan password')}
    </Button>
  {/snippet}
</Modal>

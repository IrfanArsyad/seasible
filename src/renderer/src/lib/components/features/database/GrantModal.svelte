<script lang="ts">
  import type { DbDatabase, DbOperation, DbPrivilege, DbUser } from '@shared/types'
  import { PROTECTED_DATABASES, PROTECTED_DB_USERS } from '@shared/validation'
  import { tk } from '@shared/i18n'
  import { t } from '../../../i18n/index.svelte'
  import { Button, Icon, Modal, Select, type IconName } from '../../ui'

  interface Props {
    open?: boolean
    users: DbUser[]
    databases: DbDatabase[]
    /** Isi awal: `name@host` untuk user, nama untuk database. */
    presetUser?: string
    presetDatabase?: string
    onsubmit: (operation: DbOperation) => void
  }

  let {
    open = $bindable(false),
    users,
    databases,
    presetUser = '',
    presetDatabase = '',
    onsubmit
  }: Props = $props()

  const userKey = (u: DbUser): string => `${u.name}@${u.host ?? ''}`

  let user = $state('')
  let database = $state('')
  let privilege = $state<DbPrivilege>('all')

  $effect(() => {
    if (!open) return
    user = presetUser
    database = presetDatabase
    privilege = 'all'
  })

  const userOptions = $derived(
    users
      .filter((u) => !PROTECTED_DB_USERS.has(u.name))
      .map((u) => ({
        value: userKey(u),
        label: u.name,
        description: u.host ? `@${u.host}` : undefined
      }))
  )
  const databaseOptions = $derived(
    databases
      .filter((d) => !PROTECTED_DATABASES.has(d.name))
      .map((d) => ({ value: d.name, label: d.name }))
  )

  const choices: { id: DbPrivilege; label: string; description: string; icon: IconName }[] = [
    {
      id: 'all',
      label: tk('Akses penuh'),
      description: tk('Baca, tulis, dan ubah struktur tabel.'),
      icon: 'shieldCheck'
    },
    {
      id: 'readonly',
      label: tk('Hanya baca'),
      description: tk('Cocok untuk laporan atau backup.'),
      icon: 'eye'
    }
  ]

  function submit(event: SubmitEvent): void {
    event.preventDefault()
    const target = users.find((u) => userKey(u) === user)
    if (!target || !database) return
    onsubmit({ kind: 'grant', user: target.name, host: target.host, database, privilege })
    open = false
  }
</script>

<Modal
  bind:open
  title={t('Beri akses database')}
  description={t('Atur hak user pada satu database.')}
>
  <form id="grant-db" class="flex flex-col gap-4" onsubmit={submit}>
    <div class="grid gap-4 sm:grid-cols-2">
      <Select label="User" placeholder={t('Pilih user')} bind:value={user} options={userOptions} />
      <Select
        label="Database"
        placeholder={t('Pilih database')}
        bind:value={database}
        options={databaseOptions}
      />
    </div>
    <div class="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t('Jenis akses')}>
      {#each choices as choice (choice.id)}
        {@const active = privilege === choice.id}
        <button
          type="button"
          role="radio"
          aria-checked={active}
          onclick={() => (privilege = choice.id)}
          class={[
            'flex items-start gap-3 rounded-lg border p-3 text-left transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
            active
              ? 'border-primary-500/60 bg-primary-500/[0.07] ring-1 ring-primary-500/30'
              : 'border-border hover:border-white/15 hover:bg-white/[0.02]'
          ]}
        >
          <Icon
            name={choice.icon}
            size={16}
            class={active ? 'mt-0.5 text-primary-400' : 'mt-0.5 text-zinc-500'}
          />
          <span>
            <span class="block text-sm font-medium text-zinc-100">{t(choice.label)}</span>
            <span class="block text-xs text-zinc-500">{t(choice.description)}</span>
          </span>
        </button>
      {/each}
    </div>
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>{t('Batal')}</Button>
    <Button
      variant="primary"
      type="submit"
      form="grant-db"
      icon="shieldCheck"
      disabled={!user || !database}
    >
      {t('Beri akses')}
    </Button>
  {/snippet}
</Modal>

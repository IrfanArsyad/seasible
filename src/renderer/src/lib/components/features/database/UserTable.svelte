<script lang="ts">
  import type { DbEngine, DbUser } from '@shared/types'
  import { PROTECTED_DB_USERS } from '@shared/validation'
  import { t } from '../../../i18n/index.svelte'
  import {
    Badge,
    Button,
    Card,
    DataTable,
    DropdownMenu,
    EmptyState,
    Icon,
    type Column
  } from '../../ui'

  interface Props {
    engine: DbEngine
    users: DbUser[]
    busy?: boolean
    oncreate: () => void
    onpassword: (user: DbUser) => void
    ongrant: (user: DbUser) => void
    ondrop: (user: DbUser) => void
  }

  let { engine, users, busy = false, oncreate, onpassword, ongrant, ondrop }: Props = $props()

  const columns: Column[] = $derived([
    { key: 'name', label: 'User' },
    { key: 'attrs', label: t('Atribut') },
    { key: 'actions', label: '', class: 'w-12 text-right' }
  ])

  const key = (u: DbUser): string => `${u.name}@${u.host ?? ''}`
  const isSystem = (u: DbUser): boolean => PROTECTED_DB_USERS.has(u.name)
</script>

<Card title="User" description={t('{n} user di server ini', { n: users.length })} padded={false}>
  {#snippet actions()}
    <Button variant="primary" size="sm" icon="userPlus" disabled={busy} onclick={oncreate}>
      {t('Buat user')}
    </Button>
  {/snippet}

  <DataTable rows={users} {columns} rowKey={key}>
    {#snippet cell(user, column)}
      {#if column.key === 'name'}
        <div class="flex min-w-0 items-center gap-3">
          <span
            class={[
              'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold uppercase ring-1',
              isSystem(user)
                ? 'bg-white/[0.04] text-zinc-500 ring-white/10'
                : 'bg-primary-500/10 text-primary-300 ring-primary-500/25'
            ]}
          >
            {user.name.slice(0, 2)}
          </span>
          <div class="min-w-0">
            <p class="truncate font-medium text-zinc-100">{user.name}</p>
            {#if engine === 'mysql' && user.host}
              <p class="truncate font-mono text-[11px] text-zinc-500">@{user.host}</p>
            {/if}
          </div>
          {#if isSystem(user)}<Badge>{t('sistem')}</Badge>{/if}
        </div>
      {:else if column.key === 'attrs'}
        <div class="flex flex-wrap gap-1">
          {#if engine === 'postgresql'}
            {#if user.superuser}<Badge tone="warning">Superuser</Badge>{/if}
            {#if user.createDb}<Badge tone="info">Create DB</Badge>{/if}
            {#if user.canLogin}<Badge tone="success">Login</Badge>{:else}<Badge>
                {t('Tanpa login')}
              </Badge>{/if}
            {#if user.canLogin && user.hasPassword === false}
              <span
                title={t(
                  'Belum punya password. Hanya bisa login dari server lewat user Linux yang sama (sudo -u {name} psql). Pakai Ganti password untuk login dari aplikasi.',
                  { name: user.name }
                )}
              >
                <Badge>{t('Tanpa password')}</Badge>
              </span>
            {:else if user.hasPassword}
              <Badge tone="info">Password</Badge>
            {/if}
          {:else}
            <Badge tone={user.host === '%' ? 'warning' : 'neutral'}>
              {user.host === '%'
                ? t('Semua host')
                : user.host === 'localhost'
                  ? t('Lokal')
                  : t('Host khusus')}
            </Badge>
            {#if user.hasPassword}
              <Badge tone="info">Password</Badge>
            {:else if user.hasPassword === false && (user.host === 'localhost' || user.plugin === 'unix_socket' || user.plugin === 'auth_socket')}
              <span
                title={t(
                  'Tanpa password: hanya bisa login dari server lewat socket (sudo mariadb sebagai user Linux {name}).',
                  { name: user.name }
                )}
              >
                <Badge>{t('Login via sudo')}</Badge>
              </span>
            {:else if user.hasPassword === false}
              <Badge tone="warning">{t('Tanpa password')}</Badge>
            {/if}
          {/if}
        </div>
      {:else}
        <DropdownMenu
          items={[
            { heading: user.name },
            {
              label: t('Ganti password'),
              icon: 'key',
              onselect: () => onpassword(user),
              disabled: isSystem(user) || busy
            },
            {
              label: t('Beri akses database'),
              icon: 'shieldCheck',
              onselect: () => ongrant(user),
              disabled: isSystem(user) || busy
            },
            { separator: true },
            {
              label: t('Hapus user'),
              icon: 'trash',
              danger: true,
              onselect: () => ondrop(user),
              disabled: isSystem(user) || busy
            }
          ]}
        >
          {#snippet trigger(props)}
            <button
              {...props}
              type="button"
              aria-label={t('Aksi untuk {name}', { name: user.name })}
              class="inline-flex size-8 items-center justify-center rounded-md text-zinc-500 transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:ring-[3px] focus-visible:ring-ring state-open:bg-white/[0.06] state-open:text-zinc-100"
            >
              <Icon name="more" />
            </button>
          {/snippet}
        </DropdownMenu>
      {/if}
    {/snippet}
    {#snippet empty()}
      <EmptyState
        compact
        icon="users"
        title={t('Belum ada user')}
        description={t('Buat user pertama untuk aplikasi Anda.')}
      />
    {/snippet}
  </DataTable>
</Card>

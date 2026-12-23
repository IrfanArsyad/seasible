<script lang="ts">
  import type { DbDatabase, DbEngine } from '@shared/types'
  import { PROTECTED_DATABASES } from '@shared/validation'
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
    databases: DbDatabase[]
    busy?: boolean
    oncreate: () => void
    ongrant: (database: DbDatabase) => void
    ondrop: (database: DbDatabase) => void
  }

  let { engine, databases, busy = false, oncreate, ongrant, ondrop }: Props = $props()

  const columns: Column[] = $derived([
    { key: 'name', label: 'Database' },
    ...(engine === 'postgresql' ? [{ key: 'owner', label: t('Pemilik') }] : []),
    { key: 'actions', label: '', class: 'w-12 text-right' }
  ])

  const isSystem = (d: DbDatabase): boolean => PROTECTED_DATABASES.has(d.name)
</script>

<Card title="Database" description={t('{n} database', { n: databases.length })} padded={false}>
  {#snippet actions()}
    <Button size="sm" icon="plus" disabled={busy} onclick={oncreate}>
      {t('Buat database')}
    </Button>
  {/snippet}

  <DataTable rows={databases} {columns} rowKey={(d) => d.name}>
    {#snippet cell(db, column)}
      {#if column.key === 'name'}
        <div class="flex min-w-0 items-center gap-2.5">
          <Icon name="database" size={15} class={isSystem(db) ? 'text-zinc-600' : 'text-sky-400'} />
          <span class="truncate font-medium text-zinc-100">{db.name}</span>
          {#if isSystem(db)}<Badge>{t('sistem')}</Badge>{/if}
        </div>
      {:else if column.key === 'owner'}
        <span class="font-mono text-xs text-zinc-400">{db.owner ?? '-'}</span>
      {:else}
        <DropdownMenu
          items={[
            { heading: db.name },
            {
              label: t('Beri akses ke user'),
              icon: 'shieldCheck',
              onselect: () => ongrant(db),
              disabled: busy
            },
            { separator: true },
            {
              label: t('Hapus database'),
              icon: 'trash',
              danger: true,
              onselect: () => ondrop(db),
              disabled: isSystem(db) || busy
            }
          ]}
        >
          {#snippet trigger(props)}
            <button
              {...props}
              type="button"
              aria-label={t('Aksi untuk {name}', { name: db.name })}
              class="inline-flex size-8 items-center justify-center rounded-md text-zinc-500 transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:ring-[3px] focus-visible:ring-ring state-open:bg-white/[0.06] state-open:text-zinc-100"
            >
              <Icon name="more" />
            </button>
          {/snippet}
        </DropdownMenu>
      {/if}
    {/snippet}
    {#snippet empty()}
      <EmptyState compact icon="database" title={t('Belum ada database')} />
    {/snippet}
  </DataTable>
</Card>

<script lang="ts">
  import type { ContainerAction, InspectContainer } from '@shared/types'
  import { t } from '../../../../i18n/index.svelte'
  import { api } from '../../../../api/client'
  import { confirmDialog } from '../../../../stores/confirm.svelte'
  import { Badge, DataTable, EmptyState, Input, type Column, type MenuItem } from '../../../ui'
  import ActionOutput from './ActionOutput.svelte'
  import FilterChips from './FilterChips.svelte'
  import RowMenu from './RowMenu.svelte'
  import SectionFrame from './SectionFrame.svelte'
  import type { HostInspector } from './inspect.svelte'
  import { matches } from './tabs'

  let { inspector }: { inspector: HostInspector } = $props()

  let filter = $state<'all' | 'running' | 'stopped'>('all')
  let query = $state('')
  let busy = $state<string | null>(null)

  const columns: Column[] = $derived([
    { key: 'name', label: 'Container' },
    { key: 'image', label: 'Image', class: 'w-full max-w-0' },
    { key: 'status', label: t('Status'), class: 'w-44' },
    { key: 'usage', label: 'CPU / RAM', class: 'w-40 tabular-nums' },
    { key: 'ports', label: 'Port' },
    { key: 'actions', label: '', class: 'w-10 text-right' }
  ])

  const running = (c: InspectContainer): boolean => c.state === 'running'

  const rows = (all: InspectContainer[]): InspectContainer[] =>
    all.filter(
      (c) =>
        (filter === 'all' || (filter === 'running') === running(c)) &&
        matches(query, c.name, c.image, c.id)
    )

  async function act(c: InspectContainer, action: ContainerAction): Promise<void> {
    if (action === 'stop') {
      const ok = await confirmDialog.ask({
        title: t('Hentikan {name}?', { name: c.name }),
        message: t(
          'Container {name} ({image}) berhenti sampai dijalankan lagi. Bila restart policy-nya "always", Docker menjalankannya lagi saat reboot.',
          { name: c.name, image: c.image }
        ),
        confirmLabel: t('Hentikan'),
        danger: true
      })
      if (!ok) return
    }
    busy = c.id
    await inspector.act(() => api.monitoring.containerAction(inspector.hostId, c.id, action), {
      reload: action === 'logs' ? undefined : 'docker',
      quiet: action === 'logs'
    })
    busy = null
  }

  const menu = (c: InspectContainer): MenuItem[] => [
    { heading: c.name },
    { label: t('Lihat log'), icon: 'file', onselect: () => act(c, 'logs') },
    { separator: true },
    running(c)
      ? { label: t('Restart'), icon: 'refresh', onselect: () => act(c, 'restart') }
      : { label: t('Jalankan'), icon: 'play', onselect: () => act(c, 'start') },
    ...(running(c)
      ? [
          {
            label: t('Hentikan'),
            icon: 'stop' as const,
            danger: true,
            onselect: () => act(c, 'stop')
          }
        ]
      : [])
  ]

  /** `0.0.0.0:8080->80/tcp, [::]:8080->80/tcp` menjadi `8080→80`. */
  const ports = (value: string): string =>
    [
      ...new Set(
        value
          .split(',')
          .map((p) => /:(\d+)->(\d+)/.exec(p))
          .filter((m): m is RegExpExecArray => Boolean(m))
          .map((m) => `${m[1]}→${m[2]}`)
      )
    ].join(', ')
</script>

<SectionFrame {inspector} section="docker">
  {#snippet toolbar(data)}
    {@const all = data.docker?.containers ?? []}
    {#if all.length}
      <FilterChips
        bind:value={filter}
        options={[
          { id: 'all', label: t('Semua'), count: all.length },
          { id: 'running', label: t('Berjalan'), count: all.filter(running).length },
          { id: 'stopped', label: t('Berhenti'), count: all.filter((c) => !running(c)).length }
        ]}
      />
      <Input
        icon="search"
        placeholder={t('Cari container')}
        bind:value={query}
        class="w-48"
        aria-label={t('Cari container')}
      />
    {/if}
  {/snippet}
  {#snippet children(data)}
    {#if !data.docker?.installed}
      <EmptyState
        compact
        icon="package"
        title={t('Docker tidak terpasang')}
        description={t(
          'Pasang Docker dari halaman Paket bila server ini akan menjalankan container.'
        )}
      />
    {:else if !data.docker.accessible}
      <EmptyState
        compact
        icon="lock"
        title={t('Tidak bisa membaca Docker')}
        description={t(
          'User SSH bukan anggota group docker dan sudo meminta password. Simpan password sudo di Inventory.'
        )}
      />
    {:else}
      {#if inspector.result}
        <ActionOutput result={inspector.result} onclose={() => (inspector.result = null)} />
      {/if}
      <div class="overflow-hidden rounded-lg border border-border">
        <DataTable dense rows={rows(data.docker.containers)} {columns} rowKey={(c) => c.id}>
          {#snippet cell(c, column)}
            {#if column.key === 'name'}
              <span class="flex items-center gap-2">
                <span
                  class={[
                    'size-1.5 shrink-0 rounded-full',
                    running(c) ? 'bg-emerald-400' : 'bg-zinc-600'
                  ]}
                ></span>
                <span class="truncate font-mono text-xs text-zinc-100">{c.name}</span>
              </span>
            {:else if column.key === 'image'}
              <span class="block truncate font-mono text-xs text-zinc-400" title={c.image}>
                {c.image}
              </span>
            {:else if column.key === 'status'}
              <Badge
                tone={running(c)
                  ? 'success'
                  : /Exited \((?!0\))/.test(c.status)
                    ? 'danger'
                    : 'neutral'}
              >
                {c.status}
              </Badge>
            {:else if column.key === 'usage'}
              {#if running(c) && c.cpu}
                <span class="text-zinc-200">{c.cpu}</span>
                <span class="ml-1 text-[11px] text-zinc-500">{c.memory.split(' / ')[0]}</span>
              {:else}
                <span class="text-zinc-600">–</span>
              {/if}
            {:else if column.key === 'ports'}
              <span class="font-mono text-xs text-zinc-400">{ports(c.ports) || '–'}</span>
            {:else}
              <RowMenu
                label={t('Aksi untuk {name}', { name: c.name })}
                busy={busy === c.id}
                items={menu(c)}
              />
            {/if}
          {/snippet}
          {#snippet empty()}
            <EmptyState compact icon="package" title={t('Tidak ada container')} />
          {/snippet}
        </DataTable>
      </div>
    {/if}
  {/snippet}
</SectionFrame>

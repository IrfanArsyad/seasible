<script lang="ts">
  import type { InspectPort } from '@shared/types'
  import { formatKb } from '../../../../utils/format'
  import { Badge, DataTable, EmptyState, SectionLabel, type Column } from '../../../ui'
  import FilterChips from './FilterChips.svelte'
  import SectionFrame from './SectionFrame.svelte'
  import type { HostInspector } from './inspect.svelte'

  let { inspector }: { inspector: HostInspector } = $props()

  let scope = $state<'all' | 'public' | 'local'>('all')

  const portColumns: Column[] = [
    { key: 'port', label: 'Port', class: 'w-20 tabular-nums' },
    { key: 'proto', label: 'Protokol', class: 'w-20' },
    { key: 'address', label: 'Alamat' },
    { key: 'scope', label: 'Akses', class: 'w-24' },
    { key: 'process', label: 'Proses' }
  ]
  const ifaceColumns: Column[] = [
    { key: 'name', label: 'Interface', class: 'w-32' },
    { key: 'state', label: 'Status', class: 'w-20' },
    { key: 'addresses', label: 'Alamat', class: 'w-full max-w-0' },
    { key: 'rx', label: 'Diterima', class: 'w-24 text-right tabular-nums' },
    { key: 'tx', label: 'Dikirim', class: 'w-24 text-right tabular-nums' }
  ]

  /** Nama layanan umum untuk port terkenal, supaya mudah dikenali. */
  const KNOWN: Record<number, string> = {
    22: 'SSH',
    25: 'SMTP',
    53: 'DNS',
    80: 'HTTP',
    443: 'HTTPS',
    3000: 'App',
    3306: 'MySQL',
    5432: 'PostgreSQL',
    6379: 'Redis',
    8080: 'HTTP alt',
    27017: 'MongoDB',
    51820: 'WireGuard'
  }

  const filtered = (ports: InspectPort[]): InspectPort[] =>
    ports.filter((p) => scope === 'all' || (scope === 'local' ? p.local : !p.local))
</script>

<SectionFrame {inspector} section="network">
  {#snippet toolbar(data)}
    {@const ports = data.ports ?? []}
    <FilterChips
      bind:value={scope}
      options={[
        { id: 'all', label: 'Semua port', count: ports.length },
        { id: 'public', label: 'Terbuka keluar', count: ports.filter((p) => !p.local).length },
        { id: 'local', label: 'Hanya lokal', count: ports.filter((p) => p.local).length }
      ]}
    />
  {/snippet}
  {#snippet children(data)}
    <dl class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {#each [['Gateway', data.gateway || '–'], ['DNS', data.dns?.join(', ') || '–'], ['Koneksi TCP aktif', String(data.connections ?? 0)], ['Interface aktif', String(data.interfaces?.filter((i) => i.state === 'UP').length ?? 0)]] as [label, value] (label)}
        <div class="rounded-lg border border-border px-3 py-2.5">
          <dt class="text-[11px] text-zinc-500">{label}</dt>
          <dd class="mt-0.5 truncate font-mono text-[13px] text-zinc-100" title={value}>
            {value}
          </dd>
        </div>
      {/each}
    </dl>

    <section class="flex flex-col gap-2">
      <SectionLabel>Port yang mendengarkan</SectionLabel>
      <div class="overflow-hidden rounded-lg border border-border">
        <DataTable
          dense
          rows={filtered(data.ports ?? [])}
          columns={portColumns}
          rowKey={(p) => `${p.proto}:${p.address}:${p.port}`}
        >
          {#snippet cell(p, column)}
            {#if column.key === 'port'}
              <span class="font-mono text-zinc-100">{p.port}</span>
              {#if KNOWN[p.port]}
                <span class="ml-1 text-[11px] text-zinc-500">{KNOWN[p.port]}</span>
              {/if}
            {:else if column.key === 'proto'}
              <span class="text-xs text-zinc-400 uppercase">{p.proto}</span>
            {:else if column.key === 'address'}
              <span class="font-mono text-xs text-zinc-300">{p.address}</span>
            {:else if column.key === 'scope'}
              <Badge tone={p.local ? 'neutral' : 'info'}>{p.local ? 'Lokal' : 'Publik'}</Badge>
            {:else}
              {#if p.process}
                <span class="font-mono text-xs text-zinc-200">{p.process}</span>
                <span class="ml-1 text-[11px] text-zinc-500">{p.pid}</span>
              {:else}
                <span class="text-[11px] text-zinc-600">
                  {data.root ? '–' : 'butuh root'}
                </span>
              {/if}
            {/if}
          {/snippet}
          {#snippet empty()}
            <EmptyState compact icon="network" title="Tidak ada port yang mendengarkan" />
          {/snippet}
        </DataTable>
      </div>
      <p class="text-[11px] text-zinc-600">
        "Publik" berarti port mendengarkan di semua alamat atau alamat luar. Apakah benar bisa
        diakses dari internet tergantung firewall (lihat tab Keamanan).
      </p>
    </section>

    <section class="flex flex-col gap-2">
      <SectionLabel>Interface</SectionLabel>
      <div class="overflow-hidden rounded-lg border border-border">
        <DataTable dense rows={data.interfaces ?? []} columns={ifaceColumns} rowKey={(i) => i.name}>
          {#snippet cell(i, column)}
            {#if column.key === 'name'}
              <span class="font-mono text-xs text-zinc-100">{i.name}</span>
            {:else if column.key === 'state'}
              <Badge tone={i.state === 'UP' ? 'success' : 'neutral'}>{i.state || '?'}</Badge>
            {:else if column.key === 'addresses'}
              <span
                class="block truncate font-mono text-xs text-zinc-300"
                title={i.addresses.join(', ')}
              >
                {i.addresses.join(', ') || '–'}
              </span>
            {:else if column.key === 'rx'}
              {formatKb(i.rxBytes / 1024)}
            {:else}
              {formatKb(i.txBytes / 1024)}
            {/if}
          {/snippet}
        </DataTable>
      </div>
    </section>
  {/snippet}
</SectionFrame>

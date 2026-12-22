<script lang="ts">
  import type { CloudflareDnsRecord, CloudflareDnsType, CloudflareZone } from '@shared/types'
  import { cloudflare } from '../../../stores/cloudflare.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { Alert, Badge, Button, Card, Icon, Input, Select, Skeleton, Switch } from '../../ui'
  import DnsRecordModal from './DnsRecordModal.svelte'
  import { TUNNEL_STATUS } from './status'

  let { zone }: { zone: CloudflareZone } = $props()

  const EDITABLE = new Set(['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS'])
  const TYPE_TONE: Record<string, string> = {
    A: 'text-sky-300 bg-sky-500/10 border-sky-500/25',
    AAAA: 'text-indigo-300 bg-indigo-500/10 border-indigo-500/25',
    CNAME: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25',
    MX: 'text-amber-300 bg-amber-500/10 border-amber-500/25',
    TXT: 'text-zinc-300 bg-white/[0.04] border-white/10'
  }
  const SSL_OPTIONS = [
    { value: 'off', label: 'Off', description: 'Tanpa HTTPS (tidak disarankan)' },
    { value: 'flexible', label: 'Flexible', description: 'HTTPS ke pengunjung, HTTP ke server' },
    { value: 'full', label: 'Full', description: 'HTTPS ke server, sertifikat apa saja' },
    { value: 'strict', label: 'Full (strict)', description: 'HTTPS ke server, sertifikat valid' }
  ]

  let query = $state('')
  let typeFilter = $state('all')
  let editing = $state<CloudflareDnsRecord | null>(null)
  let modalOpen = $state(false)
  let toggling = $state<string | null>(null)
  let purging = $state(false)

  const suffix = $derived(`.${zone.name}`)
  /** Semua tunnel beserta rute yang memakai domain ini. */
  const inZone = (host: string | undefined): boolean =>
    !!host && (host === zone.name || host.endsWith(`.${zone.name}`))
  const zoneTunnels = $derived(
    cloudflare.tunnels
      .map((t) => ({
        tunnel: t,
        routes: (cloudflare.allRoutes[t.id] ?? []).filter((r) => inZone(r.hostname))
      }))
      // Satu tunnel saja: tetap tampil walau belum ada rute, supaya mudah ditambah.
      .filter((t) => t.routes.length || cloudflare.tunnels.length === 1)
  )
  /** Tunnel yang hanya terlihat dari DNS (token belum bisa membacanya). */
  const zoneHidden = $derived(
    (cloudflare.insight?.hidden ?? [])
      .map((h) => ({ item: h, hosts: h.hostnames.filter(inZone) }))
      .filter((h) => h.hosts.length)
  )

  function manageTunnel(id: string): void {
    cloudflare.tab = 'tunnels'
    void attempt(() => cloudflare.select(id))
  }
  const typeOptions = $derived([
    { value: 'all', label: `Semua jenis (${cloudflare.records.length})` },
    ...[...new Set(cloudflare.records.map((r) => r.type))].map((t) => ({
      value: t,
      label: `${t} (${cloudflare.records.filter((r) => r.type === t).length})`
    }))
  ])
  const visible = $derived.by(() => {
    const q = query.trim().toLowerCase()
    // Urutan dari server per jenis; di dalam jenis yang sama, domain utama (@) paling atas.
    const order = [...new Set(cloudflare.records.map((r) => r.type))]
    return cloudflare.records
      .filter(
        (r) =>
          (typeFilter === 'all' || r.type === typeFilter) &&
          (!q || `${r.name} ${r.content} ${r.comment ?? ''}`.toLowerCase().includes(q))
      )
      .sort(
        (a, b) =>
          order.indexOf(a.type) - order.indexOf(b.type) ||
          Number(b.name === zone.name) - Number(a.name === zone.name) ||
          a.name.localeCompare(b.name)
      )
  })

  function shortName(name: string): string {
    if (!name || name === zone.name) return name ? '@' : ''
    return name.endsWith(suffix) ? name.slice(0, -suffix.length) : name
  }

  /** Penanda tujuan record: server di Inventory atau tunnel Cloudflare. */
  function targetOf(
    record: CloudflareDnsRecord
  ): { icon: 'server' | 'cloud'; label: string } | null {
    const host = inventory.hosts.find((h) => h.address === record.content)
    if (host) return { icon: 'server', label: host.name }
    const tunnel = cloudflare.tunnels.find((t) => record.content === `${t.id}.cfargotunnel.com`)
    if (tunnel) return { icon: 'cloud', label: `tunnel ${tunnel.name}` }
    if ((record.content ?? '').endsWith('.cfargotunnel.com'))
      return { icon: 'cloud', label: 'tunnel' }
    return null
  }

  function ttlLabel(ttl: number): string {
    if (ttl === 1) return 'Auto'
    if (ttl % 86400 === 0) return `${ttl / 86400} hr`
    if (ttl % 3600 === 0) return `${ttl / 3600} jam`
    if (ttl % 60 === 0) return `${ttl / 60} mnt`
    return `${ttl} dtk`
  }

  function add(): void {
    editing = null
    modalOpen = true
  }

  function edit(record: CloudflareDnsRecord): void {
    editing = record
    modalOpen = true
  }

  async function toggleProxy(record: CloudflareDnsRecord): Promise<void> {
    toggling = record.id
    await attempt(() =>
      cloudflare.saveDns({
        id: record.id,
        type: record.type as CloudflareDnsType,
        name: record.name,
        content: record.content,
        proxied: !record.proxied,
        ttl: 1,
        priority: record.priority,
        comment: record.comment
      })
    )
    toggling = null
  }

  async function remove(record: CloudflareDnsRecord): Promise<void> {
    const tunnel = (record.content ?? '').endsWith('.cfargotunnel.com')
    const ok = await confirmDialog.ask({
      title: 'Hapus record DNS?',
      message: `${record.type} ${record.name} → ${record.content} dihapus dari Cloudflare. ${
        tunnel
          ? 'Domain ini tidak bisa diakses lagi lewat tunnel; hapus juga rutenya di tab Tunnel bila tidak dipakai.'
          : 'Domain yang memakai record ini berhenti mengarah ke tujuannya.'
      }`,
      confirmLabel: 'Hapus',
      danger: true
    })
    if (!ok) return
    const done = await attempt(async () => {
      await cloudflare.deleteDns(record.id)
      return true
    })
    if (done) toast.success(`Record ${record.name} dihapus.`)
  }

  async function purge(): Promise<void> {
    const ok = await confirmDialog.ask({
      title: 'Kosongkan cache?',
      message: `Seluruh cache Cloudflare untuk ${zone.name} dihapus. Pengunjung berikutnya mengambil versi terbaru dari server; beban server naik sebentar.`,
      confirmLabel: 'Kosongkan cache'
    })
    if (!ok) return
    purging = true
    await attempt(() => cloudflare.purgeCache(), 'Cache Cloudflare dikosongkan.')
    purging = false
  }

  async function copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text)
    toast.success('Disalin.')
  }
</script>

<div class="flex min-w-0 flex-col gap-6">
  <Card padded={false}>
    <div class="flex flex-wrap items-start gap-4 px-5 py-4">
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <h2 class="truncate text-base font-semibold text-zinc-50">{zone.name}</h2>
          {#if zone.status === 'active'}
            <Badge tone="success" dot>Aktif</Badge>
          {:else if zone.status === 'pending'}
            <Badge tone="warning" dot>Menunggu name server</Badge>
          {:else}
            <Badge>{zone.status}</Badge>
          {/if}
          {#if zone.paused}<Badge tone="warning">Dijeda</Badge>{/if}
        </div>
        <p class="mt-1 text-xs text-zinc-500">
          {zone.plan ?? 'Paket tidak diketahui'} · {cloudflare.recordsError
            ? 'record DNS belum terbaca'
            : `${cloudflare.records.length} record DNS`}
        </p>
      </div>
      <a
        class="inline-flex items-center gap-1.5 text-xs text-primary-400 hover:underline"
        href={`https://dash.cloudflare.com/?to=/:account/${zone.name}`}
        target="_blank"
        rel="noreferrer"
      >
        Buka di dashboard <Icon name="external" size={12} />
      </a>
    </div>

    {#if zone.status !== 'active' && zone.nameServers?.length}
      <div class="border-t border-border px-5 py-4">
        <Alert tone="warning" title="Domain belum memakai name server Cloudflare">
          Ganti name server di tempat Anda membeli domain (registrar) menjadi dua alamat di bawah.
          Setelah tersimpan, aktif dalam beberapa menit sampai 24 jam.
          <div class="mt-2 flex flex-wrap gap-2">
            {#each zone.nameServers as ns (ns)}
              <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-md border border-border bg-white/[0.03] px-2 py-1 font-mono text-xs text-zinc-200 hover:bg-white/[0.06]"
                onclick={() => copy(ns)}
              >
                {ns}
                <Icon name="copy" size={12} class="text-zinc-500" />
              </button>
            {/each}
          </div>
          {#if zone.originalNameServers?.length}
            <p class="mt-2 text-xs text-zinc-500">
              Saat ini: {zone.originalNameServers.join(', ')}
            </p>
          {/if}
        </Alert>
      </div>
    {/if}

    <div
      class="grid gap-4 border-t border-border px-5 py-4 sm:grid-cols-[1fr_auto_auto] sm:items-end"
    >
      {#if cloudflare.settings && !cloudflare.settings.permissionHint}
        <Select
          label="Mode SSL/TLS"
          options={SSL_OPTIONS}
          value={cloudflare.settings.ssl ?? 'full'}
          onchange={(v) => void attempt(() => cloudflare.setSetting('ssl', v), 'Mode SSL diubah.')}
          hint={cloudflare.settings.ssl === 'flexible'
            ? 'Flexible bisa membuat redirect tanpa henti bila server juga memaksa HTTPS. Pakai Full (strict) bila server punya sertifikat.'
            : undefined}
        />
        <div class="pb-1.5">
          <Switch
            label="Selalu HTTPS"
            checked={cloudflare.settings.alwaysUseHttps ?? false}
            onchange={(v) =>
              void attempt(
                () => cloudflare.setSetting('always_use_https', v),
                'Pengaturan disimpan.'
              )}
          />
        </div>
      {:else if cloudflare.settings?.permissionHint}
        <p class="text-xs leading-relaxed text-zinc-500">{cloudflare.settings.permissionHint}</p>
        <span></span>
      {:else}
        <Skeleton class="h-9" />
        <span></span>
      {/if}
      <Button icon="refresh" loading={purging} onclick={purge}>Kosongkan cache</Button>
    </div>
  </Card>

  <Card padded={false}>
    <div class="flex items-center gap-2 border-b border-border px-4 py-3">
      <p class="mr-auto text-sm font-semibold text-zinc-50">Tunnel</p>
      <span class="text-xs text-zinc-500">Rute yang memakai {zone.name}</span>
    </div>
    {#if !zoneTunnels.length && !zoneHidden.length}
      <p class="px-4 py-5 text-[13px] text-zinc-500">
        {cloudflare.tunnels.length ? 'Belum ada rute tunnel di domain ini.' : 'Belum ada tunnel.'}
        Tambahkan di tab Tunnel, atau minta Asisten AI: "online-kan aplikasi di port 3000 ke app.{zone.name}".
      </p>
    {:else}
      <div class="divide-y divide-border/60">
        {#each zoneTunnels as { tunnel, routes } (tunnel.id)}
          {@const status = TUNNEL_STATUS[tunnel.status] ?? TUNNEL_STATUS.inactive}
          <div class="flex flex-wrap items-start gap-3 px-4 py-3">
            <div class="flex w-48 min-w-0 items-center gap-2">
              <span class={['size-2 shrink-0 rounded-full', status.dot]}></span>
              <span class="min-w-0">
                <span class="block truncate text-[13px] font-medium text-zinc-100">
                  {tunnel.name}
                </span>
                <span class="block truncate text-[11px] text-zinc-500">
                  {status.label}{tunnel.connectors.length
                    ? ` · ${[...new Set(tunnel.connectors.map((c) => c.originIp))].join(', ')}`
                    : ''}
                </span>
              </span>
            </div>
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              {#each routes as route, i (`${route.hostname}|${route.path ?? ''}|${i}`)}
                <span class="flex min-w-0 items-center gap-2 font-mono text-xs">
                  <span class="truncate text-zinc-200">{route.hostname}</span>
                  {#if route.path}<span class="shrink-0 text-zinc-500">path {route.path}</span>{/if}
                  <Icon name="arrowRight" size={12} class="shrink-0 text-zinc-600" />
                  <span class="truncate text-zinc-400">{route.service}</span>
                </span>
              {:else}
                <span class="text-xs text-zinc-500">Belum ada rute di domain ini.</span>
              {/each}
            </div>
            <Button size="sm" variant="ghost" onclick={() => manageTunnel(tunnel.id)}>
              Kelola
            </Button>
          </div>
        {/each}
        {#each zoneHidden as { item, hosts } (item.id)}
          <div class="flex flex-wrap items-start gap-3 px-4 py-3">
            <div class="flex w-48 min-w-0 items-center gap-2">
              <Icon
                name={item.state === 'no-access' ? 'lock' : 'cloud'}
                size={13}
                class={[
                  'shrink-0',
                  item.state === 'no-access' ? 'text-amber-400' : 'text-zinc-500'
                ]}
              />
              <span class="min-w-0">
                <span class="block truncate font-mono text-[13px] font-medium text-zinc-100">
                  {item.id.slice(0, 8)}
                </span>
                <span class="block truncate text-[11px] text-zinc-500">
                  {item.state === 'no-access' ? 'Butuh izin token' : 'Tunnel tidak ada'}
                </span>
              </span>
            </div>
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              {#each hosts as host (host)}
                <span class="truncate font-mono text-xs text-zinc-200">{host}</span>
              {/each}
            </div>
            <Button size="sm" variant="ghost" onclick={() => cloudflare.selectHidden(item.id)}>
              Lihat
            </Button>
          </div>
        {/each}
      </div>
    {/if}
  </Card>

  <Card padded={false}>
    <div class="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
      <p class="mr-auto text-sm font-semibold text-zinc-50">Record DNS</p>
      <Input bind:value={query} icon="search" placeholder="Cari nama atau isi…" class="w-56" />
      <Select options={typeOptions} bind:value={typeFilter} triggerClass="w-40" />
      <Button variant="primary" icon="plus" onclick={add}>Tambah record</Button>
    </div>

    {#if cloudflare.recordsError}
      {@const needsPermission = cloudflare.recordsError.startsWith('Token belum punya izin')}
      <div class="p-4">
        <Alert
          tone="warning"
          icon="lock"
          title={needsPermission ? 'Token belum punya izin DNS' : 'Record DNS tidak bisa dibaca'}
        >
          {#if needsPermission}
            <p>Tokennya masih sah, hanya izin Zone › DNS yang belum ada. Tambahkan izinnya:</p>
            <ol class="mt-1.5 list-decimal space-y-0.5 pl-5">
              <li>Buka dash.cloudflare.com › My Profile › API Tokens, klik Edit pada token ini.</li>
              <li>Di Permissions, tambah baris <b>Zone › DNS › Edit</b>.</li>
              <li>Di Zone Resources, pilih Include › All zones.</li>
              <li>Continue to summary › Update token, lalu klik Cek ulang di sini.</li>
            </ol>
            <p class="mt-1.5 text-xs opacity-80">
              Token tidak perlu diganti atau ditempel ulang di Seasible.
            </p>
          {:else}
            <p>{cloudflare.recordsError}</p>
          {/if}
          {#snippet action()}
            <Button
              size="sm"
              variant="soft"
              icon="refresh"
              loading={cloudflare.recordsLoading}
              onclick={() => cloudflare.loadZone()}
            >
              Cek ulang
            </Button>
          {/snippet}
        </Alert>
      </div>
    {:else if cloudflare.recordsLoading && !cloudflare.records.length}
      <div class="flex flex-col gap-2 p-4">
        <Skeleton class="h-9" />
        <Skeleton class="h-9" />
        <Skeleton class="h-9" />
      </div>
    {:else if !visible.length}
      <p class="px-4 py-8 text-center text-[13px] text-zinc-500">
        {cloudflare.records.length
          ? 'Tidak ada record yang cocok.'
          : 'Belum ada record DNS. Klik Tambah record untuk mengarahkan domain ke server.'}
      </p>
    {:else}
      <div class="overflow-x-auto">
        <table class="w-full text-left text-[13px]">
          <thead class="text-[11px] tracking-wide text-zinc-500 uppercase">
            <tr class="border-b border-border">
              <th class="w-20 px-4 py-2 font-medium">Jenis</th>
              <th class="px-2 py-2 font-medium">Nama</th>
              <th class="px-2 py-2 font-medium">Isi</th>
              <th class="w-28 px-2 py-2 font-medium">Proxy</th>
              <th class="w-16 px-2 py-2 font-medium">TTL</th>
              <th class="w-20 px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {#each visible as record (record.id)}
              {@const target = targetOf(record)}
              {@const editable = EDITABLE.has(record.type)}
              <tr class="group border-b border-border/60 last:border-0 hover:bg-white/[0.02]">
                <td class="px-4 py-2">
                  <span
                    class={[
                      'inline-flex h-5 items-center rounded border px-1.5 font-mono text-[11px] font-medium',
                      TYPE_TONE[record.type] ?? 'border-white/10 bg-white/[0.04] text-zinc-400'
                    ]}
                  >
                    {record.type}
                  </span>
                </td>
                <td class="max-w-[220px] px-2 py-2">
                  <span class="block truncate font-mono text-zinc-100" title={record.name}>
                    {shortName(record.name)}
                  </span>
                  {#if record.comment}
                    <span class="block truncate text-[11px] text-zinc-500">{record.comment}</span>
                  {/if}
                </td>
                <td class="max-w-[340px] px-2 py-2">
                  <span class="flex min-w-0 items-center gap-2">
                    {#if record.priority !== undefined && record.type === 'MX'}
                      <span class="shrink-0 font-mono text-[11px] text-zinc-500">
                        {record.priority}
                      </span>
                    {/if}
                    <span class="truncate font-mono text-zinc-300" title={record.content}>
                      {record.content}
                    </span>
                    {#if target}
                      <span
                        class="inline-flex shrink-0 items-center gap-1 rounded bg-primary-500/10 px-1.5 py-px text-[11px] text-primary-300"
                      >
                        <Icon name={target.icon} size={11} />{target.label}
                      </span>
                    {/if}
                  </span>
                </td>
                <td class="px-2 py-2">
                  {#if record.proxiable}
                    <button
                      type="button"
                      class={[
                        'inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs whitespace-nowrap transition-colors disabled:opacity-50',
                        record.proxied
                          ? 'text-orange-400 hover:bg-orange-500/10'
                          : 'text-zinc-500 hover:bg-white/[0.05]'
                      ]}
                      disabled={!editable || toggling === record.id}
                      title={record.proxied
                        ? 'Lewat Cloudflare. Klik untuk DNS saja.'
                        : 'DNS saja. Klik untuk lewat Cloudflare.'}
                      onclick={() => toggleProxy(record)}
                    >
                      <Icon name="cloud" size={14} />
                      {record.proxied ? 'Proxy' : 'DNS saja'}
                    </button>
                  {:else}
                    <span class="text-xs text-zinc-600">–</span>
                  {/if}
                </td>
                <td class="px-2 py-2 text-xs text-zinc-500">{ttlLabel(record.ttl)}</td>
                <td class="px-4 py-2">
                  <span
                    class="flex justify-end gap-0.5 opacity-60 transition-opacity group-hover:opacity-100"
                  >
                    {#if editable}
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        icon="pencil"
                        tooltip="Ubah"
                        onclick={() => edit(record)}
                      />
                    {/if}
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      icon="trash"
                      tooltip="Hapus"
                      onclick={() => remove(record)}
                    />
                  </span>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </Card>
</div>

<DnsRecordModal bind:open={modalOpen} record={editing} zone={zone.name} />

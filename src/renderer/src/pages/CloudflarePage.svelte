<script lang="ts">
  import { t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'
  import CloudflareConnect from '../lib/components/features/cloudflare/CloudflareConnect.svelte'
  import HiddenTunnelDetail from '../lib/components/features/cloudflare/HiddenTunnelDetail.svelte'
  import TunnelAccessAlert from '../lib/components/features/cloudflare/TunnelAccessAlert.svelte'
  import TunnelDetail from '../lib/components/features/cloudflare/TunnelDetail.svelte'
  import ZoneDetail from '../lib/components/features/cloudflare/ZoneDetail.svelte'
  import { TUNNEL_STATUS } from '../lib/components/features/cloudflare/status'
  import Page from '../lib/components/layout/Page.svelte'
  import {
    Badge,
    Button,
    Card,
    EmptyState,
    Icon,
    Input,
    Select,
    Skeleton,
    Tabs
  } from '../lib/components/ui'
  import { cloudflare } from '../lib/stores/cloudflare.svelte'
  import { confirmDialog } from '../lib/stores/confirm.svelte'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { attempt } from '../lib/utils/action'

  let creating = $state(false)
  let newName = $state('')
  let busy = $state(false)
  let zoneQuery = $state('')

  const hidden = $derived(cloudflare.insight?.hidden ?? [])
  const tabs = $derived([
    { id: 'domains' as const, label: t('Domain & DNS'), count: cloudflare.zones.length },
    {
      id: 'tunnels' as const,
      label: t('Tunnel'),
      count: cloudflare.tunnels.length + hidden.length
    }
  ])
  const zoneList = $derived(
    cloudflare.zones.filter((z) => (z.name ?? '').includes(zoneQuery.trim().toLowerCase()))
  )

  const connected = $derived(cloudflare.status?.connected ?? false)
  const accountOptions = $derived(
    (cloudflare.status?.accounts ?? []).map((a) => ({ value: a.id, label: a.name }))
  )

  onMount(() => {
    void attempt(() => Promise.all([cloudflare.loadStatus(), inventory.load()]))
  })

  async function createTunnel(): Promise<void> {
    busy = true
    const ok = await attempt(() => cloudflare.createTunnel(newName.trim()), t('Tunnel dibuat.'))
    busy = false
    if (ok === undefined) return
    newName = ''
    creating = false
  }

  async function disconnect(): Promise<void> {
    const ok = await confirmDialog.ask({
      title: t('Putuskan Cloudflare?'),
      message: t(
        'Token dihapus dari komputer ini. Tunnel, rute, dan DNS di Cloudflare tidak diubah dan server tetap tersambung.'
      ),
      confirmLabel: t('Putuskan')
    })
    if (ok) await attempt(() => cloudflare.disconnect())
  }
</script>

<Page
  title={t('Cloudflare')}
  description={t(
    'Kelola domain dan DNS di Cloudflare, atur SSL, dan online-kan aplikasi di server lewat Cloudflare Tunnel tanpa membuka port.'
  )}
>
  {#snippet actions()}
    {#if connected}
      {#if accountOptions.length > 1}
        <Select
          aria-label={t('Akun Cloudflare')}
          options={accountOptions}
          value={cloudflare.status?.account?.id ?? ''}
          onchange={(id) => void attempt(() => cloudflare.selectAccount(id))}
          triggerClass="w-48"
        />
      {/if}
      <Button
        icon="refresh"
        loading={cloudflare.loading}
        onclick={() => void attempt(() => cloudflare.refresh())}
      >
        {t('Perbarui')}
      </Button>
      <Button variant="ghost" icon="plug" onclick={disconnect}>{t('Putuskan')}</Button>
    {/if}
  {/snippet}

  {#if !cloudflare.status}
    <Skeleton class="h-64 w-full" />
  {:else if !connected}
    <CloudflareConnect />
  {:else}
    <Tabs {tabs} bind:active={cloudflare.tab} class="mb-5" />
    {#if cloudflare.tab === 'domains'}
      <div class="grid min-w-0 items-start gap-6 lg:grid-cols-[280px_1fr]">
        <Card padded={false}>
          <div class="border-b border-border px-4 py-3">
            <p class="text-sm font-semibold text-zinc-50">{t('Domain')}</p>
            <p class="truncate text-[11px] text-zinc-500">{cloudflare.status.account?.name}</p>
          </div>
          {#if cloudflare.zones.length > 6}
            <div class="border-b border-border p-2">
              <Input bind:value={zoneQuery} icon="search" placeholder={t('Cari domain…')} />
            </div>
          {/if}
          {#if cloudflare.loading && !cloudflare.zones.length}
            <div class="flex flex-col gap-2 p-3">
              <Skeleton class="h-10" />
              <Skeleton class="h-10" />
            </div>
          {:else if !cloudflare.zones.length}
            <p class="px-4 py-6 text-center text-[13px] text-zinc-500">
              {t(
                'Belum ada domain yang bisa dibaca token ini. Tambahkan domain di dashboard Cloudflare, atau pastikan Zone Resources token mencakup domain Anda.'
              )}
            </p>
          {:else}
            <div class="flex flex-col p-1.5">
              {#each zoneList as zone (zone.id)}
                {@const selected = zone.id === cloudflare.selectedZoneId}
                <button
                  type="button"
                  class={[
                    'flex items-center gap-3 rounded-md px-3 py-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    selected ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                  ]}
                  aria-current={selected ? 'true' : undefined}
                  onclick={() => void attempt(() => cloudflare.selectZone(zone.id))}
                >
                  <span
                    class={[
                      'size-2 shrink-0 rounded-full',
                      zone.status === 'active' ? 'bg-emerald-400' : 'bg-amber-400'
                    ]}
                  ></span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-[13px] font-medium text-zinc-100">
                      {zone.name}
                    </span>
                    <span class="block truncate text-[11px] text-zinc-500">
                      {zone.status === 'active' ? t('Aktif') : t('Menunggu name server')}{zone.plan
                        ? ` · ${zone.plan}`
                        : ''}
                    </span>
                  </span>
                  {#if zone.paused}<Badge tone="warning">{t('Dijeda')}</Badge>{/if}
                </button>
              {/each}
            </div>
          {/if}
        </Card>

        {#if cloudflare.selectedZone}
          {#key cloudflare.selectedZone.id}
            <ZoneDetail zone={cloudflare.selectedZone} />
          {/key}
        {:else}
          <Card>
            <EmptyState
              icon="globe"
              title={t('Pilih domain')}
              description={t(
                'Lihat dan atur record DNS, mode SSL, dan cache domain Anda di Cloudflare.'
              )}
            />
          </Card>
        {/if}
      </div>
    {:else}
      <TunnelAccessAlert />
      <div class="grid min-w-0 items-start gap-6 lg:grid-cols-[280px_1fr]">
        <Card padded={false}>
          <div class="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-zinc-50">{t('Tunnel')}</p>
              <p class="truncate text-[11px] text-zinc-500">{cloudflare.status.account?.name}</p>
            </div>
            <Button size="sm" icon="plus" onclick={() => (creating = !creating)}>
              {t('Baru')}
            </Button>
          </div>

          {#if creating}
            <form
              class="flex flex-col gap-2 border-b border-border p-3"
              onsubmit={(event) => {
                event.preventDefault()
                void createTunnel()
              }}
            >
              <Input
                placeholder={t('nama-tunnel, misalnya server-produksi')}
                bind:value={newName}
                hint={t('Biasanya satu tunnel per server.')}
                autofocus
              />
              <div class="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onclick={() => (creating = false)}>
                  {t('Batal')}
                </Button>
                <Button
                  size="sm"
                  type="submit"
                  variant="primary"
                  loading={busy}
                  disabled={!newName.trim()}
                >
                  {t('Buat tunnel')}
                </Button>
              </div>
            </form>
          {/if}

          {#if cloudflare.loading && !cloudflare.tunnels.length}
            <div class="flex flex-col gap-2 p-3">
              <Skeleton class="h-10" />
              <Skeleton class="h-10" />
            </div>
          {:else if !cloudflare.tunnels.length && !hidden.length}
            <p class="px-4 py-6 text-center text-[13px] text-zinc-500">
              {#if cloudflare.insightLoading}
                {t('Memeriksa tunnel yang dipakai DNS…')}
              {:else}
                {t('Belum ada tunnel. Klik')} <b class="text-zinc-300">{t('Baru')}</b>
                {t('untuk membuat.')}
              {/if}
            </p>
          {:else}
            <div class="flex flex-col p-1.5">
              {#each cloudflare.tunnels as tunnel (tunnel.id)}
                {@const status = TUNNEL_STATUS[tunnel.status] ?? TUNNEL_STATUS.inactive}
                {@const selected = tunnel.id === cloudflare.selectedId}
                <button
                  type="button"
                  class={[
                    'flex items-center gap-3 rounded-md px-3 py-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    selected ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                  ]}
                  aria-current={selected ? 'true' : undefined}
                  onclick={() => void attempt(() => cloudflare.select(tunnel.id))}
                >
                  <span class={['size-2 shrink-0 rounded-full', status.dot]}></span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-[13px] font-medium text-zinc-100">
                      {tunnel.name}
                    </span>
                    <span class="block truncate text-[11px] text-zinc-500">
                      {t(status.label)}{tunnel.connectors.length === 1
                        ? ` · ${t('1 koneksi')}`
                        : tunnel.connectors.length
                          ? ` · ${t('{n} koneksi', { n: tunnel.connectors.length })}`
                          : ''}
                    </span>
                  </span>
                </button>
              {/each}
            </div>
          {/if}
          {#if hidden.length}
            <p
              class="border-t border-border px-4 pt-3 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase"
            >
              {t('Terdeteksi dari DNS')}
            </p>
            <div class="flex flex-col p-1.5 pt-0">
              {#each hidden as item (item.id)}
                {@const selected = item.id === cloudflare.hiddenId}
                <button
                  type="button"
                  class={[
                    'flex items-center gap-3 rounded-md px-3 py-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    selected ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                  ]}
                  aria-current={selected ? 'true' : undefined}
                  onclick={() => cloudflare.selectHidden(item.id)}
                >
                  <Icon
                    name={item.state === 'no-access' ? 'lock' : 'cloud'}
                    size={13}
                    class={[
                      'shrink-0',
                      item.state === 'no-access' ? 'text-amber-400' : 'text-zinc-500'
                    ]}
                  />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-[13px] font-medium text-zinc-100">
                      {item.hostnames[0]}
                    </span>
                    <span class="block truncate text-[11px] text-zinc-500">
                      {item.hostnames.length === 1
                        ? t('1 domain')
                        : t('{n} domain', { n: item.hostnames.length })} · {item.state ===
                      'no-access'
                        ? t('butuh izin token')
                        : t('tunnel tidak ada')}
                    </span>
                  </span>
                </button>
              {/each}
            </div>
          {/if}
        </Card>

        {#if cloudflare.hiddenSelected}
          {#key cloudflare.hiddenSelected.id}
            <HiddenTunnelDetail tunnel={cloudflare.hiddenSelected} />
          {/key}
        {:else if cloudflare.selected}
          {#key cloudflare.selected.id}
            <TunnelDetail tunnel={cloudflare.selected} />
          {/key}
        {:else}
          <Card>
            <EmptyState
              icon="cloud"
              title={t('Pilih atau buat tunnel')}
              description={t(
                'Tunnel menghubungkan server ke Cloudflare. Setelah itu tambahkan domain dan pasang cloudflared di server.'
              )}
            />
          </Card>
        {/if}
      </div>
    {/if}
  {/if}
</Page>

<script lang="ts">
  import { onMount } from 'svelte'
  import CloudflareConnect from '../lib/components/features/cloudflare/CloudflareConnect.svelte'
  import TunnelDetail from '../lib/components/features/cloudflare/TunnelDetail.svelte'
  import { TUNNEL_STATUS } from '../lib/components/features/cloudflare/status'
  import Page from '../lib/components/layout/Page.svelte'
  import { Button, Card, EmptyState, Input, Select, Skeleton } from '../lib/components/ui'
  import { cloudflare } from '../lib/stores/cloudflare.svelte'
  import { confirmDialog } from '../lib/stores/confirm.svelte'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { attempt } from '../lib/utils/action'

  let creating = $state(false)
  let newName = $state('')
  let busy = $state(false)

  const connected = $derived(cloudflare.status?.connected ?? false)
  const accountOptions = $derived(
    (cloudflare.status?.accounts ?? []).map((a) => ({ value: a.id, label: a.name }))
  )

  onMount(() => {
    void attempt(() => Promise.all([cloudflare.loadStatus(), inventory.load()]))
  })

  async function createTunnel(): Promise<void> {
    busy = true
    const ok = await attempt(() => cloudflare.createTunnel(newName.trim()), 'Tunnel dibuat.')
    busy = false
    if (ok === undefined) return
    newName = ''
    creating = false
  }

  async function disconnect(): Promise<void> {
    const ok = await confirmDialog.ask({
      title: 'Putuskan Cloudflare?',
      message:
        'Token dihapus dari komputer ini. Tunnel, rute, dan DNS di Cloudflare tidak diubah dan server tetap tersambung.',
      confirmLabel: 'Putuskan'
    })
    if (ok) await attempt(() => cloudflare.disconnect())
  }
</script>

<Page
  title="Cloudflare"
  description="Online-kan aplikasi di server lewat Cloudflare Tunnel: domain, HTTPS, dan DNS otomatis tanpa membuka port."
>
  {#snippet actions()}
    {#if connected}
      {#if accountOptions.length > 1}
        <Select
          aria-label="Akun Cloudflare"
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
        Perbarui
      </Button>
      <Button variant="ghost" icon="plug" onclick={disconnect}>Putuskan</Button>
    {/if}
  {/snippet}

  {#if !cloudflare.status}
    <Skeleton class="h-64 w-full" />
  {:else if !connected}
    <CloudflareConnect />
  {:else}
    <div class="grid min-w-0 items-start gap-6 lg:grid-cols-[280px_1fr]">
      <Card padded={false}>
        <div class="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div class="min-w-0">
            <p class="text-sm font-semibold text-zinc-50">Tunnel</p>
            <p class="truncate text-[11px] text-zinc-500">{cloudflare.status.account?.name}</p>
          </div>
          <Button size="sm" icon="plus" onclick={() => (creating = !creating)}>Baru</Button>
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
              placeholder="nama-tunnel, misalnya server-produksi"
              bind:value={newName}
              hint="Biasanya satu tunnel per server."
              autofocus
            />
            <div class="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onclick={() => (creating = false)}>Batal</Button>
              <Button
                size="sm"
                type="submit"
                variant="primary"
                loading={busy}
                disabled={!newName.trim()}
              >
                Buat tunnel
              </Button>
            </div>
          </form>
        {/if}

        {#if cloudflare.loading && !cloudflare.tunnels.length}
          <div class="flex flex-col gap-2 p-3">
            <Skeleton class="h-10" />
            <Skeleton class="h-10" />
          </div>
        {:else if !cloudflare.tunnels.length}
          <p class="px-4 py-6 text-center text-[13px] text-zinc-500">
            Belum ada tunnel. Klik <b class="text-zinc-300">Baru</b> untuk membuat.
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
                    {status.label}{tunnel.connectors.length
                      ? ` · ${tunnel.connectors.length} koneksi`
                      : ''}
                  </span>
                </span>
              </button>
            {/each}
          </div>
        {/if}
      </Card>

      {#if cloudflare.selected}
        {#key cloudflare.selected.id}
          <TunnelDetail tunnel={cloudflare.selected} />
        {/key}
      {:else}
        <Card>
          <EmptyState
            icon="cloud"
            title="Pilih atau buat tunnel"
            description="Tunnel menghubungkan server ke Cloudflare. Setelah itu tambahkan domain dan pasang cloudflared di server."
          />
        </Card>
      {/if}
    </div>
  {/if}
</Page>

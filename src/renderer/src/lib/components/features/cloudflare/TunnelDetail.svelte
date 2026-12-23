<script lang="ts">
  import type { CloudflareRoute, CloudflareTunnel } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { cloudflare } from '../../../stores/cloudflare.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { router } from '../../../stores/router.svelte'
  import { runs } from '../../../stores/runs.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { HUE_TILE } from '../../../utils/hues'
  import { api } from '../../../api/client'
  import { Badge, Button, Card, Checkbox, Icon, Input, Select } from '../../ui'
  import { TUNNEL_STATUS } from './status'

  let { tunnel }: { tunnel: CloudflareTunnel } = $props()

  /* ---------- Pasang di server ---------- */

  let target = $state(inventory.activeHosts[0]?.name ?? '')
  let installRunId = $state<string | null>(null)
  let installing = $state(false)
  const installRun = $derived(runs.items.find((r) => r.id === installRunId) ?? null)

  const targetOptions = $derived([
    ...inventory.activeHosts.map((h) => ({ value: h.name, label: h.name, description: h.address })),
    ...inventory.groups.map((g) => ({ value: g.name, label: g.name, description: 'group' }))
  ])

  async function install(): Promise<void> {
    installing = true
    const run = await attempt(() => api.cloudflare.install({ tunnelId: tunnel.id, limit: target }))
    installing = false
    if (!run) return
    runs.track(run)
    installRunId = run.id
    const done = await runs.waitFor(run.id)
    if (done.status === 'success') {
      toast.success(
        t('cloudflared terpasang di {target}.', { target }),
        t('Status tunnel diperbarui sebentar lagi.')
      )
      // Cloudflare butuh beberapa detik untuk melaporkan konektor baru.
      setTimeout(() => void attempt(() => cloudflare.refresh()), 4000)
    }
  }

  function openLog(): void {
    if (!installRunId) return
    runs.selectedId = installRunId
    router.go('runs')
  }

  /* ---------- Rute domain ---------- */

  let subdomain = $state('')
  let zoneId = $state(cloudflare.zones[0]?.id ?? '')
  let service = $state('')
  let noTlsVerify = $state(false)
  let adding = $state(false)

  const zoneOptions = $derived(cloudflare.zones.map((z) => ({ value: z.id, label: z.name })))
  const zoneName = $derived(cloudflare.zones.find((z) => z.id === zoneId)?.name ?? '')
  const preview = $derived(
    zoneName ? (subdomain.trim() ? `${subdomain.trim()}.${zoneName}` : zoneName) : ''
  )

  $effect(() => {
    if (!zoneId && cloudflare.zones.length) zoneId = cloudflare.zones[0].id
  })

  const EXAMPLES = [
    { label: 'Node.js', value: '3000' },
    { label: 'Go', value: '8080' },
    { label: 'Nginx', value: 'http://localhost:80' },
    { label: 'Portainer', value: 'https://localhost:9443' },
    { label: 'Uptime Kuma', value: '3001' }
  ]

  async function addRoute(overwriteDns = false): Promise<void> {
    adding = true
    const result = await attempt(() =>
      cloudflare.addRoute({
        tunnelId: tunnel.id,
        zoneId,
        subdomain,
        service,
        noTlsVerify,
        overwriteDns
      })
    )
    adding = false
    if (!result) return
    if (result.dnsConflict) {
      const ok = await confirmDialog.ask({
        title: t('{domain} sudah dipakai', { domain: preview }),
        message: t(
          'Domain ini sudah punya record DNS {type} ke {content}. Timpa supaya domain ini mengarah ke tunnel? Layanan lama di alamat itu tidak lagi bisa diakses lewat domain ini.',
          { type: result.dnsConflict.type, content: result.dnsConflict.content }
        ),
        confirmLabel: t('Timpa DNS'),
        danger: true
      })
      if (ok) await addRoute(true)
      return
    }
    toast.success(
      t('Rute {domain} aktif.', { domain: preview }),
      t('DNS dibuat otomatis. Bisa butuh 1 menit sebelum terbuka.')
    )
    subdomain = ''
    service = ''
    noTlsVerify = false
  }

  async function removeRoute(route: CloudflareRoute): Promise<void> {
    const shared = cloudflare.routes.filter((r) => r.hostname === route.hostname).length > 1
    const ok = await confirmDialog.ask({
      title: route.path
        ? t('Hapus rute {host} (path {path})?', { host: route.hostname, path: route.path })
        : t('Hapus rute {host}?', { host: route.hostname }),
      message: shared
        ? t(
            'Hanya aturan ini yang dihapus. Rute lain untuk {host} dan record DNS-nya tetap ada. Aplikasi di server tidak diubah.',
            { host: route.hostname }
          )
        : t(
            'Rute dihapus dari tunnel dan record DNS yang mengarah ke tunnel ini ikut dihapus. Aplikasi di server tidak diubah.'
          ),
      confirmLabel: t('Hapus rute'),
      danger: true
    })
    if (ok) await attempt(() => cloudflare.removeRoute(route), t('Rute dihapus.'))
  }

  async function removeTunnel(): Promise<void> {
    const ok = await confirmDialog.ask({
      title: t('Hapus tunnel {name}?', { name: tunnel.name }),
      message: t(
        'Tunnel dan semua record DNS yang mengarah ke tunnel ini dihapus dari Cloudflare. Server yang masih menjalankan cloudflared akan terputus.'
      ),
      confirmLabel: t('Hapus tunnel'),
      danger: true
    })
    if (ok) await attempt(() => cloudflare.deleteTunnel(tunnel.id), t('Tunnel dihapus.'))
  }

  const status = $derived(TUNNEL_STATUS[tunnel.status] ?? TUNNEL_STATUS.inactive)
</script>

<div class="flex min-w-0 flex-col gap-5">
  <!-- Ringkasan tunnel -->
  <Card padded={false}>
    <div class="flex flex-wrap items-center gap-4 p-5">
      <span
        class={['flex size-10 shrink-0 items-center justify-center rounded-lg', HUE_TILE.orange]}
      >
        <Icon name="cloud" size={20} />
      </span>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <h2 class="truncate text-base font-semibold text-zinc-50">{tunnel.name}</h2>
          <Badge tone={status.tone} dot beat={tunnel.status === 'healthy' ? tunnel : undefined}>
            {t(status.label)}
          </Badge>
        </div>
        <p class="mt-0.5 truncate font-mono text-[11px] text-zinc-500">{tunnel.id}</p>
      </div>
      <Button size="sm" variant="ghost" icon="trash" onclick={removeTunnel}>
        {t('Hapus tunnel')}
      </Button>
    </div>
  </Card>

  <!-- Server -->
  <Card
    title="Server"
    description={t(
      'Server yang menjalankan cloudflared untuk tunnel ini. Satu server cukup; tambah server lain untuk cadangan.'
    )}
  >
    {#if tunnel.connectors.length}
      <div class="mb-4 overflow-hidden rounded-lg border border-border">
        {#each tunnel.connectors as c, i (i)}
          <div
            class="flex items-center gap-3 border-b border-border px-3 py-2 text-xs last:border-b-0"
          >
            <span class="size-1.5 rounded-full bg-emerald-400"></span>
            <span class="font-mono text-zinc-100">{c.originIp || '-'}</span>
            <span class="text-zinc-500">via {c.colo || '?'}</span>
            <span class="ml-auto text-zinc-500">cloudflared {c.version || '?'}</span>
          </div>
        {/each}
      </div>
    {:else}
      <p class="mb-4 text-[13px] text-zinc-500">
        {t(
          'Belum ada server yang tersambung. Pasang cloudflared di server supaya rute di bawah bisa diakses.'
        )}
      </p>
    {/if}

    <div class="flex flex-wrap items-end gap-2">
      <Select
        label={t('Pasang di')}
        options={targetOptions}
        bind:value={target}
        placeholder={t('Pilih server')}
        class="w-64"
      />
      <Button
        variant="primary"
        icon="download"
        loading={installing || installRun?.status === 'running'}
        disabled={!target}
        onclick={install}
      >
        {t('Pasang cloudflared')}
      </Button>
      {#if installRun}
        <button
          type="button"
          class="flex h-9 items-center gap-1.5 px-2 text-xs text-zinc-400 hover:text-zinc-100"
          onclick={openLog}
        >
          {#if installRun.status === 'running'}
            <span class="size-1.5 animate-pulse rounded-full bg-sky-400"></span>
            {t('Sedang memasang…')}
          {:else if installRun.status === 'success'}
            <Icon name="check" size={13} class="text-emerald-400" />
            {t('Terpasang')}
          {:else}
            <Icon name="alert" size={13} class="text-red-400" />
            {t('Gagal')}
          {/if}
          <span class="text-primary-400 underline-offset-2 hover:underline">{t('Lihat log')}</span>
        </button>
      {/if}
    </div>
  </Card>

  <!-- Rute domain -->
  <Card
    title={t('Rute domain')}
    description={t(
      'Domain di internet diteruskan ke layanan di server. HTTPS dan DNS diatur otomatis oleh Cloudflare.'
    )}
    padded={false}
  >
    {#if cloudflare.routes.length}
      <div>
        <!-- Kunci memuat path dan urutan: satu hostname bisa punya beberapa aturan path. -->
        {#each cloudflare.routes as route, i (`${route.hostname}|${route.path ?? ''}|${i}`)}
          <div class="flex items-center gap-3 border-b border-border px-5 py-3 text-[13px]">
            <Icon name="globe" size={15} class="shrink-0 text-emerald-400" />
            <a
              href={`https://${route.hostname}`}
              target="_blank"
              rel="noreferrer"
              class="truncate font-medium text-zinc-100 hover:text-primary-400 hover:underline"
            >
              {route.hostname}
            </a>
            {#if route.path}
              <span
                class="shrink-0 font-mono text-xs text-zinc-500"
                title={t('Pola path aturan ini')}
              >
                path {route.path}
              </span>
            {/if}
            <Icon name="arrowRight" size={13} class="shrink-0 text-zinc-600" />
            <span class="truncate font-mono text-xs text-zinc-400">{route.service}</span>
            {#if route.noTlsVerify}<Badge tone="warning">{t('TLS tidak dicek')}</Badge>{/if}
            <Button
              size="icon-sm"
              variant="ghost"
              icon="trash"
              tooltip={t('Hapus rute')}
              class="ml-auto"
              onclick={() => removeRoute(route)}
            />
          </div>
        {/each}
      </div>
    {:else if !cloudflare.routesLoading}
      <p class="border-b border-border px-5 py-4 text-[13px] text-zinc-500">
        {t('Belum ada rute. Tambahkan domain di bawah.')}
      </p>
    {/if}

    <form
      class="flex flex-col gap-3 p-5"
      onsubmit={(event) => {
        event.preventDefault()
        void addRoute()
      }}
    >
      {#if !cloudflare.zones.length}
        <p class="text-[13px] text-amber-400">
          {t(
            'Token belum bisa membaca domain. Pastikan domain sudah ada di Cloudflare dan token punya izin Zone › Zone › Read serta Zone › DNS › Edit.'
          )}
        </p>
      {/if}
      <div class="grid gap-3 md:grid-cols-[1fr_1fr_1fr]">
        <Input
          label="Subdomain"
          placeholder={t('app (kosong = domain utama)')}
          bind:value={subdomain}
        />
        <Select
          label="Domain"
          options={zoneOptions}
          bind:value={zoneId}
          placeholder={t('Pilih domain')}
        />
        <Input
          label={t('Layanan di server')}
          placeholder={t('3000 atau http://localhost:3000')}
          mono
          bind:value={service}
        />
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-xs text-zinc-500">{t('Contoh:')}</span>
        {#each EXAMPLES as example (example.label)}
          <button
            type="button"
            class="rounded-md border border-border px-2 py-0.5 text-[11px] text-zinc-400 transition-colors hover:border-white/15 hover:text-zinc-100"
            onclick={() => (service = example.value)}
          >
            {example.label} <span class="font-mono text-zinc-500">{example.value}</span>
          </button>
        {/each}
      </div>
      {#if service.trim().startsWith('https://')}
        <Checkbox
          bind:checked={noTlsVerify}
          label={t('Jangan cek sertifikat layanan')}
          description={t(
            'Untuk layanan HTTPS dengan sertifikat self-signed, misalnya Portainer di port 9443.'
          )}
        />
      {/if}
      <div class="flex items-center justify-between gap-3">
        <p class="truncate text-xs text-zinc-500">
          {#if preview && service.trim()}
            <span class="font-medium text-zinc-200">https://{preview}</span> → {service.trim()}
          {/if}
        </p>
        <Button
          type="submit"
          variant="primary"
          icon="plus"
          loading={adding}
          disabled={!zoneId || !service.trim()}
        >
          {t('Tambah rute')}
        </Button>
      </div>
    </form>
  </Card>
</div>

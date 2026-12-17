<script lang="ts">
  import type { DbConnection, DbContainer, DbEngine, TunnelInfo } from '@shared/types'
  import { inventory } from '../../../stores/inventory.svelte'
  import { terminals } from '../../../stores/terminal.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { Badge, Button, Card, Icon } from '../../ui'

  /**
   * Cara database dihubungi: port, alamat yang didengarkan, firewall, aturan login, dan
   * alamat siap salin untuk aplikasi di server maupun dari komputer ini (lewat tunnel SSH).
   */
  interface Props {
    engine: DbEngine
    connection: DbConnection
    host: string
    /** Ada bila database berjalan di container Docker. */
    container?: DbContainer
    /** Buka pengaturan port & akses. */
    onconfigure?: () => void
    busy?: boolean
  }

  let { engine, connection, host, container, onconfigure, busy = false }: Props = $props()

  let opening = $state(false)

  const label = $derived(engine === 'postgresql' ? 'PostgreSQL' : 'MySQL / MariaDB')
  const scheme = $derived(engine === 'postgresql' ? 'postgresql' : 'mysql')
  const hostId = $derived(inventory.hosts.find((h) => h.name === host)?.id ?? null)
  const tunnel = $derived<TunnelInfo | undefined>(
    terminals.tunnels.find((t) => t.hostId === hostId && t.remotePort === connection.port)
  )
  /** Container yang portnya tidak dipublikasikan: hanya terjangkau dari network Docker-nya. */
  const internalOnly = $derived(Boolean(container) && connection.published === false)
  const running = $derived(connection.listen.length > 0 || internalOnly)
  const publicBind = $derived(connection.listen.some((a) => a === '0.0.0.0' || a === '::'))

  const exposure = $derived.by(() => {
    if (container) {
      if (internalOnly)
        return {
          tone: 'success' as const,
          badge: 'Hanya network Docker',
          text: `Port ${connection.port} tidak dipublikasikan ke host, jadi hanya container lain di network yang sama yang bisa konek (pakai nama container ${container.name} sebagai host). Aman dari internet.`
        }
      if (connection.localOnly)
        return {
          tone: 'success' as const,
          badge: 'Hanya dari server',
          text: `Docker mempublikasikan port ${connection.port} hanya di 127.0.0.1, jadi aman dari internet. Aplikasi di server konek ke 127.0.0.1:${connection.port}, container lain ke ${container.name}:${connection.containerPort ?? connection.port}.`
        }
      return {
        tone: 'danger' as const,
        badge: 'Terbuka ke internet',
        text: `Docker mempublikasikan port ${connection.port} di ${connection.listen.join(', ')}, dan aturan UFW tidak berlaku untuk port Docker (Docker menulis aturan iptables sendiri). Siapa pun bisa mencoba login. Bila tidak perlu diakses dari luar, ubah ports di docker compose menjadi "127.0.0.1:${connection.port}:${connection.containerPort ?? connection.port}" lalu jalankan ulang container.`
      }
    }
    if (!running)
      return {
        tone: 'danger' as const,
        badge: 'Service tidak berjalan',
        text: `${label} terpasang tetapi tidak sedang mendengarkan port mana pun. Nyalakan service-nya dari Monitoring, tab Service.`
      }
    if (connection.localOnly)
      return {
        tone: 'success' as const,
        badge: 'Hanya dari server',
        text: `Database hanya bisa diakses dari dalam server ini, jadi aman dari internet. Aplikasi di server konek ke 127.0.0.1:${connection.port}. Dari komputer Anda, buka tunnel di bawah.`
      }
    const blocked = connection.firewall === 'closed'
    return {
      tone: blocked ? ('info' as const) : ('warning' as const),
      badge: 'Terbuka ke jaringan',
      text: blocked
        ? `${label} menerima koneksi dari jaringan di port ${connection.port}, tetapi UFW memblokir port ini dari luar.`
        : `${label} menerima koneksi dari jaringan di port ${connection.port} dan firewall tidak memblokirnya: siapa pun bisa mencoba login. Pastikan semua user memakai password kuat, atau batasi lewat firewall.`
    }
  })

  const firewallText = $derived(
    {
      docker: internalOnly
        ? 'Tidak dipublikasikan'
        : publicBind
          ? 'Dilewati Docker (UFW tidak berlaku)'
          : 'Hanya loopback',
      inactive: 'UFW tidak aktif',
      open: `Port ${connection.port} dibuka`,
      closed: `Port ${connection.port} diblokir`,
      none: 'UFW tidak terpasang'
    }[connection.firewall]
  )

  const adminCommand = $derived.by(() => {
    if (container)
      return engine === 'postgresql'
        ? `sudo docker exec -it ${container.name} psql -U postgres`
        : `sudo docker exec -it ${container.name} mariadb -uroot -p`
    if (engine === 'postgresql')
      return `sudo -u postgres psql${connection.port === 5432 ? '' : ` -p ${connection.port}`}`
    return 'sudo mariadb'
  })
  const appUrl = $derived(
    `${scheme}://USER:PASSWORD@${internalOnly ? `${container?.name}:${connection.containerPort ?? connection.port}` : `127.0.0.1:${connection.port}`}/NAMA_DB`
  )
  const containerUrl = $derived(
    container
      ? `${scheme}://USER:PASSWORD@${container.name}:${connection.containerPort ?? connection.port}/NAMA_DB`
      : ''
  )

  /** Arti metode login pg_hba dalam bahasa sehari-hari. */
  function ruleMeaning(rule: string): { text: string; danger: boolean } {
    const method = rule.trim().split(/\s+/).at(-1) ?? ''
    if (method === 'peer' || method === 'ident')
      return { text: 'tanpa password, lewat user Linux yang sama', danger: false }
    if (method === 'scram-sha-256' || method === 'md5' || method === 'password')
      return { text: 'wajib password', danger: false }
    if (method === 'trust') return { text: 'TANPA password sama sekali', danger: true }
    if (method === 'reject') return { text: 'ditolak', danger: false }
    return { text: method, danger: false }
  }

  async function copy(value: string, what: string): Promise<void> {
    await navigator.clipboard.writeText(value)
    toast.success(`${what} disalin.`)
  }

  async function openTunnel(): Promise<void> {
    if (!hostId) {
      toast.error(`Host ${host} tidak ada di Inventory.`)
      return
    }
    opening = true
    const opened = await attempt(() => terminals.openTunnel(hostId, connection.port))
    opening = false
    if (opened) toast.success(`Tunnel terbuka di 127.0.0.1:${opened.localPort}`)
  }
</script>

{#snippet copyRow(title: string, value: string, hint: string)}
  <div class="flex min-w-0 items-center gap-3 px-4 py-2.5">
    <div class="min-w-0 flex-1">
      <p class="text-xs text-zinc-400">{title}</p>
      <p class="truncate font-mono text-[12.5px] text-zinc-100 select-all" title={value}>
        {value}
      </p>
      <p class="mt-0.5 text-[11px] text-zinc-500">{hint}</p>
    </div>
    <Button
      size="icon-sm"
      variant="ghost"
      icon="copy"
      tooltip="Salin"
      onclick={() => copy(value, title)}
    />
  </div>
{/snippet}

<Card
  title="Koneksi"
  description={`${label}${connection.version ? ` ${connection.version}` : ''} di ${container ? `container ${container.name} (${container.image}), ` : ''}${host}`}
  padded={false}
>
  {#snippet actions()}
    <Badge tone={exposure.tone} dot>{exposure.badge}</Badge>
    {#if onconfigure}
      <Button size="sm" variant="secondary" icon="settings" disabled={busy} onclick={onconfigure}>
        Ubah port & akses
      </Button>
    {/if}
  {/snippet}

  <div class="grid grid-cols-1 border-b border-border sm:grid-cols-3">
    <div class="border-b border-border px-4 py-3 sm:border-r sm:border-b-0">
      <p class="text-[11px] text-zinc-500">Port</p>
      <p class="mt-0.5 font-mono text-lg font-semibold text-zinc-50 tabular-nums">
        {connection.port}
      </p>
    </div>
    <div class="border-b border-border px-4 py-3 sm:border-r sm:border-b-0">
      <p class="text-[11px] text-zinc-500">Mendengarkan di</p>
      <p class="mt-0.5 truncate font-mono text-[13px] text-zinc-100">
        {running ? connection.listen.join(', ') : 'tidak ada'}
      </p>
    </div>
    <div class="px-4 py-3">
      <p class="text-[11px] text-zinc-500">Firewall</p>
      <p class="mt-0.5 text-[13px] text-zinc-100">{firewallText}</p>
    </div>
  </div>

  <p class="border-b border-border px-4 py-3 text-[13px] leading-relaxed text-zinc-300">
    {exposure.text}
  </p>

  <div class="divide-y divide-border">
    {#if !internalOnly}
      {@render copyRow(
        'Dari aplikasi di server ini',
        appUrl,
        'Ganti USER, PASSWORD, dan NAMA_DB dengan user yang punya password.'
      )}
    {/if}
    {#if containerUrl}
      {@render copyRow(
        'Dari container lain di network Docker yang sama',
        containerUrl,
        'Nama container dipakai sebagai host, port memakai port di dalam container.'
      )}
    {/if}
    {@render copyRow(
      'Login admin di server (menu Terminal)',
      adminCommand,
      container
        ? engine === 'postgresql'
          ? 'Masuk ke psql di dalam container sebagai superuser (POSTGRES_USER bila diganti).'
          : 'Password root ada di environment container (MYSQL_ROOT_PASSWORD / MARIADB_ROOT_PASSWORD).'
        : engine === 'postgresql'
          ? 'User postgres bawaan tidak berpassword: masuk lewat user Linux postgres.'
          : 'User root MariaDB login lewat socket, tanpa password.'
    )}
    <div class="flex min-w-0 items-center gap-3 px-4 py-2.5">
      <div class="min-w-0 flex-1">
        <p class="text-xs text-zinc-400">Dari komputer ini (DBeaver, TablePlus, pgAdmin)</p>
        {#if tunnel}
          <p class="font-mono text-[12.5px] text-primary-400 select-all">
            127.0.0.1:{tunnel.localPort}
          </p>
          <p class="mt-0.5 text-[11px] text-zinc-500">
            Diteruskan lewat SSH ke 127.0.0.1:{connection.port} di {host}. Tetap terbuka selama
            Seasible berjalan.
          </p>
        {:else if internalOnly}
          <p class="text-[12.5px] text-zinc-300">
            Port tidak dipublikasikan ke host, jadi tunnel SSH tidak bisa menjangkaunya.
            Publikasikan ke 127.0.0.1 (ports "127.0.0.1:{connection.containerPort ??
              connection.port}:{connection.containerPort ?? connection.port}") supaya bisa diakses
            lewat tunnel tanpa terbuka ke internet.
          </p>
        {:else}
          <p class="text-[12.5px] text-zinc-300">
            Tunnel SSH meneruskan port {connection.port} di server ke port lokal, tanpa membuka port ke
            internet.
          </p>
        {/if}
      </div>
      {#if tunnel}
        <Button
          size="icon-sm"
          variant="ghost"
          icon="copy"
          tooltip="Salin alamat"
          onclick={() => copy(`127.0.0.1:${tunnel.localPort}`, 'Alamat tunnel')}
        />
        <Button size="sm" variant="ghost" onclick={() => terminals.closeTunnel(tunnel.id)}>
          Tutup
        </Button>
      {:else}
        <Button
          size="sm"
          variant="soft"
          icon="link"
          loading={opening}
          disabled={!running || internalOnly}
          onclick={openTunnel}
        >
          Buka tunnel
        </Button>
      {/if}
    </div>
  </div>

  {#if connection.rules?.length}
    <details class="group border-t border-border">
      <summary
        class="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-xs text-zinc-400 select-none hover:text-zinc-200 [&::-webkit-details-marker]:hidden"
      >
        <Icon name="shield" size={13} />
        Aturan login pg_hba ({connection.rules.length})
        {#if connection.rules.some((r) => ruleMeaning(r).danger)}
          <Badge tone="warning">ada yang tanpa password</Badge>
        {/if}
        <Icon
          name="chevronDown"
          size={12}
          class="ml-auto transition-transform group-open:rotate-180"
        />
      </summary>
      <ul class="flex flex-col gap-1 px-4 pb-3">
        {#each connection.rules as rule, i (i)}
          {@const meaning = ruleMeaning(rule)}
          <li class="flex flex-wrap items-baseline gap-x-3 text-xs">
            <code class="font-mono text-zinc-200">{rule}</code>
            <span class={meaning.danger ? 'text-amber-400' : 'text-zinc-500'}>{meaning.text}</span>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
</Card>

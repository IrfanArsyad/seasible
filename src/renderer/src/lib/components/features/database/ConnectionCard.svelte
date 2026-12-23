<script lang="ts">
  import type { DbConnection, DbContainer, DbEngine, TunnelInfo } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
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
    const port = connection.port
    if (container) {
      const innerPort = connection.containerPort ?? connection.port
      if (internalOnly)
        return {
          tone: 'success' as const,
          badge: t('Hanya network Docker'),
          text: t(
            'Port {port} tidak dipublikasikan ke host, jadi hanya container lain di network yang sama yang bisa konek (pakai nama container {container} sebagai host). Aman dari internet.',
            { port, container: container.name }
          )
        }
      if (connection.localOnly)
        return {
          tone: 'success' as const,
          badge: t('Hanya dari server'),
          text: t(
            'Docker mempublikasikan port {port} hanya di 127.0.0.1, jadi aman dari internet. Aplikasi di server konek ke 127.0.0.1:{port}, container lain ke {container}:{innerPort}.',
            { port, container: container.name, innerPort }
          )
        }
      return {
        tone: 'danger' as const,
        badge: t('Terbuka ke internet'),
        text: t(
          'Docker mempublikasikan port {port} di {listen}, dan aturan UFW tidak berlaku untuk port Docker (Docker menulis aturan iptables sendiri). Siapa pun bisa mencoba login. Bila tidak perlu diakses dari luar, ubah ports di docker compose menjadi "127.0.0.1:{port}:{innerPort}" lalu jalankan ulang container.',
          { port, listen: connection.listen.join(', '), innerPort }
        )
      }
    }
    if (!running)
      return {
        tone: 'danger' as const,
        badge: t('Service tidak berjalan'),
        text: t(
          '{engine} terpasang tetapi tidak sedang mendengarkan port mana pun. Nyalakan service-nya dari Monitoring, tab Service.',
          { engine: label }
        )
      }
    if (connection.localOnly)
      return {
        tone: 'success' as const,
        badge: t('Hanya dari server'),
        text: t(
          'Database hanya bisa diakses dari dalam server ini, jadi aman dari internet. Aplikasi di server konek ke 127.0.0.1:{port}. Dari komputer Anda, buka tunnel di bawah.',
          { port }
        )
      }
    const blocked = connection.firewall === 'closed'
    return {
      tone: blocked ? ('info' as const) : ('warning' as const),
      badge: t('Terbuka ke jaringan'),
      text: blocked
        ? t(
            '{engine} menerima koneksi dari jaringan di port {port}, tetapi UFW memblokir port ini dari luar.',
            { engine: label, port }
          )
        : t(
            '{engine} menerima koneksi dari jaringan di port {port} dan firewall tidak memblokirnya: siapa pun bisa mencoba login. Pastikan semua user memakai password kuat, atau batasi lewat firewall.',
            { engine: label, port }
          )
    }
  })

  const firewallText = $derived(
    {
      docker: internalOnly
        ? t('Tidak dipublikasikan')
        : publicBind
          ? t('Dilewati Docker (UFW tidak berlaku)')
          : t('Hanya loopback'),
      inactive: t('UFW tidak aktif'),
      open: t('Port {port} dibuka', { port: connection.port }),
      closed: t('Port {port} diblokir', { port: connection.port }),
      none: t('UFW tidak terpasang')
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
  /** Penanda nama database di contoh alamat; pengguna menggantinya sendiri. */
  const dbName = $derived(t('NAMA_DB'))
  const appUrl = $derived(
    `${scheme}://USER:PASSWORD@${internalOnly ? `${container?.name}:${connection.containerPort ?? connection.port}` : `127.0.0.1:${connection.port}`}/${dbName}`
  )
  const containerUrl = $derived(
    container
      ? `${scheme}://USER:PASSWORD@${container.name}:${connection.containerPort ?? connection.port}/${dbName}`
      : ''
  )

  /** Arti metode login pg_hba dalam bahasa sehari-hari. */
  function ruleMeaning(rule: string): { text: string; danger: boolean } {
    const method = rule.trim().split(/\s+/).at(-1) ?? ''
    if (method === 'peer' || method === 'ident')
      return { text: t('tanpa password, lewat user Linux yang sama'), danger: false }
    if (method === 'scram-sha-256' || method === 'md5' || method === 'password')
      return { text: t('wajib password'), danger: false }
    if (method === 'trust') return { text: t('TANPA password sama sekali'), danger: true }
    if (method === 'reject') return { text: t('ditolak'), danger: false }
    return { text: method, danger: false }
  }

  async function copy(value: string, what: string): Promise<void> {
    await navigator.clipboard.writeText(value)
    toast.success(t('{what} disalin.', { what }))
  }

  async function openTunnel(): Promise<void> {
    if (!hostId) {
      toast.error(t('Host {host} tidak ada di Inventory.', { host }))
      return
    }
    opening = true
    const opened = await attempt(() => terminals.openTunnel(hostId, connection.port))
    opening = false
    if (opened) toast.success(t('Tunnel terbuka di 127.0.0.1:{port}', { port: opened.localPort }))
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
      tooltip={t('Salin')}
      onclick={() => copy(value, title)}
    />
  </div>
{/snippet}

<Card
  title={t('Koneksi')}
  description={t('{engine} di {where}', {
    engine: `${label}${connection.version ? ` ${connection.version}` : ''}`,
    where: `${container ? `container ${container.name} (${container.image}), ` : ''}${host}`
  })}
  padded={false}
>
  {#snippet actions()}
    <Badge tone={exposure.tone} dot>{exposure.badge}</Badge>
    {#if onconfigure}
      <Button size="sm" variant="secondary" icon="settings" disabled={busy} onclick={onconfigure}>
        {t('Ubah port & akses')}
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
      <p class="text-[11px] text-zinc-500">{t('Mendengarkan di')}</p>
      <p class="mt-0.5 truncate font-mono text-[13px] text-zinc-100">
        {running ? connection.listen.join(', ') : t('tidak ada')}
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
        t('Dari aplikasi di server ini'),
        appUrl,
        t('Ganti USER, PASSWORD, dan {db} dengan user yang punya password.', { db: dbName })
      )}
    {/if}
    {#if containerUrl}
      {@render copyRow(
        t('Dari container lain di network Docker yang sama'),
        containerUrl,
        t('Nama container dipakai sebagai host, port memakai port di dalam container.')
      )}
    {/if}
    {@render copyRow(
      t('Login admin di server (menu Terminal)'),
      adminCommand,
      container
        ? engine === 'postgresql'
          ? t('Masuk ke psql di dalam container sebagai superuser (POSTGRES_USER bila diganti).')
          : t(
              'Password root ada di environment container (MYSQL_ROOT_PASSWORD / MARIADB_ROOT_PASSWORD).'
            )
        : engine === 'postgresql'
          ? t('User postgres bawaan tidak berpassword: masuk lewat user Linux postgres.')
          : t('User root MariaDB login lewat socket, tanpa password.')
    )}
    <div class="flex min-w-0 items-center gap-3 px-4 py-2.5">
      <div class="min-w-0 flex-1">
        <p class="text-xs text-zinc-400">{t('Dari komputer ini (DBeaver, TablePlus, pgAdmin)')}</p>
        {#if tunnel}
          <p class="font-mono text-[12.5px] text-primary-400 select-all">
            127.0.0.1:{tunnel.localPort}
          </p>
          <p class="mt-0.5 text-[11px] text-zinc-500">
            {t(
              'Diteruskan lewat SSH ke 127.0.0.1:{port} di {host}. Tetap terbuka selama Seasible berjalan.',
              { port: connection.port, host }
            )}
          </p>
        {:else if internalOnly}
          <p class="text-[12.5px] text-zinc-300">
            {t(
              'Port tidak dipublikasikan ke host, jadi tunnel SSH tidak bisa menjangkaunya. Publikasikan ke 127.0.0.1 (ports "127.0.0.1:{port}:{port}") supaya bisa diakses lewat tunnel tanpa terbuka ke internet.',
              { port: connection.containerPort ?? connection.port }
            )}
          </p>
        {:else}
          <p class="text-[12.5px] text-zinc-300">
            {t(
              'Tunnel SSH meneruskan port {port} di server ke port lokal, tanpa membuka port ke internet.',
              { port: connection.port }
            )}
          </p>
        {/if}
      </div>
      {#if tunnel}
        <Button
          size="icon-sm"
          variant="ghost"
          icon="copy"
          tooltip={t('Salin alamat')}
          onclick={() => copy(`127.0.0.1:${tunnel.localPort}`, t('Alamat tunnel'))}
        />
        <Button size="sm" variant="ghost" onclick={() => terminals.closeTunnel(tunnel.id)}>
          {t('Tutup')}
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
          {t('Buka tunnel')}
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
        {t('Aturan login pg_hba ({n})', { n: connection.rules.length })}
        {#if connection.rules.some((r) => ruleMeaning(r).danger)}
          <Badge tone="warning">{t('ada yang tanpa password')}</Badge>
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

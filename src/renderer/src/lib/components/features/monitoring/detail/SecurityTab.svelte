<script lang="ts">
  import { tk } from '@shared/i18n'
  import type { HostInspect } from '@shared/types'
  import { t } from '../../../../i18n/index.svelte'
  import { Badge, Button, Icon, SectionLabel, type IconName } from '../../../ui'
  import SectionFrame from './SectionFrame.svelte'
  import type { HostInspector } from './inspect.svelte'

  /**
   * Pemeriksaan keamanan dasar. Perbaikan tidak dijalankan dari sini: perintahnya dibuka di
   * halaman Perintah supaya bisa dibaca dulu sebelum dijalankan.
   */
  let { inspector, onfix }: { inspector: HostInspector; onfix: (command: string) => void } =
    $props()

  type Level = 'ok' | 'warn' | 'danger' | 'unknown'

  interface Check {
    id: string
    icon: IconName
    title: string
    level: Level
    detail: string
    fix?: { label: string; command: string }
  }

  function checks(d: HostInspect): Check[] {
    const list: Check[] = []
    const updates = d.updates?.length ?? 0
    const security = d.securityUpdates ?? 0
    list.push({
      id: 'updates',
      icon: 'package',
      title: t('Pembaruan paket'),
      level: security ? 'danger' : updates ? 'warn' : 'ok',
      detail: updates
        ? security
          ? t('{n} paket bisa diperbarui, {security} di antaranya update keamanan.', {
              n: updates,
              security
            })
          : t('{n} paket bisa diperbarui.', { n: updates })
        : t('Semua paket sudah terbaru.'),
      fix: updates
        ? {
            label: t('Perbarui paket'),
            command: 'export DEBIAN_FRONTEND=noninteractive\napt-get update && apt-get -y upgrade'
          }
        : undefined
    })

    list.push({
      id: 'reboot',
      icon: 'power',
      title: t('Restart server'),
      level: d.rebootRequired ? 'warn' : 'ok',
      detail: d.rebootRequired
        ? d.rebootPackages?.length
          ? t('Perlu restart untuk menerapkan update ({packages}).', {
              packages: d.rebootPackages.slice(0, 4).join(', ')
            })
          : t('Perlu restart untuk menerapkan update.')
        : t('Tidak ada update yang menunggu restart.')
    })

    const fw = d.firewall ?? ''
    const ufwActive = /Status: active/i.test(fw)
    const ufwInactive = /Status: inactive/i.test(fw)
    list.push({
      id: 'firewall',
      icon: 'shield',
      title: 'Firewall',
      level:
        ufwActive || (fw && !ufwInactive)
          ? 'ok'
          : ufwInactive
            ? 'danger'
            : d.root
              ? 'warn'
              : 'unknown',
      detail: ufwActive
        ? t('UFW aktif.')
        : ufwInactive
          ? t(
              'UFW terpasang tapi tidak aktif. Semua port yang mendengarkan bisa diakses dari luar.'
            )
          : fw
            ? t('Aturan nftables terpasang.')
            : d.root
              ? t('Tidak ditemukan firewall (ufw/nftables).')
              : t('Tidak bisa dicek tanpa root.'),
      fix:
        ufwInactive || (!fw && d.root)
          ? {
              label: t('Aktifkan UFW (SSH tetap dibuka)'),
              command:
                '# Port SSH dibaca dari sshd supaya koneksi tidak terputus.\n# Port lain yang harus bisa diakses dari luar: tambahkan \'ufw allow PORT\' sebelum enable.\ncommand -v ufw >/dev/null || (apt-get update && apt-get install -y ufw)\nfor p in $(sshd -T 2>/dev/null | awk \'$1=="port"{print $2}\') 22; do ufw allow "$p/tcp"; done\nufw allow 80/tcp\nufw allow 443/tcp\nufw --force enable\nufw status verbose'
            }
          : undefined
    })

    const f2b = d.fail2ban ?? ''
    const banned = /Currently banned:\s*(\d+)/.exec(f2b)?.[1]
    const totalFailed = /Total failed:\s*(\d+)/.exec(f2b)?.[1]
    list.push({
      id: 'fail2ban',
      icon: 'lock',
      title: t('Proteksi brute force SSH'),
      level: f2b ? 'ok' : d.root ? 'warn' : 'unknown',
      detail: f2b
        ? t('fail2ban aktif: {banned} IP sedang diblokir, {failed} percobaan gagal tercatat.', {
            banned: banned ?? 0,
            failed: totalFailed ?? 0
          })
        : d.root
          ? t('fail2ban belum terpasang untuk SSH.')
          : t('Tidak bisa dicek tanpa root.'),
      fix:
        !f2b && d.root
          ? {
              label: t('Pasang fail2ban'),
              command:
                'export DEBIAN_FRONTEND=noninteractive\napt-get update && apt-get install -y fail2ban\nsystemctl enable --now fail2ban\nsleep 2; fail2ban-client status sshd'
            }
          : undefined
    })

    const sshd = d.sshd ?? {}
    if (Object.keys(sshd).length) {
      const rootLogin = sshd.permitrootlogin ?? ''
      const password = sshd.passwordauthentication === 'yes'
      list.push({
        id: 'ssh-root',
        icon: 'user',
        title: t('Login SSH sebagai root'),
        level: rootLogin === 'yes' ? 'warn' : 'ok',
        detail:
          rootLogin === 'yes'
            ? t('root boleh login dengan password. Sebaiknya hanya dengan key, atau dimatikan.')
            : `PermitRootLogin ${rootLogin || '–'}.`,
        fix:
          rootLogin === 'yes'
            ? {
                label: t('Root hanya dengan key'),
                command:
                  "printf 'PermitRootLogin prohibit-password\\n' > /etc/ssh/sshd_config.d/10-seasible-root.conf\nsshd -t && { systemctl reload ssh 2>/dev/null || systemctl reload sshd; }"
              }
            : undefined
      })
      list.push({
        id: 'ssh-password',
        icon: 'key',
        title: t('Login SSH dengan password'),
        level: password ? 'warn' : 'ok',
        detail: password
          ? t(
              'Login password masih diizinkan, sasaran utama brute force. Pastikan semua user punya SSH key sebelum mematikannya.'
            )
          : t('Hanya login dengan key.')
      })
      list.push({
        id: 'ssh-port',
        icon: 'plug',
        title: t('Port SSH'),
        level: 'ok',
        detail: t('SSH di port {port}, maks {tries} percobaan per koneksi.', {
          port: sshd.port ?? '22',
          tries: sshd.maxauthtries ?? '?'
        })
      })
    } else {
      list.push({
        id: 'ssh',
        icon: 'key',
        title: t('Konfigurasi SSH'),
        level: 'unknown',
        detail: t('Tidak bisa dibaca tanpa root.')
      })
    }
    return list
  }

  const levels: Record<Level, { icon: IconName; class: string; label: string }> = {
    ok: { icon: 'check', class: 'text-emerald-400', label: tk('Aman') },
    warn: { icon: 'alert', class: 'text-amber-400', label: tk('Perlu dicek') },
    danger: { icon: 'alert', class: 'text-red-400', label: tk('Berisiko') },
    unknown: { icon: 'info', class: 'text-zinc-500', label: tk('Tidak diketahui') }
  }
</script>

<SectionFrame {inspector} section="security">
  {#snippet toolbar(data)}
    {@const list = checks(data)}
    {@const bad = list.filter((c) => c.level === 'warn' || c.level === 'danger').length}
    <Badge tone={bad ? 'warning' : 'success'} dot>
      {bad ? t('{n} hal perlu dicek', { n: bad }) : t('Pemeriksaan dasar aman')}
    </Badge>
  {/snippet}
  {#snippet children(data)}
    <ul class="divide-y divide-border rounded-lg border border-border">
      {#each checks(data) as check (check.id)}
        {@const level = levels[check.level]}
        <li class="flex items-start gap-3 px-3 py-2.5">
          <span
            class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-white/[0.04]"
          >
            <Icon name={check.icon} size={13} class="text-zinc-300" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="flex items-center gap-2 text-[13px] font-medium text-zinc-100">
              {check.title}
              <span class={['flex items-center gap-1 text-[11px] font-normal', level.class]}>
                <Icon name={level.icon} size={11} />
                {t(level.label)}
              </span>
            </p>
            <p class="mt-0.5 text-xs text-zinc-400">{check.detail}</p>
          </div>
          {#if check.fix}
            {@const fix = check.fix}
            <Button size="sm" variant="soft" icon="wand" onclick={() => onfix(fix.command)}>
              {fix.label}
            </Button>
          {/if}
        </li>
      {/each}
    </ul>

    <div class="grid gap-5 lg:grid-cols-2">
      <section class="flex flex-col gap-2">
        <SectionLabel>{t('User dengan shell')}</SectionLabel>
        <div class="flex flex-wrap gap-1.5 rounded-lg border border-border p-3">
          {#each data.shellUsers ?? [] as user (user)}
            <span
              class={[
                'flex h-6 items-center gap-1 rounded-md border px-2 font-mono text-xs',
                data.sudoers?.includes(user) || user === 'root'
                  ? 'border-amber-500/30 text-amber-200'
                  : 'border-border text-zinc-300'
              ]}
            >
              {#if data.sudoers?.includes(user) || user === 'root'}<Icon
                  name="crown"
                  size={11}
                />{/if}
              {user}
            </span>
          {:else}
            <span class="text-xs text-zinc-500">–</span>
          {/each}
        </div>
        <p class="text-[11px] text-zinc-600">{t('Ikon mahkota: root atau anggota group sudo.')}</p>
      </section>

      <section class="flex flex-col gap-2">
        <SectionLabel>{t('Login terakhir')}</SectionLabel>
        {#if data.logins?.length}
          <ul class="divide-y divide-border rounded-lg border border-border">
            {#each data.logins.slice(0, 8) as login, i (i)}
              <li class="flex h-8 items-center gap-3 px-3 text-xs">
                <span class="w-20 truncate font-mono text-zinc-200">{login.user}</span>
                <span class="w-32 truncate font-mono text-zinc-400">{login.from}</span>
                <span class="min-w-0 flex-1 truncate text-zinc-500">{login.when}</span>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="rounded-lg border border-border p-3 text-xs text-zinc-500">
            {t('Riwayat login tidak tersedia.')}
          </p>
        {/if}
      </section>
    </div>

    {#if data.updates?.length}
      <details class="group rounded-lg border border-border">
        <summary
          class="flex h-9 cursor-pointer list-none items-center gap-2 px-3 text-[13px] text-zinc-300"
        >
          <Icon name="chevronRight" size={13} class="transition-transform group-open:rotate-90" />
          {t('{n} paket bisa diperbarui', { n: data.updates.length })}
        </summary>
        <p class="border-t border-border p-3 font-mono text-[11px] leading-relaxed text-zinc-400">
          {data.updates.join(', ')}
        </p>
      </details>
    {/if}
    {#if data.firewall}
      <details class="group rounded-lg border border-border">
        <summary
          class="flex h-9 cursor-pointer list-none items-center gap-2 px-3 text-[13px] text-zinc-300"
        >
          <Icon name="chevronRight" size={13} class="transition-transform group-open:rotate-90" />
          {t('Aturan firewall')}
        </summary>
        <pre
          class="overflow-x-auto border-t border-border p-3 font-mono text-[11px] leading-relaxed text-zinc-400">{data.firewall}</pre>
      </details>
    {/if}
  {/snippet}
</SectionFrame>

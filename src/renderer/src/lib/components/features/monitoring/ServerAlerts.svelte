<script lang="ts">
  import type { ServerAlertKind } from '@shared/types'
  import { alerts } from '../../../stores/alerts.svelte'
  import { router } from '../../../stores/router.svelte'
  import { formatRelative } from '../../../utils/format'
  import { Button, Icon, type IconName } from '../../ui'

  const KINDS: Record<ServerAlertKind, { icon: IconName; label: string; tone: string }> = {
    offline: { icon: 'power', label: 'offline', tone: 'text-red-400' },
    disk: { icon: 'drive', label: 'disk hampir penuh', tone: 'text-amber-400' },
    memory: { icon: 'activity', label: 'RAM tinggi', tone: 'text-amber-400' },
    service: { icon: 'alert', label: 'service gagal', tone: 'text-orange-400' }
  }
  const ORDER: ServerAlertKind[] = ['offline', 'service', 'disk', 'memory']

  /** Tertutup secara bawaan supaya daftar masalah tidak mendorong isi halaman ke bawah. */
  const open = $derived(alerts.expanded)
  const toggle = (): void => alerts.setExpanded(!open)

  // Waktu relatif ikut berjalan walau daftar masalah tidak berubah.
  let now = $state(Date.now())
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 30_000)
    return () => clearInterval(timer)
  })
  function ago(iso: string): string {
    void now // dibaca supaya teks ikut diperbarui setiap kali `now` berganti
    return formatRelative(iso)
  }

  const checkedAt = $derived(
    alerts.active.reduce(
      (latest, a) => (a.checkedAt && a.checkedAt > latest ? a.checkedAt : latest),
      ''
    )
  )
  /** Ringkasan per jenis, mis. "2 offline · 1 disk hampir penuh". */
  const summary = $derived(
    ORDER.map((kind) => ({
      kind,
      count: alerts.active.filter((a) => a.kind === kind).length
    })).filter((s) => s.count > 0)
  )
  const hostCount = $derived(new Set(alerts.active.map((a) => a.hostId)).size)
  /** Urut per server lalu tingkat keparahan, supaya masalah satu server berdekatan. */
  const sorted = $derived(
    [...alerts.active].sort(
      (a, b) => a.host.localeCompare(b.host) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)
    )
  )
</script>

<!-- Masalah aktif dari pemantauan latar; tetap terpantau walau halaman ini ditutup. -->
{#if alerts.active.length}
  <section
    class="overflow-hidden rounded-lg border border-amber-500/30 bg-amber-500/[0.06]"
    aria-label="Masalah server aktif"
  >
    <div class="flex items-center gap-1 py-1 pr-1.5 pl-3">
      <button
        type="button"
        onclick={toggle}
        aria-expanded={open}
        class="flex h-7 min-w-0 flex-1 items-center gap-2 rounded text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <Icon name="alert" class="size-4 shrink-0 text-amber-400" />
        <span class="shrink-0 text-[13px] font-semibold text-zinc-100">
          {alerts.active.length} masalah di {hostCount} server
        </span>
        <span class="flex min-w-0 items-center gap-3 overflow-hidden text-xs text-zinc-400">
          {#each summary as item (item.kind)}
            <span class="flex shrink-0 items-center gap-1">
              <Icon name={KINDS[item.kind].icon} class={['size-3', KINDS[item.kind].tone]} />
              {item.count}
              {KINDS[item.kind].label}
            </span>
          {/each}
        </span>
        <span
          class="ml-auto shrink-0 pl-2 text-xs whitespace-nowrap text-zinc-500"
          title="Dicek ulang di latar secara berkala dan setiap kali halaman Monitoring refresh. Masalah hilang sendiri begitu beres."
        >
          {checkedAt ? `dicek ${ago(checkedAt)}` : 'dipantau di latar'}
        </span>
        <span class="flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-300">
          {open ? 'Tutup' : 'Lihat'}
          <Icon
            name="chevronDown"
            class={['size-3.5 transition-transform', open && 'rotate-180']}
          />
        </span>
      </button>
      <Button
        size="icon-sm"
        variant="ghost"
        icon="refresh"
        tooltip="Cek ulang sekarang"
        loading={alerts.checking}
        onclick={() => void alerts.check()}
      />
      <Button
        size="icon-sm"
        variant="ghost"
        icon="settings"
        tooltip="Atur notifikasi"
        onclick={() => router.go('settings', 'alerts')}
      />
    </div>
    {#if open}
      <ul
        class="max-h-56 divide-y divide-amber-500/10 overflow-y-auto border-t border-amber-500/20"
      >
        {#each sorted as alert (alert.key)}
          <li class="flex items-center gap-2.5 py-0.5 pr-1.5 pl-3" title={alert.detail}>
            <Icon
              name={KINDS[alert.kind].icon}
              class={['size-3.5 shrink-0', KINDS[alert.kind].tone]}
            />
            <p class="min-w-0 flex-1 truncate text-[13px] text-zinc-100">
              {alert.title}
              <span class="text-xs text-zinc-500">· {alert.detail}</span>
            </p>
            <span class="shrink-0 text-[11px] text-zinc-500 tabular-nums">
              sejak {ago(alert.at)}
            </span>
            <Button
              size="icon-sm"
              variant="ghost"
              icon="sparkle"
              tooltip="Diagnosa dengan asisten AI"
              class="text-primary-400"
              onclick={() => alerts.diagnose(alert)}
            />
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

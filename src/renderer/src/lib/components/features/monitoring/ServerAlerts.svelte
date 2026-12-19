<script lang="ts">
  import type { ServerAlertKind } from '@shared/types'
  import { alerts } from '../../../stores/alerts.svelte'
  import { router } from '../../../stores/router.svelte'
  import { formatRelative } from '../../../utils/format'
  import { Button, Icon, type IconName } from '../../ui'

  const ICON: Record<ServerAlertKind, IconName> = {
    offline: 'power',
    disk: 'drive',
    memory: 'activity',
    service: 'alert'
  }
</script>

<!-- Masalah aktif dari pemantauan latar; tetap terpantau walau halaman ini ditutup. -->
{#if alerts.active.length}
  <section
    class="rounded-lg border border-amber-500/30 bg-amber-500/[0.06]"
    aria-label="Masalah server aktif"
  >
    <header class="flex items-center gap-2 border-b border-amber-500/20 px-3 py-2">
      <Icon name="alert" class="size-4 text-amber-400" />
      <h2 class="text-[13px] font-semibold text-zinc-100">
        {alerts.active.length} masalah perlu perhatian
      </h2>
      <span class="text-xs text-zinc-500">
        · dipantau terus di latar, juga saat aplikasi diminimalkan
      </span>
      <Button
        size="sm"
        variant="ghost"
        icon="settings"
        class="ml-auto"
        onclick={() => router.go('settings')}
      >
        Atur notifikasi
      </Button>
    </header>
    <ul class="divide-y divide-amber-500/10">
      {#each alerts.active as alert (alert.key)}
        <li class="flex items-center gap-3 px-3 py-1.5">
          <Icon name={ICON[alert.kind]} class="size-4 shrink-0 text-amber-400" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-[13px] text-zinc-100">{alert.title}</p>
            <p class="truncate text-[11.5px] text-zinc-500">
              {alert.detail} · sejak {formatRelative(alert.at)}
            </p>
          </div>
          <Button size="sm" variant="soft" icon="sparkle" onclick={() => alerts.diagnose(alert)}>
            Diagnosa AI
          </Button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

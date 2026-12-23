<script lang="ts">
  import { onMount } from 'svelte'
  import { t } from '../../../i18n/index.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import {
    fullestDisk,
    memoryPercent,
    monitoring,
    needsAttention
  } from '../../../stores/monitoring.svelte'
  import { router } from '../../../stores/router.svelte'
  import { hostFix, needsSudoPassword, sudoFix } from '../../../utils/fixes'
  import { Button, Card, EmptyState, Icon } from '../../ui'
  import HostStatusBadge from './HostStatusBadge.svelte'

  /** Ringkasan status semua host untuk Dashboard. Memakai polling yang sama dengan halaman Monitoring. */
  const MAX_ROWS = 6

  onMount(() => monitoring.subscribe(() => inventory.activeHosts.map((h) => h.id)))

  const rows = $derived(
    inventory.activeHosts.slice(0, MAX_ROWS).map((host) => {
      const metrics = monitoring.metrics.get(host.id)
      const fix =
        metrics && metrics.status !== 'online'
          ? hostFix(host, metrics)
          : needsSudoPassword(host, metrics)
            ? sudoFix(host)
            : null
      return { host, metrics, fix }
    })
  )
  const pct = (value: number | null | undefined): string =>
    value == null ? '–' : `${Math.round(value)}%`
</script>

<Card title={t('Status server')} description={t('Langsung lewat SSH.')} padded={false}>
  {#snippet actions()}
    <Button size="sm" variant="ghost" onclick={() => router.go('monitoring')}>
      {t('Monitoring')}
    </Button>
  {/snippet}

  {#if inventory.activeHosts.length === 0}
    <EmptyState
      compact
      icon="server"
      title={t('Belum ada host')}
      description={t('Tambah host di Inventory untuk mulai memantau.')}
    />
  {:else}
    <ul class="divide-y divide-border">
      {#each rows as { host, metrics, fix } (host.id)}
        <li class="flex items-center gap-2 pr-3">
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-5 text-left transition-colors outline-none hover:bg-white/[0.02] focus-visible:bg-white/[0.03]"
            onclick={() => router.go('monitoring')}
          >
            <span class="min-w-0 flex-1">
              <span
                class="flex items-center gap-1.5 truncate text-[13px] font-medium text-zinc-100"
              >
                {host.name}
                {#if metrics && needsAttention(metrics)}
                  <span class="text-amber-400" title={t('Perlu perhatian')}>
                    <Icon name="alert" size={12} />
                  </span>
                {/if}
              </span>
              <span class="block truncate text-[11px] text-zinc-500 tabular-nums">
                {#if metrics?.status === 'online'}
                  CPU {pct(metrics.cpuPercent)} · RAM {pct(memoryPercent(metrics))} · Disk {pct(
                    fullestDisk(metrics)?.percent
                  )}
                {:else if metrics}
                  {metrics.error}
                {:else}
                  {host.address}
                {/if}
              </span>
            </span>
            <HostStatusBadge {metrics} />
          </button>
          {#if fix}
            <Button size="sm" variant="soft" icon={fix.icon} onclick={fix.run}>{fix.label}</Button>
          {/if}
        </li>
      {/each}
    </ul>
    {#if inventory.activeHosts.length > MAX_ROWS}
      <p class="border-t border-border px-5 py-2.5 text-xs text-zinc-500">
        {t('+{n} host lainnya di halaman Monitoring', {
          n: inventory.activeHosts.length - MAX_ROWS
        })}
      </p>
    {/if}
  {/if}
</Card>

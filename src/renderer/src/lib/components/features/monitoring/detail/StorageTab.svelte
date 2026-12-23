<script lang="ts">
  import { t } from '../../../../i18n/index.svelte'
  import { formatKb } from '../../../../utils/format'
  import { Badge, Button, Icon, Meter, SectionLabel } from '../../../ui'
  import DiskAnalysisPanel from './DiskAnalysisPanel.svelte'
  import SectionFrame from './SectionFrame.svelte'
  import type { HostInspector } from './inspect.svelte'

  let { inspector }: { inspector: HostInspector } = $props()

  /** Filesystem yang sedang dianalisa. */
  let mount = $state<string | null>(null)
</script>

<SectionFrame {inspector} section="storage">
  {#snippet children(data)}
    <section class="flex flex-col gap-2">
      <SectionLabel>Filesystem</SectionLabel>
      <div class="grid gap-3 lg:grid-cols-2">
        {#each data.filesystems ?? [] as fs (fs.device + fs.mount)}
          <div class="flex flex-col gap-2 rounded-lg border border-border p-3">
            <Meter
              label={fs.mount}
              percent={fs.sizeKb ? (fs.usedKb / fs.sizeKb) * 100 : 0}
              detail={`${formatKb(fs.usedKb)} / ${formatKb(fs.sizeKb)}`}
            />
            <div class="flex items-center gap-2 text-[11px] text-zinc-500">
              <span class="font-mono">{fs.device}</span>
              <Badge>{fs.type}</Badge>
              {#if fs.inodePercent != null}
                <span class={fs.inodePercent >= 80 ? 'text-amber-400' : ''}>
                  inode {fs.inodePercent}%
                </span>
              {/if}
              <Button
                size="sm"
                variant={mount === fs.mount ? 'soft' : 'ghost'}
                icon="search"
                class="ml-auto"
                onclick={() => (mount = fs.mount)}
              >
                {t('Analisa')}
              </Button>
            </div>
          </div>
        {:else}
          <p class="text-xs text-zinc-500">{t('Tidak ada filesystem dari disk fisik.')}</p>
        {/each}
      </div>
    </section>

    {#if mount}
      <DiskAnalysisPanel hostId={inspector.hostId} {mount} />
    {:else}
      <div
        class="flex items-center gap-3 rounded-lg border border-dashed border-border px-3 py-3 text-[13px] text-zinc-400"
      >
        <Icon name="search" size={15} class="text-amber-400" />
        <span class="flex-1">
          {t(
            'Cari apa yang memenuhi disk: folder dan file terbesar, file terhapus yang masih dipakai proses, log, Docker, cache, dan selisih yang tidak terlihat.'
          )}
        </span>
        <Button
          size="sm"
          variant="secondary"
          icon="search"
          onclick={() => (mount = data.filesystems?.[0]?.mount ?? '/')}
        >
          {t('Analisa {mount}', { mount: data.filesystems?.[0]?.mount ?? '/' })}
        </Button>
      </div>
    {/if}

    {#if data.blockDevices}
      <details class="group rounded-lg border border-border">
        <summary
          class="flex h-9 cursor-pointer list-none items-center gap-2 px-3 text-[13px] text-zinc-300"
        >
          <Icon name="chevronRight" size={13} class="transition-transform group-open:rotate-90" />
          {t('Perangkat blok (lsblk)')}
        </summary>
        <pre
          class="overflow-x-auto border-t border-border p-3 font-mono text-[11px] leading-relaxed text-zinc-400">{data.blockDevices}</pre>
      </details>
    {/if}
  {/snippet}
</SectionFrame>

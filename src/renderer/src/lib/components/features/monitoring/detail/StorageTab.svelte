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
      {#if data.filesystems?.length}
        <p class="text-xs text-zinc-500">
          {t(
            'Klik satu disk untuk mencari apa yang memenuhinya: folder dan file terbesar, log, Docker, cache, dan file terhapus yang masih dipakai proses.'
          )}
        </p>
      {/if}
      <div class="grid gap-3 lg:grid-cols-2">
        {#each data.filesystems ?? [] as fs (fs.device + fs.mount)}
          <button
            type="button"
            title={t('Analisa {mount}', { mount: fs.mount })}
            aria-pressed={mount === fs.mount}
            class={[
              'group flex flex-col gap-2 rounded-lg border p-3 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
              mount === fs.mount
                ? 'border-primary-500/50 bg-white/[0.04]'
                : 'border-border hover:border-white/20 hover:bg-white/[0.02]'
            ]}
            onclick={() => (mount = fs.mount)}
          >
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
              <Icon
                name="chevronRight"
                size={13}
                class={[
                  'ml-auto transition-transform',
                  mount === fs.mount
                    ? 'rotate-90 text-zinc-300'
                    : 'text-zinc-600 group-hover:text-zinc-300'
                ]}
              />
            </div>
          </button>
        {:else}
          <div class="flex items-center gap-3">
            <p class="text-xs text-zinc-500">{t('Tidak ada filesystem dari disk fisik.')}</p>
            <!-- ZFS, LXC, dan root lewat jaringan tidak muncul sebagai disk, tetapi bisa dianalisa. -->
            {#if !mount}
              <Button size="sm" variant="secondary" icon="search" onclick={() => (mount = '/')}>
                {t('Analisa {mount}', { mount: '/' })}
              </Button>
            {/if}
          </div>
        {/each}
      </div>
    </section>

    {#if mount}
      <DiskAnalysisPanel hostId={inspector.hostId} {mount} />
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

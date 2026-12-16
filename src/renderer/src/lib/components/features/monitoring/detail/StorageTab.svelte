<script lang="ts">
  import type { DirUsage } from '@shared/types'
  import { toMessage } from '@shared/errors'
  import { api } from '../../../../api/client'
  import { formatKb } from '../../../../utils/format'
  import { Badge, Button, Icon, Meter, SectionLabel, Skeleton } from '../../../ui'
  import SectionFrame from './SectionFrame.svelte'
  import type { HostInspector } from './inspect.svelte'

  let { inspector }: { inspector: HostInspector } = $props()

  let path = $state<string | null>(null)
  let entries = $state<DirUsage[]>([])
  let scanning = $state(false)
  let scanError = $state<string | null>(null)

  async function scan(target: string): Promise<void> {
    path = target
    scanning = true
    scanError = null
    try {
      entries = await api.monitoring.diskUsage(inspector.hostId, target)
    } catch (error) {
      scanError = toMessage(error)
      entries = []
    } finally {
      scanning = false
    }
  }

  const crumbs = $derived.by(() => {
    if (!path) return []
    const parts = path.split('/').filter(Boolean)
    return [
      { label: '/', path: '/' },
      ...parts.map((p, i) => ({ label: p, path: `/${parts.slice(0, i + 1).join('/')}` }))
    ]
  })
  const largest = $derived(Math.max(1, ...entries.map((e) => e.sizeKb)))
  const name = (p: string): string => p.split('/').pop() || p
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
                variant="ghost"
                icon="search"
                class="ml-auto"
                onclick={() => scan(fs.mount)}
              >
                Cari yang besar
              </Button>
            </div>
          </div>
        {:else}
          <p class="text-xs text-zinc-500">Tidak ada filesystem dari disk fisik.</p>
        {/each}
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <SectionLabel>Folder terbesar</SectionLabel>
        {#if path}
          <nav class="flex flex-wrap items-center gap-0.5 font-mono text-xs" aria-label="Lokasi">
            {#each crumbs as crumb, i (crumb.path)}
              {#if i > 1}<span class="text-zinc-600">/</span>{/if}
              <button
                type="button"
                class="rounded px-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
                onclick={() => scan(crumb.path)}
              >
                {crumb.label}
              </button>
            {/each}
          </nav>
        {/if}
      </div>
      {#if !path}
        <div
          class="flex items-center gap-3 rounded-lg border border-dashed border-border px-3 py-3 text-[13px] text-zinc-400"
        >
          <Icon name="folder" size={15} class="text-amber-400" />
          <span class="flex-1">
            Hitung ukuran tiap folder untuk menemukan apa yang memenuhi disk. Klik folder untuk
            masuk lebih dalam.
          </span>
          <Button size="sm" variant="secondary" icon="search" onclick={() => scan('/')}>
            Mulai dari /
          </Button>
        </div>
      {:else if scanning}
        <div class="flex flex-col gap-1.5">
          <p class="text-[11px] text-zinc-500">
            Menghitung {path}… folder besar bisa butuh beberapa detik.
          </p>
          {#each [0, 1, 2, 3] as i (i)}<Skeleton class="h-8 w-full" />{/each}
        </div>
      {:else if scanError}
        <p class="text-xs text-red-400">{scanError}</p>
      {:else if !entries.length}
        <p class="text-xs text-zinc-500">Folder kosong atau tidak bisa dibaca tanpa root.</p>
      {:else}
        <ul class="divide-y divide-border rounded-lg border border-border">
          {#each entries as entry (entry.path)}
            <li>
              <button
                type="button"
                class="group flex h-9 w-full items-center gap-3 px-3 text-left text-[13px] hover:bg-white/[0.02]"
                onclick={() => scan(entry.path)}
              >
                <Icon name="folder" size={13} class="shrink-0 text-amber-400" />
                <span class="w-48 truncate font-mono text-xs text-zinc-200" title={entry.path}>
                  {name(entry.path)}
                </span>
                <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                  <span
                    class="block h-full rounded-full bg-amber-400/70"
                    style:width={`${(entry.sizeKb / largest) * 100}%`}
                  ></span>
                </span>
                <span class="w-20 text-right text-zinc-300 tabular-nums">
                  {formatKb(entry.sizeKb)}
                </span>
                <Icon
                  name="chevronRight"
                  size={13}
                  class="text-zinc-600 group-hover:text-zinc-300"
                />
              </button>
            </li>
          {/each}
        </ul>
        {#if !data.root}
          <p class="text-[11px] text-amber-400/80">
            Tanpa root, folder milik user lain tidak ikut terhitung.
          </p>
        {/if}
      {/if}
    </section>

    {#if data.blockDevices}
      <details class="group rounded-lg border border-border">
        <summary
          class="flex h-9 cursor-pointer list-none items-center gap-2 px-3 text-[13px] text-zinc-300"
        >
          <Icon name="chevronRight" size={13} class="transition-transform group-open:rotate-90" />
          Perangkat blok (lsblk)
        </summary>
        <pre
          class="overflow-x-auto border-t border-border p-3 font-mono text-[11px] leading-relaxed text-zinc-400">{data.blockDevices}</pre>
      </details>
    {/if}
  {/snippet}
</SectionFrame>

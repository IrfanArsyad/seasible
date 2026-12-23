<script lang="ts">
  import { onMount } from 'svelte'
  import type { Host, HostFixJob } from '@shared/types'
  import { t } from '../../../../i18n/index.svelte'
  import { hostFixes } from '../../../../stores/host-fix.svelte'
  import { sudoFix } from '../../../../utils/fixes'
  import { formatDuration } from '../../../../utils/format'
  import { Button, Icon, LogViewer, Spinner } from '../../../ui'
  import { FIXES } from './security'

  /** Kemajuan perbaikan di satu server: langkah, output langsung, dan hasilnya. */
  let { host, job, onopenform }: { host: Host; job: HostFixJob; onopenform: () => void } = $props()

  const running = $derived(job.status === 'running')
  let root: HTMLElement
  // Panel ini muncul di atas daftar; tanpa ini ia bisa muncul di luar layar saat daftar tergulir.
  $effect(() => {
    if (running) root.scrollIntoView({ block: 'start' })
  })
  /** Output terbuka selama berjalan dan bila gagal; setelah berhasil cukup ringkasannya. */
  let choice = $state<boolean | null>(null)
  const showOutput = $derived(choice ?? job.status !== 'success')

  let now = $state(Date.now())
  onMount(() => {
    const timer = setInterval(() => (now = Date.now()), 1000)
    return () => clearInterval(timer)
  })
  const elapsed = $derived.by(() => {
    void now
    return formatDuration(job.startedAt, job.finishedAt)
  })

  const title = $derived.by(() => {
    if (job.status === 'success') return t('Perbaikan selesai')
    if (job.detached) return t('Koneksi putus')
    if (job.status === 'failed') return t('Perbaikan gagal')
    if (job.phase === 'starting') return t('Memulai…')
    if (job.phase === 'waiting') return t('Menunggu proses lain di server selesai…')
    if (job.phase === 'reconnecting') return t('Koneksi putus, menyambung lagi…')
    return t('Sedang dikerjakan di server…')
  })
</script>

<section
  bind:this={root}
  aria-label={t('Perbaikan')}
  class={[
    // shrink-0: panel detail menggulir, jadi bagian ini tidak boleh tergencet di jendela kecil.
    'flex shrink-0 flex-col overflow-hidden rounded-lg border',
    running
      ? 'border-sky-500/30 bg-sky-500/[0.05]'
      : job.status === 'success'
        ? 'border-emerald-500/30 bg-emerald-500/[0.05]'
        : 'border-red-500/30 bg-red-500/[0.05]'
  ]}
>
  <header class="flex min-h-10 items-center gap-2.5 py-1.5 pr-1.5 pl-3 text-[13px]">
    {#if running}
      <Spinner size={14} />
    {:else}
      <Icon
        name={job.status === 'success' ? 'check' : 'alert'}
        size={14}
        class={job.status === 'success' ? 'text-emerald-400' : 'text-red-400'}
      />
    {/if}
    <span class="font-medium text-zinc-100" role="status">{title}</span>
    <span class="text-xs text-zinc-500 tabular-nums">{elapsed}</span>
    <span class="flex-1"></span>
    {#if job.needsRoot}
      {@const fix = sudoFix(host)}
      <Button
        size="sm"
        variant="primary"
        icon={fix.icon}
        onclick={() => {
          onopenform()
          fix.run()
        }}
      >
        {fix.label}
      </Button>
    {/if}
    {#if job.output.trim()}
      <Button
        size="icon-sm"
        variant="ghost"
        icon="chevronDown"
        class={showOutput ? 'rotate-180' : ''}
        tooltip={showOutput ? t('Sembunyikan output') : t('Tampilkan output')}
        onclick={() => (choice = !showOutput)}
      />
    {/if}
    {#if !running}
      <Button
        size="icon-sm"
        variant="ghost"
        icon="x"
        tooltip={t('Tutup')}
        onclick={() => hostFixes.dismiss(job.hostId)}
      />
    {/if}
  </header>

  {#if job.message}
    <p class="px-3 pb-2.5 text-[13px] text-zinc-200">{job.message}</p>
  {/if}
  {#if job.steps.length}
    <ul class="flex flex-col gap-1 px-3 pb-2.5 text-xs">
      {#each job.steps as step (step.id)}
        <li class="flex items-start gap-2">
          <span class="flex h-4 w-3.5 shrink-0 items-center justify-center">
            {#if step.status === 'running' && running}
              <Spinner size={11} />
            {:else if step.status === 'success'}
              <Icon name="check" size={12} class="text-emerald-400" />
            {:else if step.status === 'failed'}
              <Icon name="x" size={12} class="text-red-400" />
            {:else}
              <span class="size-1.5 rounded-full bg-zinc-600"></span>
            {/if}
          </span>
          <span class={step.status === 'waiting' ? 'text-zinc-500' : 'text-zinc-200'}>
            {t(FIXES[step.id].label)}
            {#if step.note}<span class="text-zinc-400">· {step.note}</span>{/if}
          </span>
        </li>
      {/each}
    </ul>
  {/if}

  {#if showOutput && job.output.trim()}
    <div class="h-64 border-t border-border">
      <LogViewer chunks={[[{ text: job.output, className: '' }]]} />
    </div>
  {/if}
  {#if running}
    <p class="border-t border-border px-3 py-2 text-[11px] text-zinc-500">
      {t(
        'Berjalan di server, jadi tetap diselesaikan walau halaman ini atau Seasible ditutup. Update besar bisa beberapa menit.'
      )}
    </p>
  {/if}
</section>

<script lang="ts">
  import type { RunHostResult, RunSummary } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { runHostFix, runProblemHint } from '../../../utils/fixes'
  import { Button, Icon } from '../../ui'

  /**
   * Hasil run per host: host yang gagal tampil dengan penyebab dan tombol perbaikan,
   * host yang berhasil cukup sebagai ringkasan satu baris.
   */
  let { run }: { run: RunSummary } = $props()

  const hosts = $derived(run.hosts ?? [])

  const problems = $derived(hosts.filter((h) => h.problem || h.failed || h.unreachable))
  const passed = $derived(hosts.filter((h) => !problems.includes(h)))

  const counts = (h: RunHostResult): string =>
    [
      t('{n} ok', { n: h.ok }),
      h.changed && t('{n} berubah', { n: h.changed }),
      h.skipped && t('{n} dilewati', { n: h.skipped }),
      h.failed && t('{n} gagal', { n: h.failed })
    ]
      .filter(Boolean)
      .join(' · ')
</script>

<div class="max-h-72 overflow-y-auto border-b border-border">
  {#each problems as result (result.host)}
    {@const fix = runHostFix(result, inventory.hosts)}
    <div class="flex items-start gap-3 border-b border-border px-4 py-3 last:border-0">
      <Icon name="alert" size={14} class="mt-0.5 shrink-0 text-red-400" />
      <div class="min-w-0 flex-1">
        <p class="flex flex-wrap items-baseline gap-x-2 text-[13px]">
          <span class="font-mono font-medium text-zinc-100">{result.host}</span>
          <span class="text-xs text-red-300">
            {result.unreachable ? t('Tidak terjangkau') : t('Gagal')}
          </span>
          <span class="text-[11px] text-zinc-500 tabular-nums">{counts(result)}</span>
        </p>
        {#if result.problem}
          <p class="mt-1 text-xs leading-relaxed text-zinc-300">
            {runProblemHint(result.problem.kind, run)}
          </p>
          <p
            class="mt-1.5 line-clamp-3 font-mono text-[11px] leading-relaxed break-all text-zinc-500"
            title={result.problem.message}
          >
            {result.problem.message}
          </p>
        {/if}
      </div>
      {#if fix}
        <Button size="sm" variant="soft" icon={fix.icon} onclick={fix.run}>{fix.label}</Button>
      {/if}
    </div>
  {/each}

  {#if passed.length}
    <div class="flex flex-wrap gap-x-4 gap-y-1.5 px-4 py-2.5">
      {#each passed as result (result.host)}
        <span class="inline-flex items-center gap-1.5 text-xs" title={counts(result)}>
          <Icon name="check" size={12} class="text-emerald-400" />
          <span class="font-mono text-zinc-200">{result.host}</span>
          <span class="text-[11px] text-zinc-500 tabular-nums">{counts(result)}</span>
        </span>
      {/each}
    </div>
  {/if}
</div>

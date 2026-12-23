<script lang="ts">
  import type { HostInspect } from '@shared/types'
  import { t } from '../../../../i18n/index.svelte'
  import { Button, EmptyState, Input, SectionLabel } from '../../../ui'
  import FilterChips from './FilterChips.svelte'
  import SectionFrame from './SectionFrame.svelte'
  import type { HostInspector } from './inspect.svelte'
  import { matches } from './tabs'

  type Source = 'errors' | 'kernel' | 'auth'

  let { inspector }: { inspector: HostInspector } = $props()

  let source = $state<Source>('errors')
  let query = $state('')

  const linesOf = (data: HostInspect, s: Source): string[] =>
    s === 'auth'
      ? (data.authFailures ?? [])
      : ((s === 'errors' ? data.errors : data.kernel)?.split('\n').filter(Boolean) ?? [])

  /** IP yang paling sering gagal login, tanda percobaan brute force. */
  function attackers(lines: string[]): [string, number][] {
    const counts: Record<string, number> = {}
    for (const line of lines) {
      const ip = /from ([0-9a-f.:]+)/i.exec(line)?.[1]
      if (ip) counts[ip] = (counts[ip] ?? 0) + 1
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
  }

  function tone(line: string): string {
    if (/\b(fatal|panic|segfault|oom|out of memory|killed process)\b/i.test(line))
      return 'text-red-300'
    if (/\b(error|failed|failure)\b/i.test(line)) return 'text-amber-200'
    return 'text-zinc-300'
  }
</script>

<SectionFrame {inspector} section="logs">
  {#snippet toolbar(data)}
    <FilterChips
      bind:value={source}
      options={[
        {
          id: 'errors',
          label: t('Error sistem'),
          count: linesOf(data, 'errors').length,
          tone: 'warning'
        },
        { id: 'kernel', label: 'Kernel', count: linesOf(data, 'kernel').length },
        {
          id: 'auth',
          label: t('Login SSH gagal (24 jam)'),
          count: linesOf(data, 'auth').length,
          tone: 'danger'
        }
      ]}
    />
    <Input
      icon="search"
      placeholder={t('Saring baris')}
      bind:value={query}
      class="w-48"
      aria-label={t('Saring log')}
    />
  {/snippet}
  {#snippet children(data)}
    {@const all = linesOf(data, source)}
    {@const lines = all.filter((l) => matches(query, l)).reverse()}
    {#if source === 'auth' && all.length}
      {@const top = attackers(all)}
      {#if top.length}
        <section class="flex flex-col gap-2">
          <SectionLabel>{t('IP paling sering gagal')}</SectionLabel>
          <div class="flex flex-wrap gap-1.5">
            {#each top as [ip, count] (ip)}
              <span
                class="flex h-7 items-center gap-1.5 rounded-md border border-red-500/25 bg-red-500/[0.05] px-2 font-mono text-xs text-red-200"
              >
                {ip}<span class="text-red-400 tabular-nums">{count}×</span>
              </span>
            {/each}
          </div>
          <p class="text-[11px] text-zinc-500">
            {t(
              'Banyak percobaan dari satu IP biasanya brute force. Pasang fail2ban atau matikan login password SSH (lihat tab Keamanan).'
            )}
          </p>
        </section>
      {/if}
    {/if}
    {#if lines.length}
      <div class="flex items-center justify-between">
        <span class="text-[11px] text-zinc-500">
          {t('{n} baris, terbaru di atas', { n: lines.length })}
        </span>
        <Button
          size="sm"
          variant="ghost"
          icon="copy"
          onclick={() => navigator.clipboard.writeText(lines.join('\n'))}
        >
          {t('Salin')}
        </Button>
      </div>
      <ol
        class="max-h-[32rem] overflow-auto rounded-lg border border-border bg-black/20 py-1 font-mono text-[11px] leading-relaxed"
      >
        {#each lines as line, i (i)}
          <li class={['px-3 py-0.5 break-all hover:bg-white/[0.03]', tone(line)]}>{line}</li>
        {/each}
      </ol>
    {:else}
      <EmptyState
        compact
        icon={query ? 'search' : 'check'}
        title={query
          ? t('Tidak ada baris yang cocok')
          : source === 'auth'
            ? t('Tidak ada login SSH yang gagal')
            : t('Tidak ada error sejak boot')}
        description={!query && !data.root
          ? t('Tanpa root, sebagian log bisa tidak terbaca.')
          : undefined}
      />
    {/if}
  {/snippet}
</SectionFrame>

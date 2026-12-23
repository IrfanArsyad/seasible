<script lang="ts">
  import type { RunAccess } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { Icon } from '../../ui'

  /**
   * Cara membuka hasil run: alamat, user, dan password yang dilaporkan task.
   * `bare`: tanpa bingkai, untuk ditaruh di dalam kartu lain.
   */
  let { access, bare = false }: { access: RunAccess[]; bare?: boolean } = $props()

  /** Kunci `host|judul` yang password-nya sedang diperlihatkan. */
  let shown = $state<Record<string, boolean>>({})

  const multiHost = $derived(new Set(access.map((a) => a.host)).size > 1)

  /** URL yang bisa dibuka dari komputer ini (bukan alamat lokal server). */
  const openable = (url: string): boolean =>
    /^https?:\/\//.test(url) && !/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)

  async function copy(value: string, label: string): Promise<void> {
    await navigator.clipboard.writeText(value)
    toast.success(t('{label} disalin.', { label }))
  }
</script>

{#snippet field(
  label: string,
  value: string,
  opts: { secret?: boolean; key?: string; link?: boolean }
)}
  {@const hidden = opts.secret && !shown[opts.key ?? '']}
  <div class="flex min-w-0 items-center gap-2">
    <span class="w-16 shrink-0 text-[11px] text-zinc-500">{label}</span>
    {#if opts.link && openable(value)}
      <a
        href={value}
        target="_blank"
        rel="noreferrer"
        class="min-w-0 truncate font-mono text-[12.5px] text-primary-400 hover:underline"
        title={value}
      >
        {value}
      </a>
    {:else}
      <span
        class="min-w-0 truncate font-mono text-[12.5px] text-zinc-100 select-all"
        title={hidden ? '' : value}
      >
        {hidden ? '•'.repeat(Math.min(12, value.length)) : value}
      </span>
    {/if}
    <span class="ml-auto flex shrink-0 items-center">
      {#if opts.secret}
        <button
          type="button"
          class="flex size-6 items-center justify-center rounded text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
          aria-label={hidden
            ? t('Tampilkan {label}', { label })
            : t('Sembunyikan {label}', { label })}
          onclick={() => (shown[opts.key ?? ''] = !shown[opts.key ?? ''])}
        >
          <Icon name={hidden ? 'eye' : 'eyeOff'} size={13} />
        </button>
      {/if}
      <button
        type="button"
        class="flex size-6 items-center justify-center rounded text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
        aria-label={t('Salin {label}', { label })}
        onclick={() => copy(value, label)}
      >
        <Icon name="copy" size={13} />
      </button>
    </span>
  </div>
{/snippet}

<section
  class={[!bare && 'rounded-lg border border-primary-500/25 bg-primary-500/[0.04]']}
  aria-label={t('Info akses')}
>
  <header class="flex items-center gap-2 px-4 pt-3 pb-1">
    <Icon name="key" size={14} class="text-primary-400" />
    <h3 class="text-[13px] font-semibold text-zinc-100">{t('Akses')}</h3>
    <span class="text-xs text-zinc-500">{t('Cara membuka yang baru dipasang')}</span>
  </header>
  <div class="divide-y divide-border">
    {#each access as item (`${item.host}|${item.title}`)}
      {@const key = `${item.host}|${item.title}`}
      <div class="flex flex-col gap-1 px-4 py-2.5">
        <p class="flex items-baseline gap-2 text-[13px]">
          <span class="font-medium text-zinc-100">{item.title}</span>
          {#if multiHost}<span class="font-mono text-[11px] text-zinc-500">{item.host}</span>{/if}
        </p>
        {#if item.url}{@render field(t('Alamat'), item.url, { link: true })}{/if}
        {#if item.username}{@render field(t('User'), item.username, {})}{/if}
        {#if item.password}{@render field(t('Password'), item.password, { secret: true, key })}{/if}
        {#if item.note}
          <p class="text-xs leading-relaxed text-zinc-400">{item.note}</p>
        {/if}
      </div>
    {/each}
  </div>
</section>

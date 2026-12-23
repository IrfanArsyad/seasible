<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { Icon } from '../../ui'
  import {
    MENTION_ICON,
    MENTION_LABEL,
    type MentionKind,
    type MentionOption
  } from '../../../utils/mentions'

  /** Daftar pilihan "@" di atas kotak tulis. Navigasi keyboard diatur oleh pemanggil. */
  let {
    items,
    active,
    query,
    onpick,
    onhover
  }: {
    items: MentionOption[]
    active: number
    query: string
    onpick: (item: MentionOption) => void
    onhover: (index: number) => void
  } = $props()

  const TONE: Record<MentionKind, string> = {
    host: 'text-sky-400',
    group: 'text-violet-400',
    domain: 'text-orange-400',
    workflow: 'text-primary-400',
    playbook: 'text-amber-400',
    skill: 'text-emerald-400'
  }

  let list = $state<HTMLDivElement | null>(null)

  // Pilihan aktif selalu terlihat saat digulir dengan panah.
  $effect(() => {
    void active
    list?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  })
</script>

<div
  class="absolute right-0 bottom-full left-0 z-30 mb-2 overflow-hidden rounded-xl border border-border bg-card shadow-popover"
  role="listbox"
  aria-label={t('Sebut server, group, domain, workflow, playbook, atau skill')}
>
  <div class="flex items-center gap-2 border-b border-border px-3 py-1.5 text-[11px] text-zinc-500">
    <Icon name="search" size={12} />
    {#if query}
      {t('Mencari')} <b class="font-medium text-zinc-300">{query}</b>
    {:else}
      {t('Sebut server, group, domain, workflow, playbook, atau skill')}
    {/if}
    <span class="ml-auto">{t('↑↓ pilih · Enter/Tab sisipkan · Esc tutup')}</span>
  </div>
  <div bind:this={list} class="max-h-72 overflow-y-auto p-1">
    {#each items as item, i (item.kind + item.name)}
      <button
        type="button"
        role="option"
        aria-selected={i === active}
        data-active={i === active}
        class={[
          'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left',
          i === active ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
        ]}
        onmousedown={(e) => e.preventDefault()}
        onmouseenter={() => onhover(i)}
        onclick={() => onpick(item)}
      >
        <span
          class="flex size-6 shrink-0 items-center justify-center rounded-md bg-white/[0.05] {TONE[
            item.kind
          ]}"
        >
          <Icon name={MENTION_ICON[item.kind]} size={13} />
        </span>
        <span class="min-w-0 flex-1">
          <span class="flex items-center gap-1.5">
            <span class="truncate text-[13px] font-medium text-zinc-100">{item.name}</span>
            {#if item.state}
              <span
                class={[
                  'size-1.5 shrink-0 rounded-full',
                  item.state === 'online'
                    ? 'bg-emerald-400'
                    : item.state === 'offline'
                      ? 'bg-red-400'
                      : 'bg-zinc-600'
                ]}
                title={item.state === 'online'
                  ? 'Online'
                  : item.state === 'offline'
                    ? 'Offline'
                    : t('Nonaktif')}
              ></span>
            {/if}
          </span>
          <span class="block truncate text-[11.5px] text-zinc-500">{item.detail}</span>
        </span>
        <span class="shrink-0 text-[10.5px] tracking-wide text-zinc-500 uppercase">
          {t(MENTION_LABEL[item.kind])}
        </span>
      </button>
    {:else}
      <p class="px-3 py-3 text-xs text-zinc-500">
        {query
          ? t('Tidak ada yang cocok dengan "{query}".', { query })
          : t('Belum ada data. Tambahkan server di Inventory dulu.')}
      </p>
    {/each}
  </div>
</div>

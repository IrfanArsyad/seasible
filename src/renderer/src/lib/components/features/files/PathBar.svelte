<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { Icon } from '../../ui'

  /**
   * Lokasi folder sebagai breadcrumb yang bisa diklik. Klik area kosong (atau tombol pensil)
   * untuk mengetik path langsung.
   */
  interface Props {
    path: string | null
    home?: string
    onopen: (path: string) => void
  }

  let { path, home, onopen }: Props = $props()

  let editing = $state(false)
  let draft = $state('')
  let input = $state<HTMLInputElement | null>(null)

  let bar = $state<HTMLElement | null>(null)
  let width = $state(0)

  // Path panjang: tampilkan ujungnya (folder yang sedang dibuka).
  $effect(() => {
    void path
    void width
    if (bar) bar.scrollLeft = bar.scrollWidth
  })

  const segments = $derived.by(() => {
    if (!path) return []
    const parts = path.split('/').filter(Boolean)
    return parts.map((name, i) => ({ name, path: `/${parts.slice(0, i + 1).join('/')}` }))
  })

  function edit(): void {
    draft = path ?? '/'
    editing = true
    queueMicrotask(() => {
      input?.focus()
      input?.select()
    })
  }

  function submit(event: Event): void {
    event.preventDefault()
    let value = draft.trim()
    if (value === '~' && home) value = home
    else if (value.startsWith('~/') && home) value = `${home}${value.slice(1)}`
    editing = false
    if (value && value !== path) onopen(value.startsWith('/') ? value : `/${value}`)
  }
</script>

{#if editing}
  <form class="min-w-0 flex-1" onsubmit={submit}>
    <input
      bind:this={input}
      bind:value={draft}
      aria-label={t('Path folder')}
      spellcheck="false"
      class="h-8 w-full rounded-md border border-primary-500/50 bg-transparent px-2.5 font-mono text-[13px] text-zinc-100 outline-none"
      onblur={() => (editing = false)}
      onkeydown={(e) => {
        if (e.key === 'Escape') editing = false
      }}
    />
  </form>
{:else}
  <div
    class="flex h-8 min-w-0 flex-1 items-center rounded-md border border-border px-1.5 text-[13px]"
    role="toolbar"
    aria-label={t('Lokasi')}
  >
    <div
      bind:this={bar}
      bind:clientWidth={width}
      class="flex h-full min-w-0 flex-1 items-center gap-0.5 overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
    >
      <button
        type="button"
        class="flex shrink-0 items-center rounded px-1.5 py-0.5 font-mono text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
        onclick={() => onopen('/')}
        title="/"
      >
        /
      </button>
      {#each segments as segment, i (segment.path)}
        {#if i > 0}<Icon name="chevronRight" size={12} class="text-zinc-600" />{/if}
        <button
          type="button"
          class={[
            'shrink-0 rounded px-1.5 py-0.5 font-mono',
            i === segments.length - 1
              ? 'font-medium text-zinc-100'
              : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
          ]}
          onclick={() => onopen(segment.path)}
        >
          {segment.name}
        </button>
      {/each}
      <button
        type="button"
        class="h-full min-w-8 flex-1 cursor-text"
        aria-label={t('Ketik path')}
        onclick={edit}
      ></button>
    </div>
    <button
      type="button"
      class="shrink-0 rounded p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
      title={t('Ketik path')}
      aria-label={t('Ketik path')}
      onclick={edit}
    >
      <Icon name="pencil" size={13} />
    </button>
  </div>
{/if}

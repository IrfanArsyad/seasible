<script lang="ts" module>
  export interface TabItem<V> {
    id: V
    label: string
    count?: number
  }
</script>

<script lang="ts" generics="T extends string">
  import type { ClassValue } from 'svelte/elements'

  interface Props {
    tabs: TabItem<T>[]
    active: T
    /** `pill` = segmented control; `underline` = garis bawah di dalam kartu. */
    variant?: 'pill' | 'underline'
    class?: ClassValue | null
  }

  let { tabs, active = $bindable(), variant = 'pill', class: className }: Props = $props()

  const buttons: Record<string, HTMLButtonElement | undefined> = $state({})
  let container = $state<HTMLDivElement | null>(null)
  let indicator = $state({ left: 0, width: 0 })
  let animate = $state(false)

  function measure(): void {
    const el = buttons[active]
    if (!el) return
    indicator = { left: el.offsetLeft, width: el.offsetWidth }
  }

  $effect(() => {
    void active
    void tabs.length
    measure()
  })

  $effect(() => {
    if (!container) return
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    // Animasi baru aktif setelah posisi awal terukur, agar tidak meluncur dari kiri saat muncul.
    const frame = requestAnimationFrame(() => (animate = true))
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  })

  function onKeydown(event: KeyboardEvent): void {
    const index = tabs.findIndex((t) => t.id === active)
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = tabs[(index + step + tabs.length) % tabs.length]
    active = next.id
    buttons[next.id]?.focus()
  }
</script>

<div
  bind:this={container}
  role="tablist"
  tabindex="-1"
  onkeydown={onKeydown}
  class={[
    'relative flex items-center',
    variant === 'pill'
      ? 'h-8 w-fit max-w-full gap-0.5 overflow-x-auto rounded-md bg-white/[0.04] p-0.5'
      : 'gap-1 border-b border-border',
    className
  ]}
>
  <span
    aria-hidden="true"
    class={[
      'pointer-events-none absolute',
      variant === 'pill'
        ? 'inset-y-1 rounded-md bg-white/[0.06] shadow-sm ring-1 ring-white/[0.06]'
        : '-bottom-px h-0.5 rounded-full bg-primary-500',
      animate && 'transition-[left,width] duration-300 ease-[cubic-bezier(.2,.9,.3,1)]'
    ]}
    style:left="{indicator.left}px"
    style:width="{indicator.width}px"
  ></span>
  {#each tabs as tab (tab.id)}
    {@const selected = active === tab.id}
    <button
      bind:this={buttons[tab.id]}
      type="button"
      role="tab"
      aria-selected={selected}
      tabindex={selected ? 0 : -1}
      class={[
        'relative z-10 flex shrink-0 items-center gap-2 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
        variant === 'pill' ? 'h-7 rounded-[5px] px-2.5' : 'h-10 rounded-t-md px-3',
        selected ? 'text-zinc-50' : 'text-zinc-400 hover:text-zinc-200'
      ]}
      onclick={() => (active = tab.id)}
    >
      {tab.label}
      {#if tab.count !== undefined}
        <span
          class={[
            'rounded px-1.5 text-[11px] tabular-nums transition-colors',
            selected ? 'bg-primary-500/15 text-primary-300' : 'bg-white/[0.06] text-zinc-400'
          ]}
        >
          {tab.count}
        </span>
      {/if}
    </button>
  {/each}
</div>

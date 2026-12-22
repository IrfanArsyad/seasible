<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import { onMount } from 'svelte'
  import { layout } from '../../stores/layout.svelte'
  import { router } from '../../stores/router.svelte'
  import { runs } from '../../stores/runs.svelte'
  import { settings } from '../../stores/settings.svelte'
  import Icon from '../ui/Icon.svelte'
  import Tooltip from '../ui/Tooltip.svelte'
  import { HUE_TEXT } from '../../utils/hues'
  import { NAV_SECTIONS } from './nav'

  const collapsed = $derived(layout.collapsed)

  // Sorotan menu aktif yang meluncur ke item terpilih.
  const buttons: Record<string, HTMLButtonElement | undefined> = $state({})
  let highlight = $state({ top: 0, height: 0 })
  let animate = $state(false)

  function measure(): void {
    const el = buttons[router.current]
    if (el) highlight = { top: el.offsetTop, height: el.offsetHeight }
  }

  $effect(() => {
    void router.current
    void collapsed
    measure()
  })

  // Saat sidebar diciutkan, judul bagian dan jarak antarmenu mengecil: ukur ulang setiap kali
  // ukuran bagian menu berubah supaya sorotan tetap tepat di menu aktif.
  let nav = $state<HTMLElement | null>(null)
  $effect(() => {
    if (!nav) return
    const observer = new ResizeObserver(measure)
    for (const section of nav.children) observer.observe(section)
    return () => observer.disconnect()
  })

  onMount(() => {
    if (!settings.current) void settings.load().catch(() => undefined)
    const frame = requestAnimationFrame(() => (animate = true))
    return () => cancelAnimationFrame(frame)
  })
</script>

<aside
  class={[
    'relative flex shrink-0 flex-col overflow-hidden border-r border-border bg-sidebar transition-[width] duration-300 ease-[cubic-bezier(.2,.9,.3,1)]',
    collapsed ? 'w-[60px]' : 'w-60'
  ]}
>
  <nav
    bind:this={nav}
    class={[
      'relative flex flex-1 flex-col overflow-x-hidden overflow-y-auto px-3 py-3 [scrollbar-width:none]',
      collapsed ? 'gap-2' : 'gap-4'
    ]}
  >
    <span
      aria-hidden="true"
      class={[
        'pointer-events-none absolute right-3 left-3 rounded-md bg-white/[0.07] ring-1 ring-white/[0.05]',
        animate && 'transition-[top,height] duration-300 ease-[cubic-bezier(.2,.9,.3,1)]'
      ]}
      style:top="{highlight.top}px"
      style:height="{highlight.height}px"
    ></span>

    {#each NAV_SECTIONS as section (section.label)}
      <div class="flex flex-col gap-0.5">
        <div class={['flex items-center px-2.5', collapsed ? 'h-2' : 'h-6']}>
          {#if collapsed}
            <span class="h-px w-full bg-white/[0.06]"></span>
          {:else}
            <p class="truncate text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
              {t(section.label)}
            </p>
          {/if}
        </div>
        {#each section.items as item (item.id)}
          {@const active = router.current === item.id}
          <Tooltip content={t(item.label)} side="right" disabled={!collapsed}>
            {#snippet trigger(props)}
              <button
                {...props}
                bind:this={buttons[item.id]}
                type="button"
                class={[
                  'relative z-10 flex h-9 items-center gap-3 rounded-md px-2.5 text-[13px] font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
                  active
                    ? 'text-zinc-50'
                    : 'text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-100'
                ]}
                aria-current={active ? 'page' : undefined}
                aria-label={t(item.label)}
                onclick={() => router.go(item.id)}
              >
                <Icon
                  name={item.icon}
                  size={16}
                  class={[
                    'shrink-0 transition-[color,opacity]',
                    HUE_TEXT[item.hue],
                    !active && 'opacity-80'
                  ]}
                />
                <span
                  class={[
                    'flex-1 truncate text-left transition-opacity duration-200',
                    collapsed && 'opacity-0'
                  ]}
                >
                  {t(item.label)}
                </span>
                {#if item.id === 'runs' && runs.activeCount > 0}
                  <span
                    class={[
                      'flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary-500 px-1 text-[10px] font-semibold text-on-primary',
                      collapsed && 'absolute top-1 right-1 h-3.5 min-w-3.5 text-[9px]'
                    ]}
                  >
                    {runs.activeCount}
                  </span>
                {/if}
              </button>
            {/snippet}
          </Tooltip>
        {/each}
      </div>
    {/each}
  </nav>
</aside>

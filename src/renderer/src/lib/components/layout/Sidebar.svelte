<script lang="ts">
  import { onMount } from 'svelte'
  import { layout } from '../../stores/layout.svelte'
  import { router } from '../../stores/router.svelte'
  import { runs } from '../../stores/runs.svelte'
  import { settings } from '../../stores/settings.svelte'
  import logoMark from '../../../assets/logo-mark.png'
  import Icon from '../ui/Icon.svelte'
  import Kbd from '../ui/Kbd.svelte'
  import Tooltip from '../ui/Tooltip.svelte'
  import { HUE_TEXT } from '../../utils/hues'
  import { NAV_SECTIONS } from './nav'
  import SidebarFooter from './SidebarFooter.svelte'

  const collapsed = $derived(layout.collapsed)

  const executor = $derived.by(() => {
    const s = settings.current
    if (!s) return { label: 'Memuat...', ready: false }
    if (s.executor === 'direct') return { label: 'Langsung ke server', ready: true }
    if (s.executor === 'wsl') return { label: `WSL ${s.wsl.distro || 'default'}`, ready: true }
    return s.ssh.host
      ? { label: `${s.ssh.username}@${s.ssh.host}`, ready: true }
      : { label: 'Control node belum diatur', ready: false }
  })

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
  <!-- Logo + status executor + ciutkan -->
  <div class="flex h-14 shrink-0 items-center gap-2.5 px-3">
    <Tooltip
      content={collapsed ? `Lebarkan sidebar · Executor: ${executor.label}` : ''}
      side="right"
      disabled={!collapsed}
    >
      {#snippet trigger(props)}
        <button
          {...props}
          type="button"
          tabindex={collapsed ? 0 : -1}
          onclick={() => collapsed && layout.toggleSidebar()}
          class={[
            'relative flex size-9 shrink-0 items-center justify-center rounded-lg bg-solid-white p-1 ring-1 ring-border outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
            collapsed ? 'cursor-pointer' : 'cursor-default'
          ]}
          aria-label={collapsed ? 'Lebarkan sidebar' : 'Seasible'}
        >
          <img src={logoMark} alt="" class="size-full" draggable="false" />
          {#if collapsed}
            <span
              class={[
                'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-sidebar',
                executor.ready ? 'bg-emerald-400' : 'bg-amber-400'
              ]}
            ></span>
          {/if}
        </button>
      {/snippet}
    </Tooltip>
    {#if !collapsed}
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-semibold tracking-tight text-zinc-50">Seasible</p>
        <Tooltip content="Executor: tempat Ansible dijalankan. Klik untuk mengatur." side="bottom">
          {#snippet trigger(props)}
            <button
              {...props}
              type="button"
              onclick={() => router.go('settings')}
              class="flex max-w-full items-center gap-1.5 rounded text-[11px] text-zinc-500 outline-none hover:text-zinc-200 focus-visible:ring-[3px] focus-visible:ring-ring"
              aria-label={`Executor: ${executor.label}. Atur di Settings`}
            >
              <span
                class={[
                  'size-1.5 shrink-0 rounded-full',
                  executor.ready ? 'bg-emerald-400' : 'bg-amber-400'
                ]}
              ></span>
              <span class="truncate">{executor.label}</span>
            </button>
          {/snippet}
        </Tooltip>
      </div>
      <Tooltip content="Ciutkan sidebar" side="right">
        {#snippet trigger(props)}
          <button
            {...props}
            type="button"
            onclick={() => layout.toggleSidebar()}
            class="flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-200 focus-visible:ring-[3px] focus-visible:ring-ring"
            aria-label="Ciutkan sidebar"
          >
            <Icon name="panelLeft" size={15} />
          </button>
        {/snippet}
      </Tooltip>
    {/if}
  </div>

  <!-- Pencarian / command palette -->
  <div class="px-3 pb-2">
    <Tooltip content="Cari (Ctrl+K)" side="right" disabled={!collapsed}>
      {#snippet trigger(props)}
        <button
          {...props}
          type="button"
          onclick={() => layout.openCommand()}
          class={[
            'flex h-9 w-full items-center gap-2 rounded-md border border-border bg-white/[0.02] text-[13px] text-zinc-500 transition-colors outline-none hover:border-white/15 hover:text-zinc-300 focus-visible:ring-[3px] focus-visible:ring-ring',
            collapsed ? 'justify-center px-0' : 'px-2.5'
          ]}
          aria-label="Cari"
        >
          <Icon name="search" size={15} />
          {#if !collapsed}
            <span class="flex-1 truncate text-left">Cari...</span>
            <Kbd>Ctrl K</Kbd>
          {/if}
        </button>
      {/snippet}
    </Tooltip>
  </div>

  <nav
    class={[
      'relative flex flex-1 flex-col overflow-x-hidden overflow-y-auto px-3 py-2 [scrollbar-width:none]',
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
              {section.label}
            </p>
          {/if}
        </div>
        {#each section.items as item (item.id)}
          {@const active = router.current === item.id}
          <Tooltip content={item.label} side="right" disabled={!collapsed}>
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
                aria-label={item.label}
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
                  {item.label}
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

  <SidebarFooter {collapsed} />
</aside>

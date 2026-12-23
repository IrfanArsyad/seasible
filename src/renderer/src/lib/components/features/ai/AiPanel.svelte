<script lang="ts">
  import { fly } from 'svelte/transition'
  import { t } from '../../../i18n/index.svelte'
  import { ai } from '../../../stores/ai.svelte'
  import { layout } from '../../../stores/layout.svelte'
  import { pageLabel } from '../../../stores/page-context.svelte'
  import { router } from '../../../stores/router.svelte'
  import { settings } from '../../../stores/settings.svelte'
  import { AI_PROVIDER_LABEL } from '../../../utils/ai-providers'
  import { keys } from '../../../utils/platform'
  import { Button, Icon, Kbd } from '../../ui'
  import AiChatSafe from './AiChatSafe.svelte'
  import AiHistory from './AiHistory.svelte'
  import AiSkillsModal from './AiSkillsModal.svelte'

  let showHistory = $state(false)
  let showSkills = $state(false)

  /* ---------- Lebar panel: tarik tepi kiri untuk mengecilkan atau membesarkan ---------- */
  const WIDTH_KEY = 'seasible.ai-panel-width'
  const DEFAULT_WIDTH = 400
  const MIN_WIDTH = 360
  /** Panel lebih lebar dari ini memakai tata letak chat penuh, bukan versi ringkas. */
  const ROOMY_WIDTH = 560

  let width = $state(readWidth())
  let dragging = $state(false)
  let windowWidth = $state(window.innerWidth)
  /** Ruang minimal untuk halaman di sebelah panel, supaya isinya tidak terhimpit. */
  const PAGE_ROOM = 560
  const sidebarWidth = $derived(layout.collapsed ? 60 : 240)
  const maxWidth = $derived(
    Math.max(MIN_WIDTH, Math.min(1100, windowWidth - sidebarWidth - PAGE_ROOM))
  )
  /** Lebar yang tampil: ikut mengecil saat jendela dikecilkan, tanpa mengubah pilihan pengguna. */
  const shownWidth = $derived(clamp(width))

  function clamp(value: number): number {
    return Math.round(Math.min(maxWidth, Math.max(MIN_WIDTH, value)))
  }

  function readWidth(): number {
    const saved = Number(localStorage.getItem(WIDTH_KEY))
    return Number.isFinite(saved) && saved >= MIN_WIDTH ? saved : DEFAULT_WIDTH
  }

  function setWidth(value: number): void {
    width = clamp(value)
    localStorage.setItem(WIDTH_KEY, String(width))
  }

  function startDrag(event: PointerEvent): void {
    if (event.button !== 0) return
    event.preventDefault()
    const handle = event.currentTarget as HTMLElement
    handle.setPointerCapture(event.pointerId)
    const startX = event.clientX
    const startWidth = shownWidth
    dragging = true
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    const move = (e: PointerEvent): void => setWidth(startWidth + (startX - e.clientX))
    const stop = (): void => {
      dragging = false
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', stop)
      handle.removeEventListener('pointercancel', stop)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', stop)
    handle.addEventListener('pointercancel', stop)
  }

  function onHandleKey(event: KeyboardEvent): void {
    const step = event.shiftKey ? 80 : 24
    if (event.key === 'ArrowLeft') setWidth(shownWidth + step)
    else if (event.key === 'ArrowRight') setWidth(shownWidth - step)
    else if (event.key === 'Home') setWidth(MIN_WIDTH)
    else if (event.key === 'End') setWidth(maxWidth)
    else if (event.key === 'Enter') setWidth(DEFAULT_WIDTH)
    else return
    event.preventDefault()
  }
</script>

<svelte:window onresize={() => (windowWidth = window.innerWidth)} />

<!-- Panel asisten di sisi kanan: halaman tetap terlihat dan bisa dipakai di sebelahnya. -->
<aside
  class="relative flex shrink-0 flex-col border-l border-border bg-card"
  style:width={`${shownWidth}px`}
  transition:fly={{ x: 24, duration: 200 }}
  aria-label={t('Asisten AI')}
>
  <!-- Pegangan di tepi kiri: tarik untuk mengubah lebar, klik dua kali untuk lebar awal. -->
  <!-- Separator yang bisa difokus adalah pola 'window splitter' WAI-ARIA. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    role="separator"
    aria-orientation="vertical"
    aria-label={t('Ubah lebar panel asisten')}
    aria-valuemin={MIN_WIDTH}
    aria-valuemax={maxWidth}
    aria-valuenow={shownWidth}
    tabindex="0"
    title={t('Tarik untuk mengubah lebar · klik dua kali untuk lebar awal')}
    class="group absolute inset-y-0 -left-1.5 z-30 flex w-3 cursor-col-resize justify-center outline-none"
    onpointerdown={startDrag}
    ondblclick={() => setWidth(DEFAULT_WIDTH)}
    onkeydown={onHandleKey}
  >
    <span
      class={[
        'h-full w-0.5 transition-colors',
        dragging
          ? 'bg-brand'
          : 'bg-transparent group-hover:bg-brand/60 group-focus-visible:bg-brand'
      ]}
    ></span>
    <span
      class={[
        'absolute top-1/2 h-10 w-1.5 -translate-y-1/2 rounded-full border border-border bg-popover transition-opacity',
        dragging
          ? 'opacity-100'
          : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
      ]}
    ></span>
  </div>
  {#if dragging}
    <span
      class="pointer-events-none absolute top-16 left-3 z-30 rounded-md bg-popover px-2 py-1 text-[11px] text-zinc-300 tabular-nums shadow-popover ring-1 ring-border"
    >
      {shownWidth}px
    </span>
  {/if}
  <header class="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3">
    <span
      class="flex size-7 items-center justify-center rounded-md bg-primary-500/15 text-primary-300"
    >
      <Icon name="bot" size={15} />
    </span>
    <div class="min-w-0 flex-1">
      <p class="text-sm font-semibold text-zinc-50">{t('Asisten AI')}</p>
      <p class="truncate text-[11px] text-zinc-500">
        {#if settings.current}{`${AI_PROVIDER_LABEL[settings.current.ai.provider]} · `}{/if}{t(
          'Fokus: {page}',
          { page: t(pageLabel(router.current)) }
        )}
      </p>
    </div>
    <Button
      size="icon-sm"
      variant={showHistory ? 'soft' : 'ghost'}
      icon="clock"
      tooltip={t('Riwayat percakapan')}
      onclick={() => (showHistory = !showHistory)}
    />
    <Button
      size="icon-sm"
      variant="ghost"
      icon="book"
      tooltip={t('Skill asisten')}
      onclick={() => (showSkills = true)}
    />
    <Button
      size="icon-sm"
      variant="ghost"
      icon="plus"
      tooltip={t('Percakapan baru')}
      disabled={!ai.entries.length || ai.busy}
      onclick={() => ((showHistory = false), ai.reset())}
    />
    <Button
      size="icon-sm"
      variant="ghost"
      icon="external"
      tooltip={t('Buka layar penuh')}
      onclick={() => router.go('assistant')}
    />
    <Button
      size="icon-sm"
      variant="ghost"
      icon="x"
      tooltip={t('Tutup ({keys})', { keys: keys('Ctrl+J') })}
      onclick={() => (ai.panelOpen = false)}
    />
  </header>
  <div class="relative min-h-0 flex-1">
    <AiChatSafe compact={shownWidth < ROOMY_WIDTH} />
    {#if showHistory}
      <div class="absolute inset-0 z-20 bg-card" aria-label={t('Riwayat percakapan')}>
        <AiHistory onpick={() => (showHistory = false)} />
      </div>
    {/if}
  </div>
  <p class="border-t border-border px-3 py-1.5 text-[11px] text-zinc-500">
    <Kbd>{keys('Ctrl')}</Kbd>
    <Kbd>J</Kbd>
    {t('buka/tutup panel')}
  </p>
</aside>

<AiSkillsModal bind:open={showSkills} />

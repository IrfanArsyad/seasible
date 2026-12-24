/** Kelas bersama untuk semua kontrol form, supaya tampilannya seragam (gaya shadcn/ui). */
export const controlClass = [
  'w-full min-w-0 rounded-md border bg-field px-2.5 text-[13px] text-zinc-100 outline-none',
  'transition-[color,box-shadow,border-color] placeholder:text-zinc-500',
  'focus-visible:border-primary-500/70 focus-visible:ring-[3px] focus-visible:ring-ring',
  'disabled:cursor-not-allowed disabled:opacity-50'
].join(' ')

export const controlBorder = (invalid: boolean): string =>
  invalid
    ? 'border-red-500/70 focus-visible:border-red-500 focus-visible:ring-red-500/25'
    : 'border-input hover:border-white/15'

/**
 * Panel melayang: select, dropdown, popover. Beranimasi saat buka dan tutup. `nokey` menandai
 * untuk Svelte Flow bahwa Delete/Backspace di sini bukan untuk node di canvas.
 */
export const popoverClass = [
  'nokey',
  'z-50 rounded-lg border border-border bg-popover p-1 text-zinc-200 shadow-popover outline-none',
  'state-open:animate-in state-open:fade-in-0 state-open:zoom-in-95',
  'state-closed:animate-out state-closed:fade-out-0 state-closed:zoom-out-95',
  'data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2',
  'data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2'
].join(' ')

/** Baris item di dalam menu atau daftar pilihan. */
export const menuItemClass = [
  'relative flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none',
  'data-highlighted:bg-white/[0.07] data-highlighted:text-zinc-50',
  'data-disabled:pointer-events-none data-disabled:opacity-50'
].join(' ')

/** Lapisan gelap di belakang dialog dan sheet. */
/** Latar gelap di belakang dialog, tanpa z-index supaya lapisannya bisa dipilih. */
export const overlayBaseClass = [
  'fixed inset-0 bg-black/60 backdrop-blur-[2px]',
  'state-open:animate-in state-open:fade-in-0 state-closed:animate-out state-closed:fade-out-0'
].join(' ')

export const overlayClass = `z-50 ${overlayBaseClass}`

/** Label di atas kontrol form. */
export const labelClass = 'text-[13px] leading-none font-medium text-zinc-200'

<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import type { Snippet } from 'svelte'
  import { Dialog } from 'bits-ui'
  import Icon from './Icon.svelte'
  import { overlayBaseClass } from './styles'

  type Size = 'sm' | 'md' | 'lg' | 'xl' | 'full'

  interface Props {
    open?: boolean
    title: string
    description?: string
    size?: Size
    onclose?: () => void
    footer?: Snippet
    children: Snippet
    /** Selalu di atas dialog lain, misalnya konfirmasi yang dibuka dari dalam modal. */
    topmost?: boolean
  }

  let {
    open = $bindable(false),
    title,
    description,
    size = 'md',
    onclose,
    footer,
    children,
    topmost = false
  }: Props = $props()

  const widths: Record<Size, string> = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    // Hampir seluas jendela; isinya mengatur gulirannya sendiri (mis. editor).
    full: 'h-[calc(100dvh-6rem)] max-w-[100rem]'
  }

  let body = $state<HTMLElement | null>(null)

  /** Fokus ke kolom isian teks pertama, bukan tombol tutup. */
  function focusFirstField(event: Event): void {
    const root = body?.parentElement
    const field =
      root?.querySelector<HTMLElement>('[data-autofocus]') ??
      body?.querySelector<HTMLElement>(
        'input:not([type=hidden]):not([type=checkbox]):not([disabled]), textarea:not([disabled])'
      )
    event.preventDefault()
    // Tanpa kolom isian, fokus ke dialog itu sendiri agar tombol tutup tidak tampak terpilih.
    ;(field ?? root)?.focus()
  }
</script>

<Dialog.Root
  bind:open
  onOpenChange={(value) => {
    if (!value) onclose?.()
  }}
>
  <Dialog.Portal>
    <Dialog.Overlay class={[overlayBaseClass, topmost ? 'z-[60]' : 'z-50']} />
    <Dialog.Content
      onOpenAutoFocus={focusFirstField}
      class={[
        topmost ? 'z-[60]' : 'z-50',
        // Penanda Svelte Flow: Delete/Backspace di dialog tidak menghapus node di canvas di baliknya.
        'nokey',
        'fixed top-[calc(50%+20px)] left-1/2 flex max-h-[calc(100dvh-6rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col',
        'rounded-xl border border-border bg-card shadow-popover outline-none',
        'state-open:animate-in state-open:fade-in-0 state-open:zoom-in-95 state-open:slide-in-from-bottom-2',
        'state-closed:animate-out state-closed:fade-out-0 state-closed:zoom-out-95',
        'duration-200',
        widths[size]
      ]}
    >
      <header class="flex items-start justify-between gap-4 px-6 pt-5 pb-4">
        <div class="min-w-0">
          <Dialog.Title class="text-base font-semibold tracking-tight text-zinc-50">
            {title}
          </Dialog.Title>
          {#if description}
            <Dialog.Description class="mt-1 text-[13px] leading-relaxed text-zinc-400">
              {description}
            </Dialog.Description>
          {/if}
        </div>
        <Dialog.Close
          class="-mt-0.5 -mr-1 flex size-8 shrink-0 items-center justify-center rounded-md border border-input text-zinc-300 transition-colors outline-none hover:border-white/20 hover:bg-muted hover:text-zinc-50 focus-visible:ring-[3px] focus-visible:ring-ring"
          aria-label={t('Tutup')}
          title={t('Tutup (Esc)')}
        >
          <Icon name="x" size={15} />
        </Dialog.Close>
      </header>

      <div
        bind:this={body}
        class={[
          'min-h-0 flex-1 px-6 pb-5',
          size === 'full' ? 'flex flex-col overflow-hidden' : 'overflow-y-auto'
        ]}
      >
        {@render children()}
      </div>

      {#if footer}
        <footer
          class="flex flex-wrap justify-end gap-2 rounded-b-xl border-t border-border bg-white/[0.015] px-6 py-3.5"
        >
          {@render footer()}
        </footer>
      {/if}
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>

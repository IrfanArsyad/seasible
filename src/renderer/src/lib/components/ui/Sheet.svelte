<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import type { Snippet } from 'svelte'
  import { Dialog } from 'bits-ui'
  import Icon from './Icon.svelte'
  import { overlayClass } from './styles'

  interface Props {
    open?: boolean
    title: string
    description?: string
    /** Lebar panel, misalnya `max-w-xl`. */
    width?: string
    onclose?: () => void
    header?: Snippet
    footer?: Snippet
    children: Snippet
  }

  let {
    open = $bindable(false),
    title,
    description,
    width = 'max-w-xl',
    onclose,
    header,
    footer,
    children
  }: Props = $props()
</script>

<Dialog.Root
  bind:open
  onOpenChange={(value) => {
    if (!value) onclose?.()
  }}
>
  <Dialog.Portal>
    <Dialog.Overlay class={overlayClass} />
    <!-- Mulai di bawah title bar (top-10) supaya tombol Tutup tidak tertimpa tombol jendela Windows. -->
    <Dialog.Content
      onOpenAutoFocus={(event) => event.preventDefault()}
      class={[
        'fixed top-10 bottom-0 right-0 z-50 rounded-tl-lg border-t flex w-full flex-col border-l border-border bg-card shadow-popover outline-none',
        'state-open:animate-in state-open:slide-in-from-right state-open:duration-300',
        'state-closed:animate-out state-closed:slide-out-to-right state-closed:duration-200',
        width
      ]}
    >
      <header class="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div class="min-w-0 flex-1">
          <Dialog.Title class="truncate text-base font-semibold tracking-tight text-zinc-50">
            {title}
          </Dialog.Title>
          {#if description}
            <Dialog.Description class="mt-0.5 text-[13px] text-zinc-400">
              {description}
            </Dialog.Description>
          {/if}
          {@render header?.()}
        </div>
        <Dialog.Close
          class="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-input px-2.5 text-[13px] font-medium text-zinc-300 transition-colors outline-none hover:border-white/20 hover:bg-muted hover:text-zinc-50 focus-visible:ring-[3px] focus-visible:ring-ring"
          aria-label={t('Tutup')}
          title={t('Tutup (Esc)')}
        >
          <Icon name="x" size={14} />
          {t('Tutup')}
        </Dialog.Close>
      </header>
      <div class="flex min-h-0 flex-1 flex-col">
        {@render children()}
      </div>
      {#if footer}
        <footer class="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-3">
          {@render footer()}
        </footer>
      {/if}
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>

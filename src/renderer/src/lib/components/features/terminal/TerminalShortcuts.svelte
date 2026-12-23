<script lang="ts">
  import { Popover } from 'bits-ui'
  import { t } from '../../../i18n/index.svelte'
  import { TERMINAL_SHORTCUTS, terminals } from '../../../stores/terminal.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { popoverClass } from '../../ui/styles'
</script>

<!-- Daftar pintasan keyboard terminal; tombol selain ini diteruskan ke server. -->
<Popover.Root>
  <Popover.Trigger
    class="flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-zinc-400 transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:ring-[3px] focus-visible:ring-ring"
    aria-label={t('Pintasan keyboard terminal')}
  >
    <Icon name="keyboard" size={15} class="text-sky-400" />
    {terminals.fontSize}px
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content
      side="bottom"
      align="end"
      sideOffset={6}
      collisionPadding={8}
      onOpenAutoFocus={(event) => event.preventDefault()}
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        terminals.active?.term.focus()
      }}
      class={[popoverClass, 'w-[34rem] p-3 origin-(--bits-floating-transform-origin)']}
    >
      <p class="mb-2 text-xs font-semibold text-zinc-100">{t('Keyboard di terminal')}</p>
      <dl class="grid grid-cols-[minmax(0,15rem)_1fr] gap-x-4 gap-y-1.5 text-xs">
        {#each TERMINAL_SHORTCUTS as [keys, action] (keys)}
          <dt class="font-mono text-[11px] text-zinc-300">{t(keys)}</dt>
          <dd class="text-zinc-400">{t(action)}</dd>
        {/each}
      </dl>
      <div class="mt-3 flex items-center gap-1 border-t border-border pt-2.5 text-xs text-zinc-400">
        <span class="mr-auto">{t('Ukuran huruf {size}px', { size: terminals.fontSize })}</span>
        <button
          type="button"
          class="rounded px-2 py-0.5 hover:bg-white/[0.06] hover:text-zinc-100"
          aria-label={t('Perkecil huruf')}
          onclick={() => terminals.zoom(-1)}
        >
          A−
        </button>
        <button
          type="button"
          class="rounded px-2 py-0.5 hover:bg-white/[0.06] hover:text-zinc-100"
          onclick={() => terminals.zoom(0)}
        >
          {t('Reset')}
        </button>
        <button
          type="button"
          class="rounded px-2 py-0.5 hover:bg-white/[0.06] hover:text-zinc-100"
          aria-label={t('Perbesar huruf')}
          onclick={() => terminals.zoom(1)}
        >
          A+
        </button>
      </div>
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { SHORTCUTS } from '../../../editor/sublime'
  import { Button, Icon, Kbd } from '../../ui'

  /** Panel daftar shortcut di samping editor file, bisa tetap terbuka sambil mengetik. */
  let { onclose }: { onclose: () => void } = $props()

  const isMac = navigator.userAgent.includes('Mac')
  const label = (keys: string): string => (isMac ? keys.replaceAll('Ctrl', '⌘') : keys)
</script>

<aside class="flex min-h-0 w-80 shrink-0 flex-col border-l border-border bg-card">
  <header class="flex items-center gap-2 border-b border-border px-3 py-1.5">
    <Icon name="book" size={15} class="text-sky-400" />
    <p class="flex-1 text-[13px] font-semibold text-zinc-50">{t('Shortcut')}</p>
    <Button size="icon-sm" variant="ghost" icon="x" tooltip={t('Tutup')} onclick={onclose} />
  </header>
  <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
    {#each SHORTCUTS as group (group.title)}
      <section>
        <p class="mb-1.5 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
          {t(group.title)}
        </p>
        <dl class="flex flex-col gap-1.5 text-[12px]">
          {#each group.items as item (item.keys)}
            <div class="flex items-start justify-between gap-3">
              <dt class="min-w-0 text-zinc-300">{t(item.info)}</dt>
              <dd class="shrink-0 whitespace-nowrap"><Kbd>{label(item.keys)}</Kbd></dd>
            </div>
          {/each}
        </dl>
      </section>
    {/each}
  </div>
</aside>

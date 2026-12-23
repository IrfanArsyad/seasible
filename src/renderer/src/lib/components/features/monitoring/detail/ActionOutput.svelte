<script lang="ts">
  import type { ServiceActionResult } from '@shared/types'
  import { t } from '../../../../i18n/index.svelte'
  import { Button, Icon } from '../../../ui'

  /** Hasil aksi terakhir (log, restart, kill) dengan output yang bisa disalin. */
  let { result, onclose }: { result: ServiceActionResult; onclose: () => void } = $props()

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(result.output)
  }
</script>

<div class="flex flex-col gap-2 rounded-lg border border-border bg-black/20 p-3">
  <div class="flex items-center gap-2 text-xs">
    <Icon
      name={result.ok ? 'check' : 'alert'}
      size={12}
      class={result.ok ? 'text-emerald-400' : 'text-amber-400'}
    />
    <span class="min-w-0 flex-1 truncate text-zinc-300">{result.message}</span>
    {#if result.output.trim()}
      <Button
        size="icon-sm"
        variant="ghost"
        icon="copy"
        tooltip={t('Salin output')}
        onclick={copy}
      />
    {/if}
    <Button size="icon-sm" variant="ghost" icon="x" tooltip={t('Tutup')} onclick={onclose} />
  </div>
  {#if result.output.trim()}
    <pre
      class="max-h-80 overflow-auto rounded-md bg-black/30 p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-zinc-300">{result.output.trim()}</pre>
  {/if}
</div>

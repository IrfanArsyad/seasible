<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { Button } from '../../ui'

  /** Lewati pintasan saat pengguna sedang mengetik di form inspector atau editor. */
  function typing(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null
    return Boolean(
      el?.closest('input, textarea, select, [contenteditable="true"], .cm-editor, [role="dialog"]')
    )
  }

  function onKeydown(event: KeyboardEvent): void {
    if (typing(event.target)) return
    const mod = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    if (mod && key === 'z' && !event.shiftKey) {
      event.preventDefault()
      workflows.undo()
    } else if (mod && (key === 'y' || (key === 'z' && event.shiftKey))) {
      event.preventDefault()
      workflows.redo()
    } else if (mod && key === 'd' && !workflows.locked) {
      event.preventDefault()
      workflows.duplicateSelection()
    } else if (event.shiftKey && event.altKey && key === 'f' && !workflows.locked) {
      event.preventDefault()
      workflows.tidy()
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<!-- Toolbar melayang di atas canvas: riwayat, rapikan, gandakan, hapus, kunci. -->
<div
  class="flex items-center gap-0.5 rounded-lg border border-border bg-popover/95 p-1 shadow-popover backdrop-blur"
  role="toolbar"
  aria-label={t('Alat canvas')}
>
  <Button
    size="icon-sm"
    variant="ghost"
    icon="undo"
    tooltip={t('Urungkan (Ctrl+Z)')}
    disabled={!workflows.past.length}
    onclick={() => workflows.undo()}
  />
  <Button
    size="icon-sm"
    variant="ghost"
    icon="redo"
    tooltip={t('Ulangi (Ctrl+Y)')}
    disabled={!workflows.future.length}
    onclick={() => workflows.redo()}
  />
  <span class="mx-1 h-5 w-px bg-border"></span>
  <Button
    size="sm"
    variant="ghost"
    icon="wand"
    tooltip={t('Susun node otomatis mengikuti sambungan (Shift+Alt+F)')}
    disabled={workflows.locked || workflows.nodes.length < 2}
    onclick={() => workflows.tidy()}
  >
    {t('Rapikan')}
  </Button>
  <Button
    size="icon-sm"
    variant="ghost"
    icon="copy"
    tooltip={t('Gandakan node terpilih (Ctrl+D)')}
    disabled={workflows.locked || !workflows.hasSelection}
    onclick={() => workflows.duplicateSelection()}
  />
  <Button
    size="icon-sm"
    variant="ghost"
    icon="trash"
    tooltip={t('Hapus yang dipilih (Delete). Klik garis sambungan untuk memilihnya.')}
    disabled={workflows.locked || !workflows.hasSelection}
    onclick={() => workflows.deleteSelection()}
  />
  <span class="mx-1 h-5 w-px bg-border"></span>
  <Button
    size="icon-sm"
    variant={workflows.locked ? 'soft' : 'ghost'}
    icon={workflows.locked ? 'lock' : 'unlock'}
    tooltip={workflows.locked
      ? t('Canvas terkunci. Klik untuk membuka.')
      : t('Kunci canvas supaya node tidak tergeser')}
    aria-pressed={workflows.locked}
    onclick={() => (workflows.locked = !workflows.locked)}
  />
</div>

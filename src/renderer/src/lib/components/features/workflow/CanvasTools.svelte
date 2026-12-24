<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { isMac, keys } from '../../../utils/platform'
  import { isTyping } from '../../../utils/typing'
  import { Button } from '../../ui'

  function onKeydown(event: KeyboardEvent): void {
    if (isTyping(event.target)) return
    const mod = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    if (mod && key === 'd' && !workflows.locked) {
      event.preventDefault()
      workflows.duplicateSelection()
    } else if (
      event.shiftKey &&
      event.altKey &&
      // Di macOS ⌥⇧F menghasilkan huruf lain, jadi dicek lewat posisi tombolnya.
      (isMac ? event.code === 'KeyF' : key === 'f') &&
      !workflows.locked
    ) {
      event.preventDefault()
      workflows.tidy()
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<!-- Toolbar melayang di atas canvas: riwayat, rapikan, gandakan, hapus, kunci. Ctrl+Z/Y ada di WorkflowPage karena berlaku juga di daftar langkah. -->
<div
  class="flex items-center gap-0.5 rounded-lg border border-border bg-popover/95 p-1 shadow-popover backdrop-blur"
  role="toolbar"
  aria-label={t('Alat canvas')}
>
  <Button
    size="icon-sm"
    variant="ghost"
    icon="undo"
    tooltip={t('Urungkan ({keys})', { keys: keys('Ctrl+Z') })}
    disabled={!workflows.past.length}
    onclick={() => workflows.undo()}
  />
  <Button
    size="icon-sm"
    variant="ghost"
    icon="redo"
    tooltip={t('Ulangi ({keys})', { keys: keys('Ctrl+Y', 'Ctrl+Shift+Z') })}
    disabled={!workflows.future.length}
    onclick={() => workflows.redo()}
  />
  <span class="mx-1 h-5 w-px bg-border"></span>
  <Button
    size="sm"
    variant="ghost"
    icon="wand"
    tooltip={t('Susun langkah otomatis mengikuti sambungan ({keys})', {
      keys: keys('Shift+Alt+F')
    })}
    disabled={workflows.locked || workflows.nodes.length < 2}
    onclick={() => workflows.tidy()}
  >
    {t('Rapikan')}
  </Button>
  <Button
    size="icon-sm"
    variant="ghost"
    icon="copy"
    tooltip={t('Gandakan yang dipilih ({keys})', { keys: keys('Ctrl+D') })}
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
      : t('Kunci canvas supaya langkah tidak tergeser')}
    aria-pressed={workflows.locked}
    onclick={() => (workflows.locked = !workflows.locked)}
  />
</div>

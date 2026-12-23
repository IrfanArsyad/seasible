<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { api } from '../../../api/client'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { formatBytes } from '../../../utils/format'
  import { isMac } from '../../../utils/platform'
  import type { Extension } from '@codemirror/state'
  import { detectFormat, detectIndent } from '../../../editor/language'
  import { mariana } from '../../../editor/mariana'
  import { editorStatus, sublime, type EditorStatus } from '../../../editor/sublime'
  import { Alert, Button, CodeEditor, Modal, Spinner } from '../../ui'
  import EditorShortcuts from './EditorShortcuts.svelte'

  /**
   * Sunting file teks kecil (maksimal 1 MB) langsung di server, dengan shortcut dan skema warna
   * Sublime Text. Tampilannya mengikuti format file: kode, tabel TSV/CSV, atau log. Penyimpanan ditolak bila file diubah di server sejak dibuka,
   * supaya perubahan orang lain tidak tertimpa diam-diam.
   */
  interface Props {
    open?: boolean
    hostId: string
    path: string | null
    onsaved?: () => void
  }

  let { open = $bindable(false), hostId, path, onsaved }: Props = $props()

  let content = $state('')
  let original = $state('')
  let mtime = $state<number | undefined>(undefined)
  let size = $state(0)
  let loading = $state(false)
  let saving = $state(false)
  let error = $state<string | null>(null)

  /** Baris CRLF dipertahankan: editor memakai LF, diubah kembali saat menyimpan. */
  let crlf = $state(false)
  /** File diubah orang lain di server sejak dibuka. */
  let changed = $state(false)
  /** Permintaan terakhir; jawaban file sebelumnya yang datang terlambat diabaikan. */
  let request = 0

  const dirty = $derived(content !== original)

  let editor = $state<CodeEditor | null>(null)
  let format = $state.raw<{ name: string | null; support: Extension }>({
    name: null,
    support: []
  })
  let indent = $state('    ')
  const START: EditorStatus = { line: 1, column: 1, cursors: 1, selected: 0, cell: null }
  let status = $state.raw(START)
  let shortcutsOpen = $state(false)
  const extensions = [
    sublime({ onclose: () => void close() }),
    editorStatus((next) => (status = next))
  ]

  // Begitu file terbuka langsung bisa diketik.
  $effect(() => editor?.focus())

  $effect(() => {
    if (open && path) void load(path)
  })

  async function load(file: string): Promise<void> {
    const id = ++request
    loading = true
    error = null
    changed = false
    content = original = ''
    try {
      const text = await api.files.readText(hostId, file)
      const kind = detectFormat(file, text.content)
      const support = await kind.load()
      if (id !== request) return
      format = { name: kind.name, support }
      indent = kind.indent ?? detectIndent(text.content, kind.name)
      status = START
      // Hanya bila semua baris CRLF; campuran dibiarkan jadi LF seperti editor lain.
      crlf = text.content.includes('\r\n') && !/(^|[^\r])\n/.test(text.content)
      content = original = text.content.replace(/\r\n?/g, '\n')
      mtime = text.mtime
      size = text.size
    } catch (e) {
      if (id === request) error = (e as Error).message
    } finally {
      if (id === request) loading = false
    }
  }

  /** `force`: timpa walau file sudah diubah orang lain. */
  async function save(force = false): Promise<void> {
    if (!path || saving || loading || error) return
    saving = true
    const text = content
    const id = request
    const file = path
    try {
      const saved = await api.files.writeText(
        hostId,
        file,
        crlf ? text.replace(/\n/g, '\r\n') : text,
        force ? undefined : mtime
      )
      // Editor bisa sudah membuka file lain: keadaannya tidak boleh ditimpa hasil simpan ini.
      const current = id === request
      if (saved.changed) {
        if (current) changed = true
        else toast.error(t('Gagal menyimpan'), file)
        return
      }
      toast.success(t('Tersimpan di server'), file)
      onsaved?.()
      if (!current) return
      changed = false
      // Ketikan selama menyimpan tetap dianggap belum tersimpan.
      original = text
      mtime = saved.mtime
      size = saved.size
    } catch (e) {
      toast.error(t('Gagal menyimpan'), (e as Error).message)
    } finally {
      saving = false
    }
  }

  /** ⌘W di luar area teks (kotak cari, tombol) akan menutup seluruh jendela lewat menu macOS. */
  function onKeydown(event: KeyboardEvent): void {
    if (!open || !isMac || event.defaultPrevented) return
    if (!event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    if (event.key.toLowerCase() !== 'w') return
    event.preventDefault()
    void close()
  }

  async function close(): Promise<void> {
    if (
      dirty &&
      !(await confirmDialog.ask({
        title: t('Buang perubahan?'),
        message: t('Perubahan di file ini belum disimpan ke server.'),
        confirmLabel: t('Buang'),
        danger: true
      }))
    )
      return
    open = false
  }
</script>

<svelte:window onkeydown={onKeydown} />

<Modal
  bind:open={() => open, (value) => (value ? (open = true) : void close())}
  title={path ? (path.split('/').pop() ?? path) : ''}
  description={path ?? ''}
  size="full"
>
  {#if changed}
    <Alert
      tone="warning"
      class="mb-3"
      title={t('File ini sudah diubah di server sejak dibuka. Perubahanmu belum disimpan.')}
    >
      {#snippet action()}
        <div class="flex gap-2">
          <Button size="sm" variant="soft" icon="refresh" onclick={() => path && load(path)}>
            {t('Muat versi server')}
          </Button>
          <Button size="sm" variant="soft" onclick={() => save(true)}>
            {t('Timpa dengan versiku')}
          </Button>
        </div>
      {/snippet}
    </Alert>
  {/if}
  <div
    class={[
      'flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card text-zinc-200',
      // Pesan galat memakai warna tema aplikasi, yang tidak terbaca di atas latar editor.
      !error && 'editor-mariana'
    ]}
  >
    {#if loading}
      <div class="flex flex-1 items-center justify-center"><Spinner /></div>
    {:else if error}
      <div class="p-4"><Alert tone="danger" title={error} /></div>
    {:else}
      <div class="flex min-h-0 flex-1">
        <div class="min-w-0 flex-1 [&>div]:rounded-none [&>div]:border-0">
          <CodeEditor
            bind:this={editor}
            bind:value={content}
            onsave={() => save()}
            language={format.support}
            colors={mariana(format.name)}
            {indent}
            {extensions}
          />
        </div>
        {#if shortcutsOpen}
          <EditorShortcuts
            onclose={() => {
              shortcutsOpen = false
              editor?.focus()
            }}
          />
        {/if}
      </div>
      <div
        class="flex h-7 shrink-0 items-center gap-4 border-t border-border bg-card px-3 text-[11.5px] text-zinc-500 tabular-nums"
      >
        <span>
          {t('Baris {line}, Kolom {column}', { line: status.line, column: status.column })}
        </span>
        {#if status.cell}
          <span class="max-w-60 truncate text-zinc-200">
            {t('Kolom {n}', { n: status.cell.index })}{status.cell.title
              ? `: ${status.cell.title}`
              : ''}
          </span>
        {/if}
        {#if status.cursors > 1}<span>{t('{n} kursor', { n: status.cursors })}</span>{/if}
        {#if status.selected}
          <span>{t('{n} karakter dipilih', { n: status.selected })}</span>
        {/if}
        <span class={['ml-auto', dirty && 'text-amber-400']}>
          {dirty ? t('Belum disimpan') : t('Tersimpan')}
        </span>
        <span>{indent === '\t' ? 'Tab' : t('Spasi: {n}', { n: indent.length })}</span>
        <span>{crlf ? 'CRLF' : 'LF'}</span>
        <span>{formatBytes(size)}</span>
        <span>{format.name ?? t('Teks polos')}</span>
      </div>
    {/if}
  </div>
  {#snippet footer()}
    <Button
      variant={shortcutsOpen ? 'soft' : 'ghost'}
      icon="book"
      class="mr-auto"
      aria-pressed={shortcutsOpen}
      onclick={() => (shortcutsOpen = !shortcutsOpen)}
    >
      {t('Shortcut')}
    </Button>
    <Button variant="ghost" onclick={close}>{t('Tutup')}</Button>
    <Button
      variant="primary"
      icon="save"
      loading={saving}
      disabled={!dirty || loading || !!error}
      onclick={() => save()}
    >
      {t('Simpan ke server')}
    </Button>
  {/snippet}
</Modal>

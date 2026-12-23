<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { api } from '../../../api/client'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { formatBytes } from '../../../utils/format'
  import { Alert, Button, CodeEditor, Modal, Spinner } from '../../ui'

  /**
   * Sunting file teks kecil (maksimal 1 MB) langsung di server. Penyimpanan ditolak bila file
   * diubah di server sejak dibuka, supaya perubahan orang lain tidak tertimpa diam-diam.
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
      if (id !== request) return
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

<Modal
  bind:open={() => open, (value) => (value ? (open = true) : void close())}
  title={path ? (path.split('/').pop() ?? path) : ''}
  description={path ?? ''}
  size="xl"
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
      'flex min-h-0 flex-col overflow-hidden rounded-lg border border-border',
      changed ? 'h-[calc(60vh-6rem)]' : 'h-[calc(60vh-1.5rem)]'
    ]}
  >
    {#if loading}
      <div class="flex flex-1 items-center justify-center"><Spinner /></div>
    {:else if error}
      <div class="p-4"><Alert tone="danger" title={error} /></div>
    {:else}
      <CodeEditor bind:value={content} onsave={() => save()} />
    {/if}
  </div>
  {#snippet footer()}
    <span class="mr-auto text-xs text-zinc-500">
      {#if !loading && !error}
        {formatBytes(size)}{crlf ? ' · CRLF' : ''} · {dirty ? t('Belum disimpan') : t('Tersimpan')} ·
        {t('Ctrl+S untuk menyimpan')}
      {/if}
    </span>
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

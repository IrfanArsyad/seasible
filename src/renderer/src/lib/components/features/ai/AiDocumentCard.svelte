<script lang="ts">
  import type { AiDocument, ShareTarget } from '@shared/types'
  import { api } from '../../../api/client'
  import { i18n, t } from '../../../i18n/index.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { formatBytes } from '../../../utils/format'
  import { Button, Icon } from '../../ui'

  /**
   * Kartu file buatan asisten. Bisa dibagikan ke WhatsApp/Telegram Desktop, diseret ke jendela
   * chat, dibuka, atau disimpan permanen. File sementara dihapus otomatis setelah dibagikan.
   */
  let { document }: { document: AiDocument } = $props()

  let status = $state<'checking' | 'ready' | 'gone'>('checking')
  let deleteAt = $state<string | null>(null)
  let sharing = $state<ShareTarget | null>(null)

  $effect(() => {
    const id = document.id
    void api.documents
      .exists(id)
      .then((ok) => (status = ok ? 'ready' : 'gone'))
      .catch(() => (status = 'gone'))
    return api.documents.onRemoved((removed) => {
      if (removed === id) status = 'gone'
    })
  })

  const until = $derived(
    deleteAt
      ? new Date(deleteAt).toLocaleTimeString(i18n.tag, { hour: '2-digit', minute: '2-digit' })
      : ''
  )

  async function share(target: ShareTarget): Promise<void> {
    sharing = target
    const result = await attempt(() => api.documents.share(document.id, target))
    sharing = null
    if (!result) return
    deleteAt = result.deleteAt
    toast.success(
      target === 'whatsapp' ? t('Siap dikirim ke WhatsApp') : t('Siap dikirim ke Telegram'),
      result.message
    )
  }

  async function saveAs(): Promise<void> {
    const path = await attempt(() => api.documents.saveAs(document.id))
    if (path) toast.success(t('Dokumen disimpan'), path)
  }

  function onDragStart(event: DragEvent): void {
    event.preventDefault()
    api.documents.startDrag(document.id)
  }
</script>

<div
  class={[
    'flex flex-col gap-2.5 rounded-lg border border-border bg-card p-3',
    status === 'gone' && 'opacity-60'
  ]}
>
  <div
    class="flex items-center gap-3"
    draggable={status === 'ready'}
    ondragstart={onDragStart}
    role="group"
    aria-label={t('Dokumen {name}', { name: document.name })}
    title={status === 'ready'
      ? t('Seret ke jendela chat WhatsApp atau Telegram untuk mengirim')
      : undefined}
  >
    <span
      class={[
        'grid size-10 shrink-0 place-items-center rounded-md text-[10px] font-bold tracking-wide',
        document.format === 'pdf'
          ? 'bg-red-500/12 text-red-400 ring-1 ring-red-500/25 ring-inset'
          : 'bg-sky-500/12 text-sky-400 ring-1 ring-sky-500/25 ring-inset'
      ]}
    >
      {document.format.toUpperCase()}
    </span>
    <div class="min-w-0 flex-1">
      <p class="truncate text-[13px] font-medium text-zinc-100">{document.name}</p>
      <p class="truncate text-[11.5px] text-zinc-500">
        {#if status === 'gone'}
          {t('Sudah dihapus dari komputer ini')}
        {:else if deleteAt}
          {formatBytes(document.size)} · {t('dihapus otomatis pukul {time}', { time: until })}
        {:else}
          {formatBytes(document.size)} · {t('file sementara, bisa diseret ke chat')}
        {/if}
      </p>
    </div>
    {#if status === 'ready'}
      <Button
        size="icon-sm"
        variant="ghost"
        icon="eye"
        tooltip={t('Buka')}
        onclick={() => attempt(() => api.documents.open(document.id))}
      />
      <Button
        size="icon-sm"
        variant="ghost"
        icon="download"
        tooltip={t('Simpan salinan…')}
        onclick={saveAs}
      />
      <Button
        size="icon-sm"
        variant="ghost"
        icon="trash"
        tooltip={t('Hapus sekarang')}
        onclick={() => attempt(() => api.documents.remove(document.id))}
      />
    {/if}
  </div>
  {#if status === 'ready'}
    <div class="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        icon="chat"
        class="[&_svg]:!text-emerald-500"
        loading={sharing === 'whatsapp'}
        onclick={() => share('whatsapp')}
      >
        WhatsApp
      </Button>
      <Button
        size="sm"
        icon="telegram"
        class="[&_svg]:!text-sky-500"
        loading={sharing === 'telegram'}
        onclick={() => share('telegram')}
      >
        Telegram
      </Button>
      {#if deleteAt}
        <span class="flex items-center gap-1 text-[11.5px] text-zinc-500">
          <Icon name="clock" size={12} />
          {t('Sudah terkirim? Hapus sekarang dengan ikon tempat sampah.')}
        </span>
      {/if}
    </div>
  {/if}
</div>

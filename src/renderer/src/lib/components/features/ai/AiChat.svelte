<script lang="ts">
  import { onMount, tick } from 'svelte'
  import type { AiImage, RunAccess } from '@shared/types'
  import { i18n, t } from '../../../i18n/index.svelte'
  import { ai, type AiEntry } from '../../../stores/ai.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { pageLabel, pageSuggestions } from '../../../stores/page-context.svelte'
  import { playbooks } from '../../../stores/playbooks.svelte'
  import { router } from '../../../stores/router.svelte'
  import { runs } from '../../../stores/runs.svelte'
  import { settings } from '../../../stores/settings.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { workflows } from '../../../stores/workflows.svelte'
  import { attempt } from '../../../utils/action'
  import { formatDuration } from '../../../utils/format'
  import { mentions } from '../../../stores/mentions.svelte'
  import {
    activeMention,
    filterMentions,
    splitMentions,
    type MentionOption
  } from '../../../utils/mentions'
  import AiMentionMenu from './AiMentionMenu.svelte'
  import { Alert, Badge, Button, DropdownMenu, Icon, Spinner, Tooltip } from '../../ui'
  import { api } from '../../../api/client'
  import { aiConfigured } from '../../../utils/ai-providers'
  import { imageFiles, imageUrl, MAX_ATTACHMENTS, readImage } from '../../../utils/images'
  import AiDocumentCard from './AiDocumentCard.svelte'
  import RunAccessCard from '../runs/RunAccessCard.svelte'
  import AiModeMenu from './AiModeMenu.svelte'
  import AiModelMenu from './AiModelMenu.svelte'
  import AiText from './AiText.svelte'
  import AiUsageMeter, { formatTokens, formatUsd } from './AiUsageMeter.svelte'

  /** `compact`: tampilan sempit untuk panel samping. */
  let { compact = false }: { compact?: boolean } = $props()

  let dragging = $state(false)
  let preview = $state<string | null>(null)
  let scroller = $state<HTMLDivElement | null>(null)
  let fileInput = $state<HTMLInputElement | null>(null)
  let textarea = $state<HTMLTextAreaElement | null>(null)
  /** Tetap menempel ke bawah selama pengguna tidak menggulir ke atas untuk membaca. */
  let pinned = $state(true)
  let now = $state(Date.now())
  /** "@kata" yang sedang diketik: menu rujukan terbuka selama ini tidak null. */
  let mention = $state<{ query: string; start: number } | null>(null)
  let mentionIndex = $state(0)
  let mirror = $state<HTMLDivElement | null>(null)

  const mentionItems = $derived(mention ? filterMentions(mentions.options, mention.query) : [])
  /** Isi kotak tulis dengan rujukan yang dikenal disorot (lapisan di belakang textarea). */
  const draftParts = $derived(splitMentions(ai.draft, mentions.isKnown))
  const draftHasMention = $derived(draftParts.some((p) => p.mention))

  onMount(() => mentions.ensureLoaded())

  const configured = $derived(aiConfigured(settings.current?.ai))
  const canSend = $derived(configured && Boolean(ai.draft.trim() || ai.attachments.length))
  const lastUserId = $derived(ai.entries.findLast((e) => e.kind === 'user')?.id)
  /** Jawaban terakhir (atau error terakhir) yang bisa diulang. */
  const retryId = $derived.by(() => {
    if (ai.busy) return undefined
    const last = ai.entries.findLast((e) => e.kind !== 'tool' && e.kind !== 'approval')
    return last && last.kind !== 'user' ? last.id : undefined
  })
  const elapsed = $derived(
    ai.turnStartedAt ? Math.max(0, Math.round((now - ai.turnStartedAt) / 1000)) : 0
  )
  /** Tampilkan "Berpikir…" saat model sedang bekerja tapi belum menulis teks. */
  const thinking = $derived.by(() => {
    if (!ai.busy) return false
    const last = ai.entries.at(-1)
    if (!last) return true
    if (last.kind === 'approval') return last.state !== 'pending'
    if (last.kind === 'tool') return last.status !== 'running'
    // Teks berhenti mengalir tapi giliran belum selesai: model sedang menyusun langkah berikutnya.
    if (last.kind === 'assistant') return now - ai.lastActivity > 3000
    return last.kind === 'user' || last.kind === 'plan'
  })
  const preparing = $derived(ai.entries.at(-1)?.kind === 'assistant')
  /** Langkah rencana yang sedang dikerjakan, untuk indikator berpikir. */
  const currentStep = $derived.by(() => {
    if (!ai.busy) return ''
    const plan = ai.entries.findLast((e) => e.kind === 'plan')
    return plan?.kind === 'plan'
      ? (plan.items.find((i) => i.status === 'in_progress')?.step ?? '')
      : ''
  })

  const SUGGESTIONS = $derived(pageSuggestions(router.current))

  // Gulir ke bawah setiap ada isi baru, kecuali pengguna sedang membaca bagian atas.
  $effect(() => {
    void ai.entries.length
    const last = ai.entries.at(-1)
    void (last && 'text' in last ? last.text : last)
    const el = scroller
    if (el && pinned) void tick().then(() => el.scrollTo({ top: el.scrollHeight }))
  })

  // Pesan baru dari pengguna selalu membawa kembali ke bawah.
  $effect(() => {
    void lastUserId
    pinned = true
  })

  // Penghitung waktu saat model bekerja.
  $effect(() => {
    if (!ai.turnStartedAt) return
    now = Date.now()
    const timer = setInterval(() => (now = Date.now()), 1000)
    return () => clearInterval(timer)
  })

  function onScroll(): void {
    const el = scroller
    if (el) pinned = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  function toBottom(): void {
    pinned = true
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' })
  }

  async function send(text?: string): Promise<void> {
    await ai.submit(text)
  }

  function edit(entry: Extract<AiEntry, { kind: 'user' }>): void {
    ai.edit(entry)
    void tick().then(() => {
      textarea?.focus()
      textarea?.setSelectionRange(ai.draft.length, ai.draft.length)
    })
  }

  /** Tambah gambar dari paste, drag & drop, atau tombol lampirkan. */
  async function attach(files: File[]): Promise<void> {
    if (!files.length || !configured) return
    const room = MAX_ATTACHMENTS - ai.attachments.length
    if (room <= 0) {
      toast.info(t('Maksimal {n} gambar per pesan.', { n: MAX_ATTACHMENTS }))
      return
    }
    if (files.length > room)
      toast.info(t('Hanya {n} gambar pertama yang dilampirkan.', { n: room }))
    for (const file of files.slice(0, room)) {
      try {
        ai.attachments.push(await readImage(file))
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error))
      }
    }
  }

  function onPaste(event: ClipboardEvent): void {
    const files = imageFiles(event.clipboardData)
    if (!files.length) return
    event.preventDefault()
    void attach(files)
  }

  function onDrop(event: DragEvent): void {
    dragging = false
    const files = imageFiles(event.dataTransfer)
    if (!files.length) return
    event.preventDefault()
    void attach(files)
  }

  function onDragOver(event: DragEvent): void {
    if (!configured || ![...(event.dataTransfer?.types ?? [])].includes('Files')) return
    event.preventDefault()
    dragging = true
  }

  /** Baca "@kata" di posisi kursor untuk membuka, menyaring, atau menutup menu rujukan. */
  function updateMention(): void {
    const el = textarea
    if (!el || el.selectionStart !== el.selectionEnd) {
      mention = null
      return
    }
    const next = activeMention(ai.draft, el.selectionStart)
    if (next?.query !== mention?.query || next?.start !== mention?.start) mentionIndex = 0
    mention = next
    if (next) mentions.ensureLoaded()
  }

  /** Ganti "@kata" yang sedang diketik dengan rujukan terpilih. */
  function pickMention(item: MentionOption): void {
    const el = textarea
    if (!el || !mention) return
    const caret = el.selectionStart
    const insert = `@${item.token} `
    const after = ai.draft
      .slice(caret)
      .replace(/^[\w.\-\]]*/, '')
      .replace(/^ /, '')
    ai.draft = ai.draft.slice(0, mention.start) + insert + after
    const pos = mention.start + insert.length
    mention = null
    void tick().then(() => {
      el.focus()
      el.setSelectionRange(pos, pos)
    })
  }

  /** Tombol @: sisipkan "@" di posisi kursor lalu buka menunya. */
  function startMention(): void {
    const el = textarea
    if (!el) return
    const at = el.selectionStart ?? ai.draft.length
    const before = ai.draft.slice(0, at)
    const insert = before && !/\s$/.test(before) ? ' @' : '@'
    ai.draft = before + insert + ai.draft.slice(el.selectionEnd ?? at)
    void tick().then(() => {
      el.focus()
      el.setSelectionRange(at + insert.length, at + insert.length)
      updateMention()
    })
  }

  function syncMirror(): void {
    if (mirror && textarea) mirror.scrollTop = textarea.scrollTop
  }

  function onKeydown(event: KeyboardEvent): void {
    if (mention && !event.isComposing) {
      const count = mentionItems.length
      if (event.key === 'ArrowDown' && count) {
        event.preventDefault()
        mentionIndex = (mentionIndex + 1) % count
        return
      }
      if (event.key === 'ArrowUp' && count) {
        event.preventDefault()
        mentionIndex = (mentionIndex - 1 + count) % count
        return
      }
      if ((event.key === 'Enter' || event.key === 'Tab') && !event.shiftKey && count) {
        event.preventDefault()
        pickMention(mentionItems[mentionIndex] ?? mentionItems[0])
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        mention = null
        return
      }
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault()
      void send()
    } else if (event.key === 'Escape' && ai.busy) {
      event.preventDefault()
      void ai.stop()
    } else if (event.key === 'ArrowUp' && !ai.draft && !ai.busy) {
      // Panggil lagi pesan terakhir untuk diketik ulang.
      const last = ai.lastUser()
      if (last?.text) {
        event.preventDefault()
        ai.draft = last.text
      }
    }
  }

  /** Perkiraan ukuran lampiran dari panjang base64. */
  const imageSize = (image: AiImage): string => {
    const kb = (image.data.length * 3) / 4 / 1024
    return kb < 1024 ? `${Math.round(kb)} KB` : `${(kb / 1024).toFixed(1)} MB`
  }

  const runAccess = (runId: string | undefined): RunAccess[] =>
    runId ? (runs.items.find((r) => r.id === runId)?.access ?? []) : []

  /** Judul file dari jawaban: judul Markdown pertama, atau kalimat pertamanya. */
  function titleOf(text: string): string {
    const heading = /^#{1,3}\s+(.+)$/m.exec(text)?.[1]
    const line = heading ?? text.split('\n').find((l) => l.trim()) ?? t('Jawaban asisten')
    return (
      line
        .replace(/[*_`#>|]/g, '')
        .trim()
        .slice(0, 60) || t('Jawaban asisten')
    )
  }

  /** Jadikan jawaban asisten file MD/PDF sementara yang bisa dibagikan ke WhatsApp/Telegram. */
  async function makeFile(entryId: string, format: 'md' | 'pdf'): Promise<void> {
    const entry = ai.entries.find((e) => e.id === entryId)
    if (!entry || entry.kind !== 'assistant') return
    const document = await attempt(() =>
      api.documents.create({ title: titleOf(entry.text), content: entry.text, format })
    )
    if (!document) return
    entry.documents = [...(entry.documents ?? []), document]
    void ai.persist()
  }

  async function copyText(text: string, message = t('Jawaban disalin.')): Promise<void> {
    await navigator.clipboard.writeText(text)
    toast.success(message)
  }

  const timeLabel = (iso?: string): string =>
    iso ? new Date(iso).toLocaleTimeString(i18n.tag, { hour: '2-digit', minute: '2-digit' }) : ''

  function openPlaybook(name: string): void {
    playbooks.requested = name
    router.go('playbooks')
  }

  /** Lama sebuah tool: berjalan terus saat running, ditampilkan setelah selesai bila ≥ 10 detik. */
  function toolTime(entry: { status: string; startedAt?: number; endedAt?: number }): {
    text: string
    long: boolean
  } {
    if (!entry.startedAt) return { text: '', long: false }
    const running = entry.status === 'running'
    const end = running ? now : entry.endedAt
    if (!end) return { text: '', long: false }
    const ms = end - entry.startedAt
    if (ms < (running ? 3000 : 10_000)) return { text: '', long: false }
    return {
      text: formatDuration(new Date(entry.startedAt).toISOString(), new Date(end).toISOString()),
      long: running && ms > 60_000
    }
  }

  function openRun(runId: string): void {
    runs.selectedId = runId
    router.go('runs')
  }

  async function openWorkflow(id: string): Promise<void> {
    if (workflows.currentId !== id && workflows.dirty) {
      const ok = await confirmDialog.ask({
        title: t('Buang perubahan di canvas?'),
        message: t('Workflow yang sedang terbuka punya perubahan yang belum disimpan.'),
        confirmLabel: t('Buang dan buka'),
        danger: true
      })
      if (!ok) return
    }
    await attempt(() => workflows.open(id))
    router.go('workflow')
  }
</script>

<div class="flex h-full min-h-0 flex-col">
  <div class="relative min-h-0 flex-1">
    <div bind:this={scroller} onscroll={onScroll} class="h-full overflow-y-auto select-text">
      <div class={['mx-auto flex flex-col gap-5', compact ? 'px-4 py-4' : 'max-w-3xl px-6 py-8']}>
        {#if settings.current && !configured}
          <Alert tone="info" icon="bot" title={t('Asisten belum diatur')}>
            {t(
              'Pilih Claude (Claude Code), ChatGPT (Codex), atau 9router di Settings, bagian Asisten AI.'
            )}
            {#snippet action()}
              <Button
                size="sm"
                variant="primary"
                icon="settings"
                onclick={() => router.go('settings', 'ai')}
              >
                {t('Buka Settings')}
              </Button>
            {/snippet}
          </Alert>
        {/if}

        {#each ai.entries as entry (entry.id)}
          {#if entry.kind === 'user'}
            <div class="group/user flex max-w-[85%] flex-col items-end gap-1 self-end">
              {#if entry.images?.length}
                <div class="flex flex-wrap justify-end gap-1.5">
                  {#each entry.images as image, i (i)}
                    {@const url = imageUrl(image)}
                    <button
                      type="button"
                      class="overflow-hidden rounded-xl border border-border outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
                      aria-label={t('Perbesar gambar {n}', { n: i + 1 })}
                      onclick={() => (preview = url)}
                    >
                      <img
                        src={url}
                        alt={t('Lampiran {n}', { n: i + 1 })}
                        class={[
                          'object-cover',
                          compact ? 'max-h-32 max-w-48' : 'max-h-48 max-w-72'
                        ]}
                      />
                    </button>
                  {/each}
                </div>
              {/if}
              {#if entry.text}
                <div
                  class="rounded-2xl rounded-br-md bg-white/[0.07] px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap text-zinc-100"
                >
                  {#each splitMentions(entry.text, mentions.isKnown) as part, i (i)}{#if part.mention}<span
                        class="font-medium text-primary-300"
                      >
                        {part.text}
                      </span>{:else}{part.text}{/if}{/each}
                </div>
              {/if}
              <div
                class="-mb-4 flex h-6 items-center gap-0.5 text-[11px] text-zinc-500 opacity-0 transition-opacity group-hover/user:opacity-100 focus-within:opacity-100"
              >
                {#if entry.at}<span class="mr-1 tabular-nums">{timeLabel(entry.at)}</span>{/if}
                {#if entry.text}
                  {@render iconAction('copy', t('Salin pesan'), () =>
                    copyText(entry.text, t('Pesan disalin.'))
                  )}
                {/if}
                {#if !ai.busy && entry.msgIndex !== undefined}
                  {@render iconAction('pencil', t('Ubah pesan ini dan kirim ulang'), () =>
                    edit(entry)
                  )}
                {/if}
              </div>
            </div>
          {:else if entry.kind === 'assistant'}
            <div class="group flex flex-col gap-1.5">
              <div class="text-sm leading-relaxed"><AiText text={entry.text} /></div>
              {#each entry.documents ?? [] as document (document.id)}
                <div class="max-w-md"><AiDocumentCard {document} /></div>
              {/each}
              {#if entry.text.trim()}
                <div
                  class="flex h-6 items-center gap-1 text-[11px] text-zinc-500 tabular-nums opacity-70 transition-opacity group-hover:opacity-100"
                >
                  {@render iconAction('copy', t('Salin jawaban'), () => copyText(entry.text))}
                  <DropdownMenu
                    align="start"
                    items={[
                      { heading: t('Jadikan file untuk dibagikan') },
                      { label: 'PDF', icon: 'file', onselect: () => makeFile(entry.id, 'pdf') },
                      {
                        label: 'Markdown (.md)',
                        icon: 'code',
                        onselect: () => makeFile(entry.id, 'md')
                      }
                    ]}
                  >
                    {#snippet trigger(props)}
                      <button
                        {...props}
                        type="button"
                        title={t('Jadikan file (PDF/MD) lalu bagikan ke WhatsApp atau Telegram')}
                        aria-label={t('Jadikan file')}
                        class="flex h-6 items-center gap-1 rounded-md px-1.5 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                      >
                        <Icon name="file" size={12} />
                        <span>{t('Jadikan file')}</span>
                      </button>
                    {/snippet}
                  </DropdownMenu>
                  {#if entry.id === retryId}
                    {@render iconAction('refresh', t('Minta jawaban baru'), () => ai.retry())}
                  {/if}
                  {#if entry.meta}
                    {#if entry.meta.inputTokens || entry.meta.outputTokens}
                      <span title={t('Token masuk → keluar untuk jawaban ini')}>
                        {t('{input} → {output} token', {
                          input: formatTokens(entry.meta.inputTokens),
                          output: formatTokens(entry.meta.outputTokens)
                        })}
                      </span>
                      <span aria-hidden="true">·</span>
                    {/if}
                    {#if entry.meta.costUsd}
                      <span title={t('Perkiraan setara API')}>
                        ≈ {formatUsd(entry.meta.costUsd)}
                      </span>
                      <span aria-hidden="true">·</span>
                    {/if}
                    <span>
                      {t('{s} dtk', {
                        s: Math.max(0.1, entry.meta.seconds).toLocaleString(i18n.tag, {
                          maximumFractionDigits: 1
                        })
                      })}
                    </span>
                  {/if}
                </div>
              {/if}
            </div>
          {:else if entry.kind === 'error'}
            {#if entry.id === retryId}
              <Alert tone="danger" icon="alert">
                {entry.text}
                {#snippet action()}
                  <Button size="sm" variant="soft" icon="refresh" onclick={() => ai.retry()}>
                    {t('Coba lagi')}
                  </Button>
                {/snippet}
              </Alert>
            {:else}
              <Alert tone="danger" icon="alert">{entry.text}</Alert>
            {/if}
          {:else if entry.kind === 'notice'}
            <div class="-my-1 flex items-center gap-2 text-xs text-zinc-500">
              <span class="h-px flex-1 bg-border"></span>
              <Icon name="stop" size={10} class="fill-current" />
              {t(entry.text)}
              {#if entry.id === retryId}
                <button
                  type="button"
                  class="font-medium text-primary-400 hover:underline"
                  onclick={() => ai.retry()}
                >
                  {t('Ulangi')}
                </button>
              {/if}
              <span class="h-px flex-1 bg-border"></span>
            </div>
          {:else if entry.kind === 'plan'}
            {@const finished = entry.items.filter(
              (i) => i.status === 'done' || i.status === 'skipped'
            ).length}
            <div class="rounded-lg border border-border bg-white/[0.02] px-3 py-2.5">
              <div class="mb-1.5 flex items-center gap-2 text-xs font-medium text-zinc-300">
                <Icon name="listChecks" size={14} class="text-primary-400" />
                {t('Rencana kerja')}
                <span class="ml-auto tabular-nums text-zinc-500">
                  {finished}/{entry.items.length}
                </span>
              </div>
              <ol class="flex flex-col gap-1">
                {#each entry.items as item, i (i)}
                  <li class="flex items-start gap-2 text-[12.5px] leading-5">
                    <span class="flex h-5 w-4 shrink-0 items-center justify-center">
                      {#if item.status === 'done'}
                        <Icon name="check" size={13} class="text-emerald-400" />
                      {:else if item.status === 'in_progress'}
                        {#if ai.busy}<Spinner size={11} />{:else}<span
                            class="size-2 rounded-full bg-amber-400"
                          ></span>{/if}
                      {:else if item.status === 'skipped'}
                        <span class="h-px w-2.5 bg-zinc-500"></span>
                      {:else}
                        <span class="size-2 rounded-full border border-zinc-500"></span>
                      {/if}
                    </span>
                    <span
                      class={item.status === 'done' || item.status === 'skipped'
                        ? 'text-zinc-500 line-through decoration-zinc-600'
                        : item.status === 'in_progress'
                          ? 'text-zinc-100'
                          : 'text-zinc-400'}
                    >
                      {item.step}
                    </span>
                  </li>
                {/each}
              </ol>
            </div>
          {:else if entry.kind === 'tool'}
            {@const access = entry.status === 'done' ? runAccess(entry.runId) : []}
            {@const time = toolTime(entry)}
            <div class="-my-2 flex flex-col gap-2">
              <div class="flex min-w-0 items-center gap-2 text-xs text-zinc-400">
                <span class="flex size-4 shrink-0 items-center justify-center">
                  {#if entry.status === 'running'}
                    <Spinner size={12} />
                  {:else if entry.status === 'done'}
                    <span class="size-2 rounded-full bg-emerald-400"></span>
                  {:else if entry.status === 'denied'}
                    <span class="size-2 rounded-full bg-zinc-500"></span>
                  {:else}
                    <span class="size-2 rounded-full bg-amber-400"></span>
                  {/if}
                </span>
                <span class="min-w-0 truncate font-mono text-[11.5px]">{entry.summary}</span>
                {#if time.text}
                  <span class="shrink-0 text-zinc-500 tabular-nums">{time.text}</span>
                {/if}
                {#if entry.workflowId && entry.name === 'save_workflow' && entry.status === 'done'}
                  <button
                    type="button"
                    class="shrink-0 font-medium text-primary-400 hover:underline"
                    onclick={() => openWorkflow(entry.workflowId!)}
                  >
                    {t('Buka di canvas')}
                  </button>
                {/if}
                {#if entry.playbook && entry.name === 'save_playbook' && entry.status === 'done'}
                  <button
                    type="button"
                    class="shrink-0 font-medium text-primary-400 hover:underline"
                    onclick={() => openPlaybook(entry.playbook!)}
                  >
                    {t('Buka di Playbooks')}
                  </button>
                {/if}
                {#if entry.runId}
                  <button
                    type="button"
                    class="shrink-0 text-primary-400 hover:underline"
                    onclick={() => openRun(entry.runId!)}
                  >
                    {t('Lihat log')}
                  </button>
                {/if}
              </div>
              {#if time.long}
                <p class="pl-6 text-[11.5px] leading-relaxed text-zinc-500">
                  {t(
                    'Masih berjalan di server. Output baru muncul setelah perintah selesai. Perintah seperti certbot renew, apt upgrade, atau docker pull memang bisa lama.'
                  )}
                </p>
              {/if}
              {#if access.length}
                <div class="pl-6"><RunAccessCard {access} /></div>
              {/if}
              {#if entry.document}
                <div class="max-w-md pl-6"><AiDocumentCard document={entry.document} /></div>
              {/if}
            </div>
          {:else if entry.kind === 'approval'}
            {#if entry.state === 'pending'}
              <div
                class={[
                  'overflow-hidden rounded-xl border bg-card',
                  entry.reason ? 'border-amber-500/40' : 'border-primary-500/35'
                ]}
              >
                <div
                  class="flex flex-wrap items-center gap-2 px-3.5 pt-3 text-[13px] text-zinc-200"
                >
                  <Icon
                    name={entry.reason ? 'alert' : 'terminal'}
                    size={14}
                    class={entry.reason ? 'text-amber-400' : 'text-primary-400'}
                  />
                  <span class="font-medium">{entry.title}</span>
                  <b class="font-mono text-[12px] text-zinc-50">{entry.target}</b>
                  {#if entry.asRoot}<Badge tone="warning">root</Badge>{/if}
                </div>
                <pre
                  class="mx-3.5 mt-2.5 max-h-56 overflow-auto rounded-lg bg-white/[0.04] px-3 py-2 font-mono text-xs leading-relaxed text-zinc-100">{entry.command}</pre>
                {#if entry.reason}
                  <p class="mx-3.5 mt-2 text-xs text-amber-300">
                    {t('Perhatian: perintah ini {reason}.', { reason: entry.reason })}
                    {#if ai.mode === 'auto'}{t(
                        'Mode Otomatis tetap meminta izin untuk perintah berisiko.'
                      )}{/if}
                  </p>
                {/if}
                <div
                  class="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border px-3 py-2"
                >
                  <Button
                    size="sm"
                    variant={entry.reason ? 'danger' : 'primary'}
                    icon="check"
                    onclick={() => ai.answer(entry, true)}
                  >
                    {t('Izinkan')}
                  </Button>
                  {#if !entry.reason && ai.mode === 'manual'}
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="zap"
                      onclick={() => ai.answer(entry, true, true)}
                    >
                      {t('Izinkan & jangan tanya lagi')}
                    </Button>
                  {/if}
                  <Button
                    size="sm"
                    variant="ghost"
                    class="ml-auto"
                    onclick={() => ai.answer(entry, false)}
                  >
                    {t('Tolak')}
                  </Button>
                </div>
              </div>
            {:else}
              <details class="group -my-2 text-xs text-zinc-400">
                <summary
                  class="flex cursor-pointer list-none items-center gap-2 select-none [&::-webkit-details-marker]:hidden"
                >
                  <span class="flex size-4 shrink-0 items-center justify-center">
                    <Icon
                      name={entry.state === 'denied' ? 'x' : entry.auto ? 'zap' : 'check'}
                      size={12}
                      class={entry.state === 'denied'
                        ? 'text-zinc-500'
                        : entry.auto
                          ? 'text-amber-400'
                          : 'text-emerald-400'}
                    />
                  </span>
                  <span class="shrink-0">
                    {entry.state === 'denied'
                      ? t('Ditolak')
                      : entry.auto
                        ? t('Dijalankan otomatis')
                        : t('Diizinkan')}
                  </span>
                  <span class="min-w-0 truncate font-mono text-[11.5px] text-zinc-500">
                    {entry.command.split('\n')[0]} · {entry.target}
                  </span>
                  <Icon
                    name="chevronDown"
                    size={12}
                    class="shrink-0 text-zinc-600 transition-transform group-open:rotate-180"
                  />
                </summary>
                <pre
                  class="mt-2 ml-6 max-h-56 overflow-auto rounded-lg bg-white/[0.04] px-3 py-2 font-mono text-xs leading-relaxed text-zinc-300">{entry.command}</pre>
              </details>
            {/if}
          {/if}
        {:else}
          <div class={['flex flex-col items-center gap-4 text-center', compact ? 'py-8' : 'py-16']}>
            <div
              class="flex size-12 items-center justify-center rounded-xl bg-primary-500/15 text-primary-300"
            >
              <Icon name="bot" size={22} />
            </div>
            <div>
              <p class="text-base font-semibold text-zinc-100">{t('Ada yang bisa dibantu?')}</p>
              <p class="mt-1 text-[13px] text-zinc-500">
                {router.current === 'assistant'
                  ? t(
                      'Asisten bisa melihat server, log run, dan membuatkan workflow atau playbook.'
                    )
                  : t(
                      'Asisten melihat halaman {page} yang sedang Anda buka dan membahasnya lebih dulu.',
                      { page: t(pageLabel(router.current)) }
                    )}
                {ai.mode === 'manual'
                  ? t('Perintah ke server menunggu izin Anda.')
                  : t('Mode Otomatis: perintah aman langsung dijalankan.')}
              </p>
            </div>
            <div class="flex max-w-xl flex-wrap justify-center gap-2">
              {#each SUGGESTIONS as suggestion (suggestion)}
                <button
                  type="button"
                  class="rounded-full border border-border px-3 py-1.5 text-xs text-zinc-300 transition-colors hover:border-primary-500/40 hover:text-zinc-50 disabled:opacity-50"
                  disabled={!configured}
                  onclick={() => send(t(suggestion))}
                >
                  {t(suggestion)}
                </button>
              {/each}
            </div>
          </div>
        {/each}
        {#if thinking}
          <div class="-mt-1 flex items-center gap-2 text-xs text-zinc-500">
            <span class="flex size-4 items-center justify-center"><Spinner size={12} /></span>
            {preparing
              ? t('Menyiapkan langkah berikutnya…')
              : t('Berpikir…')}{#if elapsed >= 3}<span class="tabular-nums">
                {t('{s} dtk', { s: elapsed })}
              </span>{/if}
            {#if currentStep}<span class="min-w-0 truncate text-zinc-400">
                · {currentStep}
              </span>{/if}
            <span class="text-zinc-600">· {t('Esc untuk berhenti')}</span>
          </div>
        {/if}
      </div>
    </div>
    {#if !pinned && ai.entries.length}
      <button
        type="button"
        aria-label={t('Ke pesan terbaru')}
        class="absolute bottom-3 left-1/2 flex size-8 -translate-x-1/2 items-center justify-center rounded-full border border-border bg-card text-zinc-300 shadow-popover transition-colors hover:text-zinc-50"
        onclick={toBottom}
      >
        <Icon name="chevronDown" size={16} />
      </button>
    {/if}
  </div>

  <div class={[compact ? 'px-3 pt-1 pb-3' : 'px-6 pt-2 pb-4']}>
    <div
      role="group"
      aria-label={t('Tulis pesan')}
      class={[
        'relative mx-auto rounded-xl border bg-field shadow-sm transition-[border-color,box-shadow]',
        'focus-within:border-primary-500/60 focus-within:ring-[3px] focus-within:ring-ring',
        dragging ? 'border-primary-500/60' : 'border-input',
        !compact && 'max-w-3xl'
      ]}
      ondragover={onDragOver}
      ondragleave={(e) => {
        if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) dragging = false
      }}
      ondrop={onDrop}
    >
      {#if dragging}
        <div
          class="pointer-events-none absolute inset-1 z-10 flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary-500/60 bg-card/90 text-sm font-medium text-primary-300"
        >
          <Icon name="image" size={16} />
          {t('Lepas gambar di sini')}
        </div>
      {/if}
      {#if ai.attachments.length}
        <div class="flex flex-wrap gap-1.5 px-2 pt-2">
          {#each ai.attachments as image, i (i)}
            <div
              class="flex h-9 items-center gap-2 rounded-lg border border-border bg-white/[0.03] pr-1 pl-1"
            >
              <button
                type="button"
                class="block size-7 overflow-hidden rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
                aria-label={t('Lihat lampiran {n}', { n: i + 1 })}
                onclick={() => (preview = imageUrl(image))}
              >
                <img src={imageUrl(image)} alt="" class="size-full object-cover" />
              </button>
              <span class="flex flex-col leading-tight">
                <span class="text-xs text-zinc-200">{t('Gambar {n}', { n: i + 1 })}</span>
                <span class="text-[10.5px] text-zinc-500">{imageSize(image)}</span>
              </span>
              <button
                type="button"
                aria-label={t('Hapus lampiran {n}', { n: i + 1 })}
                class="flex size-6 items-center justify-center rounded-md text-zinc-500 hover:bg-white/[0.06] hover:text-red-400"
                onclick={() => ai.attachments.splice(i, 1)}
              >
                <Icon name="x" size={12} />
              </button>
            </div>
          {/each}
        </div>
      {/if}
      {#if mention}
        <AiMentionMenu
          items={mentionItems}
          active={mentionIndex}
          query={mention.query}
          onpick={pickMention}
          onhover={(i) => (mentionIndex = i)}
        />
      {/if}
      <div class="relative">
        {#if draftHasMention}
          <!-- Lapisan sorot rujukan "@": teks sama persis dengan textarea di atasnya. -->
          <div
            bind:this={mirror}
            aria-hidden="true"
            class="pointer-events-none absolute inset-0 overflow-hidden px-3.5 pt-3 pb-1 text-sm leading-relaxed break-words whitespace-pre-wrap text-zinc-100 [scrollbar-gutter:stable]"
          >
            {#each draftParts as part, i (i)}{#if part.mention}<span
                  class="rounded-[3px] bg-primary-500/20 text-primary-300"
                >
                  {part.text}
                </span>{:else}{part.text}{/if}{/each}&#8203;
          </div>
        {/if}
        <textarea
          aria-label={t('Pesan')}
          placeholder={configured
            ? compact
              ? t('Tanya apa saja… (@ sebut server)')
              : t(
                  'Contoh: nginx di @server tidak mau jalan, cek kenapa. Ketik @ untuk memilih server.'
                )
            : t('Atur asisten dulu di Settings')}
          rows="1"
          bind:this={textarea}
          bind:value={ai.draft}
          onkeydown={onKeydown}
          oninput={updateMention}
          onclick={updateMention}
          onkeyup={(e) => {
            if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) updateMention()
          }}
          onblur={() => (mention = null)}
          onscroll={syncMirror}
          onpaste={onPaste}
          disabled={!configured}
          class={[
            'relative block max-h-52 min-h-11 w-full resize-none bg-transparent px-3.5 pt-3 pb-1 text-sm leading-relaxed caret-zinc-100 outline-none [field-sizing:content] [scrollbar-gutter:stable] selection:bg-primary-500/30 placeholder:text-zinc-500 disabled:cursor-not-allowed',
            draftHasMention ? 'text-transparent' : 'text-zinc-100'
          ]}></textarea>
      </div>
      <div class="flex items-center gap-0.5 px-1.5 pb-1.5">
        <input
          bind:this={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          hidden
          onchange={(e) => {
            const input = e.currentTarget as HTMLInputElement
            void attach([...(input.files ?? [])])
            input.value = ''
          }}
        />
        <Tooltip content={t('Lampirkan gambar (bisa juga paste atau seret ke sini)')}>
          {#snippet trigger(props)}
            <button
              {...props}
              type="button"
              class="flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-50 disabled:opacity-50"
              aria-label={t('Lampirkan gambar')}
              disabled={!configured || ai.attachments.length >= MAX_ATTACHMENTS}
              onclick={() => fileInput?.click()}
            >
              <Icon name="plus" size={16} />
            </button>
          {/snippet}
        </Tooltip>
        <Tooltip content={t('Sebut server, group, domain, workflow, playbook, atau skill (@)')}>
          {#snippet trigger(props)}
            <button
              {...props}
              type="button"
              class="flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-50 disabled:opacity-50"
              aria-label={t('Sebut server')}
              disabled={!configured}
              onmousedown={(e) => e.preventDefault()}
              onclick={startMention}
            >
              <Icon name="at" size={15} />
            </button>
          {/snippet}
        </Tooltip>
        <AiModeMenu {compact} />
        <div class="min-w-0 flex-1"></div>
        <AiUsageMeter
          usage={ai.usage}
          answered={ai.entries.some((e) => e.kind === 'assistant')}
          {compact}
        />
        <AiModelMenu {compact} disabled={ai.busy} />
        {#if ai.busy}
          <Tooltip content={t('Hentikan')}>
            {#snippet trigger(props)}
              <button
                {...props}
                type="button"
                class="ml-1 flex size-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900 transition-colors hover:bg-zinc-300"
                aria-label={t('Hentikan')}
                onclick={() => ai.stop()}
              >
                <Icon name="stop" size={13} class="fill-current" />
              </button>
            {/snippet}
          </Tooltip>
        {:else}
          <button
            type="button"
            class="ml-1 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-500 text-on-primary transition-colors hover:bg-primary-600 disabled:bg-white/[0.08] disabled:text-zinc-500"
            aria-label={t('Kirim')}
            disabled={!canSend}
            onclick={() => send()}
          >
            <Icon name="arrowUp" size={16} strokeWidth={2.5} />
          </button>
        {/if}
      </div>
    </div>
    {#if !compact}
      <p class="mx-auto mt-1.5 max-w-3xl text-center text-[11px] text-zinc-500">
        {t(
          'Enter kirim · Shift+Enter baris baru · @ sebut server · ↑ panggil pesan terakhir · Esc berhenti · Paste atau seret screenshot ke kotak ini'
        )}
      </p>
    {/if}
  </div>
</div>

{#snippet iconAction(icon: 'copy' | 'pencil' | 'refresh', label: string, run: () => unknown)}
  <Tooltip content={label}>
    {#snippet trigger(props)}
      <button
        {...props}
        type="button"
        class="flex size-6 items-center justify-center rounded-md text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
        aria-label={label}
        onclick={() => void run()}
      >
        <Icon name={icon} size={12} />
      </button>
    {/snippet}
  </Tooltip>
{/snippet}

<svelte:window onkeydown={(e) => e.key === 'Escape' && preview && (preview = null)} />

{#if preview}
  <button
    type="button"
    aria-label={t('Tutup gambar')}
    class="fixed inset-0 z-[70] flex cursor-zoom-out items-center justify-center bg-black/80 px-6 pt-14 pb-6"
    onclick={() => (preview = null)}
  >
    <img
      src={preview}
      alt={t('Lampiran')}
      class="max-h-full max-w-full rounded-lg shadow-popover"
    />
    <span
      class="absolute top-12 right-4 flex h-8 items-center gap-1.5 rounded-md border border-white/20 bg-black/60 px-2.5 text-[13px] font-medium text-white"
    >
      <Icon name="x" size={14} />
      {t('Tutup')}
    </span>
  </button>
{/if}

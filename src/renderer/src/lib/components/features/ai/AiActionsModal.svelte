<script lang="ts">
  import type { AiActionRecord, AiToolStatus } from '@shared/types'
  import { tk } from '@shared/i18n'
  import { api } from '../../../api/client'
  import { t } from '../../../i18n/index.svelte'
  import { ai } from '../../../stores/ai.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { router } from '../../../stores/router.svelte'
  import { runs } from '../../../stores/runs.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { formatRelative } from '../../../utils/format'
  import {
    Badge,
    Button,
    EmptyState,
    Input,
    Modal,
    Select,
    Spinner,
    type BadgeTone
  } from '../../ui'

  /** `host`: buka langsung tersaring ke satu server. */
  let { open = $bindable(false), host = '' }: { open?: boolean; host?: string } = $props()

  const ALL = '__semua__'

  let filter = $state(ALL)
  let query = $state('')
  let items = $state<AiActionRecord[]>([])
  let loading = $state(false)

  const STATUS: Record<AiToolStatus, { label: string; tone: BadgeTone }> = {
    done: { label: tk('Berhasil'), tone: 'success' },
    error: { label: tk('Gagal'), tone: 'danger' },
    denied: { label: tk('Ditolak'), tone: 'warning' },
    running: { label: tk('Berjalan'), tone: 'info' }
  }

  const TOOL_LABEL: Record<string, string> = {
    run_command: tk('Perintah'),
    run_playbook: 'Playbook',
    run_workflow: 'Workflow',
    save_playbook: tk('Simpan playbook'),
    save_workflow: tk('Simpan workflow'),
    copy_files: tk('Salin file'),
    write_file: tk('Tulis file'),
    upload_local_file: tk('Unggah file'),
    sql_query: 'SQL'
  }

  $effect(() => {
    if (!open) return
    filter = host || ALL
    if (!inventory.hosts.length) void attempt(() => inventory.load())
  })

  $effect(() => {
    if (open) void load(filter)
  })

  async function load(target: string): Promise<void> {
    loading = true
    try {
      items = (await attempt(() => api.ai.actionsList(target === ALL ? undefined : target))) ?? []
    } finally {
      loading = false
    }
  }

  const hostOptions = $derived([
    { value: ALL, label: t('Semua server') },
    ...inventory.hosts.map((h) => ({ value: h.name, label: h.name, description: h.address }))
  ])

  const shown = $derived.by(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter((a) =>
      `${a.summary} ${a.targets.join(' ')} ${a.path ?? ''}`.toLowerCase().includes(q)
    )
  })

  const label = (tool: string): string =>
    TOOL_LABEL[tool] ? t(TOOL_LABEL[tool]) : tool.startsWith('cloudflare_') ? 'Cloudflare' : tool

  function openRun(runId: string): void {
    runs.selectedId = runId
    open = false
    router.go('runs')
  }

  async function openChat(chatId: string): Promise<void> {
    open = false
    router.go('assistant')
    await attempt(() => ai.open(chatId))
  }

  /** Perintah untuk mengembalikan file dari backup, siap ditempel di terminal server. */
  async function copyRestore(action: AiActionRecord): Promise<void> {
    if (!action.path || !action.backup) return
    const q = (v: string): string => `'${v.replace(/'/g, `'\\''`)}'`
    await navigator.clipboard.writeText(`sudo cp -a ${q(action.backup)} ${q(action.path)}`)
    toast.success(t('Perintah pemulihan disalin. Jalankan di terminal server tersebut.'))
  }

  async function clear(): Promise<void> {
    const ok = await confirmDialog.ask({
      title: t('Kosongkan riwayat?'),
      message: t('Riwayat aksi AI dihapus. Backup file di server tidak ikut terhapus.'),
      confirmLabel: t('Kosongkan'),
      danger: true
    })
    if (!ok) return
    await attempt(() => api.ai.actionsClear())
    await load(filter)
  }
</script>

<Modal
  bind:open
  title={t('Riwayat aksi AI')}
  description={t(
    'Semua yang diubah asisten: perintah, file yang ditulis atau disalin, playbook, workflow, dan Cloudflare. File yang ditimpa punya backup yang bisa dipulihkan.'
  )}
  size="xl"
>
  <div class="flex h-[min(64vh,640px)] min-h-0 flex-col gap-3">
    <div class="flex gap-2">
      <Select bind:value={filter} options={hostOptions} triggerClass="w-52" aria-label="Server" />
      <Input bind:value={query} icon="search" placeholder={t('Cari aksi, file…')} class="flex-1" />
      <Button variant="ghost" icon="trash" disabled={!items.length} onclick={clear}>
        {t('Kosongkan')}
      </Button>
    </div>

    <div class="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
      {#if loading && !items.length}
        <div class="flex justify-center py-6"><Spinner /></div>
      {:else if !shown.length}
        <div class="py-10">
          <EmptyState
            icon="clock"
            title={items.length ? t('Tidak ada yang cocok') : t('Belum ada aksi')}
            description={t(
              'Aksi yang mengubah server, playbook, workflow, atau Cloudflare akan tercatat di sini. Perintah yang hanya membaca tidak dicatat.'
            )}
          />
        </div>
      {:else}
        <ul class="divide-y divide-border">
          {#each shown as a (a.id)}
            {@const st = STATUS[a.status]}
            <li class="flex items-start gap-3 py-2">
              <div class="w-20 shrink-0 pt-0.5 text-[11.5px] text-zinc-500" title={a.at}>
                {formatRelative(a.at)}
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[11px] font-medium tracking-wide text-zinc-400 uppercase">
                    {label(a.tool)}
                  </span>
                  <Badge tone={st.tone}>{t(st.label)}</Badge>
                  {#each a.targets as target (target)}
                    <span
                      class="rounded bg-white/[0.05] px-1.5 py-px font-mono text-[10.5px] text-zinc-300"
                    >
                      {target}
                    </span>
                  {/each}
                </div>
                <p class="mt-0.5 font-mono text-[12.5px] break-all text-zinc-200">{a.summary}</p>
                {#if a.backup}
                  <p class="mt-0.5 text-[11.5px] text-zinc-500">
                    Backup: <span class="font-mono break-all">{a.backup}</span>
                  </p>
                {/if}
              </div>
              <div class="flex shrink-0 gap-1">
                {#if a.backup && a.path}
                  <Button size="sm" variant="ghost" icon="undo" onclick={() => copyRestore(a)}>
                    {t('Pulihkan')}
                  </Button>
                {/if}
                {#if a.runId}
                  <Button size="sm" variant="ghost" icon="play" onclick={() => openRun(a.runId!)}>
                    Run
                  </Button>
                {/if}
                <Button size="sm" variant="ghost" icon="bot" onclick={() => openChat(a.chatId)}>
                  Chat
                </Button>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>
</Modal>

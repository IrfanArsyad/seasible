<script lang="ts">
  import type { RunSummary } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { ai } from '../../../stores/ai.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { settings } from '../../../stores/settings.svelte'
  import { playbooks } from '../../../stores/playbooks.svelte'
  import { router, type PageId } from '../../../stores/router.svelte'
  import { runs } from '../../../stores/runs.svelte'
  import { attempt } from '../../../utils/action'
  import { runFix } from '../../../utils/fixes'
  import type { LogBuffer } from '../../../utils/log-buffer.svelte'
  import { Alert, Button, EmptyState, LogViewer } from '../../ui'
  import { aiConfigured } from '../../../utils/ai-providers'
  import RunAccessCard from './RunAccessCard.svelte'
  import RunHostSummary from './RunHostSummary.svelte'
  import RunStatusBadge from './RunStatusBadge.svelte'

  let { run }: { run: RunSummary | null } = $props()

  let buffer = $state<LogBuffer | null>(null)
  let cancelling = $state(false)
  let rerunning = $state(false)

  const fix = $derived(runFix(run?.error))
  /** Run lama (sebelum ada salinan playbook) hanya bisa diulang bila playbook-nya masih di workspace. */
  const canRerun = $derived(
    run !== null && (run.rerunnable ?? playbooks.items.some((p) => p.name === run.playbook))
  )
  /** Run yang tidak bisa diulang dari sini: halaman asal yang bisa menjalankannya lagi. */
  const origin = $derived.by((): { page: PageId; label: string } | null => {
    const name = run?.playbook ?? ''
    if (name.startsWith('provision-'))
      return { page: 'provisioning', label: t('Ulangi di Paket & Firewall') }
    if (name.startsWith('workflow-')) return { page: 'workflow', label: t('Ulangi di Workflow') }
    if (name.startsWith('database-')) return { page: 'database', label: t('Ulangi di Database') }
    return null
  })

  $effect(() => {
    const id = run?.id
    buffer = null
    if (!id) return
    void runs.openLog(id).then((b) => {
      if (run?.id === id) buffer = b
    })
  })

  async function cancel(): Promise<void> {
    if (!run) return
    cancelling = true
    await attempt(() => runs.cancel(run.id), t('Permintaan batal dikirim.'))
    cancelling = false
  }

  async function rerun(): Promise<void> {
    if (!run) return
    rerunning = true
    await attempt(() => runs.rerun(run.id), t('Run dijalankan ulang.'))
    rerunning = false
  }

  async function remove(): Promise<void> {
    if (!run) return
    const target = run
    const ok = await confirmDialog.ask({
      title: t('Hapus run {name}?', { name: target.playbook }),
      message: t('Run ini beserta log-nya dihapus dari riwayat. Server tidak diubah.'),
      confirmLabel: t('Hapus run'),
      danger: true
    })
    if (ok) await attempt(() => runs.remove(target.id), t('Run dihapus dari riwayat.'))
  }

  /** Buka Asisten AI dan minta diagnosa run yang gagal ini. */
  function askAi(): void {
    if (!run) return
    const name = run.label ?? run.playbook
    router.go('assistant')
    void ai.send(
      t(
        'Run "{name}" (id {id}, target {target}) gagal. Baca log-nya, cari penyebabnya, lalu bantu perbaiki.',
        { name, id: run.id, target: run.limit || t('semua server') }
      )
    )
  }
</script>

{#snippet fixButton()}
  {#if fix}
    <Button size="sm" variant="soft" icon={fix.icon} onclick={fix.run}>{fix.label}</Button>
  {/if}
{/snippet}

{#if !run}
  <EmptyState
    icon="terminal"
    title={t('Pilih run')}
    description={t('Pilih run di sebelah kiri untuk melihat output-nya.')}
  />
{:else}
  <div class="flex h-full min-h-0 flex-col">
    <div class="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
      <div class="flex min-w-0 items-center gap-3">
        <span class="truncate font-mono text-xs text-zinc-200" title={run.label ?? run.playbook}>
          {run.label ?? run.playbook}
        </span>
        <RunStatusBadge status={run.status} />
        {#if run.exitCode !== null}
          <span class="text-[11px] text-zinc-500">{t('exit {code}', { code: run.exitCode })}</span>
        {/if}
      </div>
      <div class="flex shrink-0 items-center gap-1.5">
        {#if run.status === 'running'}
          <Button size="sm" variant="danger" icon="stop" loading={cancelling} onclick={cancel}>
            {t('Batalkan')}
          </Button>
        {:else}
          {#if canRerun}
            <Button size="sm" icon="refresh" loading={rerunning} onclick={rerun}>
              {t('Jalankan ulang')}
            </Button>
          {:else if origin}
            <Button size="sm" icon="arrowRight" onclick={() => origin && router.go(origin.page)}>
              {origin.label}
            </Button>
          {/if}
          {#if run.status === 'failed' && aiConfigured(settings.current?.ai)}
            <Button size="sm" icon="bot" onclick={askAi}>{t('Tanya AI')}</Button>
          {/if}
          <Button
            size="icon-sm"
            variant="ghost"
            icon="trash"
            tooltip={t('Hapus run')}
            onclick={remove}
          />
        {/if}
      </div>
    </div>
    {#if run.error}
      <Alert tone="danger" variant="banner" action={fix ? fixButton : undefined}>
        {run.error}
      </Alert>
    {/if}
    {#if run.access?.length}
      <div class="max-h-80 overflow-y-auto border-b border-border p-3">
        <RunAccessCard access={run.access} />
      </div>
    {/if}
    {#if run.hosts?.length}
      <RunHostSummary {run} />
    {/if}
    <div class="min-h-0 flex-1">
      <LogViewer
        chunks={buffer?.chunks ?? []}
        placeholder={run.status === 'running' ? t('Menunggu output...') : t('Log tidak tersedia.')}
      />
    </div>
  </div>
{/if}

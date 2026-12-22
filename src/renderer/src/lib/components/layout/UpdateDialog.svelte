<script lang="ts">
  import { i18n, t } from '../../i18n/index.svelte'
  import { updates } from '../../stores/update.svelte'
  import { attempt } from '../../utils/action'
  import { Button, Icon, Modal } from '../ui'

  /** Konfirmasi update: tawarkan versi baru, unduh setelah disetujui, lalu restart untuk memasang. */
  const status = $derived(updates.status)
  const phase = $derived(status?.state)
  const date = $derived(
    status?.date
      ? new Date(status.date).toLocaleDateString(i18n.tag, {
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        })
      : ''
  )
  let installing = $state(false)

  async function install(): Promise<void> {
    installing = true
    await attempt(() => updates.install())
    installing = false
  }
</script>

<Modal
  bind:open={updates.dialogOpen}
  size="sm"
  title={phase === 'ready'
    ? t('Seasible {version} siap dipasang', { version: status?.version ?? '' })
    : t('Seasible {version} tersedia', { version: status?.version ?? '' })}
  description={phase === 'ready'
    ? t('Aplikasi akan ditutup sebentar, dipasang, lalu dibuka lagi.')
    : date
      ? t('Anda memakai versi {current}. Dirilis {date}.', { current: status?.current ?? '', date })
      : t('Anda memakai versi {current}.', { current: status?.current ?? '' })}
  onclose={() => updates.postpone()}
>
  <div class="flex flex-col gap-3 text-[13px]">
    {#if status?.notes && phase !== 'ready'}
      <div
        class="max-h-48 overflow-y-auto rounded-lg border border-border bg-white/[0.02] px-3 py-2 text-[12.5px] leading-relaxed whitespace-pre-line text-zinc-300"
      >
        {status.notes}
      </div>
    {/if}

    {#if phase === 'downloading'}
      <div class="flex flex-col gap-1.5">
        <span class="flex items-center justify-between text-xs text-zinc-400">
          <span>{t('Mengunduh update…')}</span>
          <span class="tabular-nums">{status?.percent ?? 0}%</span>
        </span>
        <span class="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
          <span
            class="block h-full rounded-full bg-sky-500 transition-[width]"
            style:width="{status?.percent ?? 0}%"
          ></span>
        </span>
        <span class="text-[11.5px] text-zinc-500">
          {t('Aplikasi tetap bisa dipakai selama mengunduh. Dialog ini boleh ditutup.')}
        </span>
      </div>
    {/if}

    <div class="flex gap-2.5 rounded-lg bg-emerald-500/[0.07] px-3 py-2.5 text-xs text-zinc-300">
      <Icon name="shieldCheck" size={15} class="mt-px shrink-0 text-emerald-400" />
      <span>
        {t(
          'Pengaturan tetap aman: server, password dan key, token Cloudflare, workflow, playbook, environment, dan riwayat chat disimpan terpisah dari aplikasi, jadi tidak ikut terhapus. Sebelum memasang, semuanya juga dicadangkan otomatis ke folder backups di data aplikasi.'
        )}
      </span>
    </div>
  </div>

  {#snippet footer()}
    {#if phase === 'ready'}
      <Button variant="ghost" onclick={() => updates.postpone()}>
        {t('Nanti, pasang saat aplikasi ditutup')}
      </Button>
      <Button variant="primary" icon="refresh" loading={installing} onclick={install}>
        {t('Restart & pasang')}
      </Button>
    {:else if phase === 'downloading'}
      <Button variant="ghost" onclick={() => (updates.dialogOpen = false)}>{t('Tutup')}</Button>
    {:else if status?.manual}
      <Button variant="ghost" onclick={() => updates.postpone()}>{t('Nanti')}</Button>
      <Button
        variant="primary"
        icon="external"
        onclick={() => {
          window.open(status.releaseUrl, '_blank')
          updates.postpone()
        }}
      >
        {t('Buka halaman unduhan')}
      </Button>
    {:else}
      <Button variant="ghost" onclick={() => updates.postpone()}>{t('Nanti')}</Button>
      <Button variant="primary" icon="download" onclick={() => attempt(() => updates.download())}>
        {t('Update sekarang')}
      </Button>
    {/if}
  {/snippet}
</Modal>

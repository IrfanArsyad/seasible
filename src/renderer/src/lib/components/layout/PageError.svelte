<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import { toMessage } from '@shared/errors'
  import { pageLabel } from '../../stores/page-context.svelte'
  import { router } from '../../stores/router.svelte'
  import { toast } from '../../stores/toast.svelte'
  import { Button, Icon } from '../ui'

  /** Pengganti halaman yang error: aplikasi tetap bisa dipakai, halaman bisa dimuat ulang. */
  let { error, reset }: { error: unknown; reset: () => void } = $props()

  const message = $derived(toMessage(error))
  const detail = $derived(error instanceof Error ? (error.stack ?? message) : message)

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(`Halaman ${router.current}\n${detail}`)
    toast.success(t('Detail error disalin'))
  }
</script>

<div class="flex h-full items-center justify-center p-6">
  <div
    class="flex w-full max-w-lg flex-col gap-4 rounded-xl border border-red-500/30 bg-red-500/[0.05] p-5"
  >
    <div class="flex items-start gap-3">
      <span class="grid size-9 shrink-0 place-items-center rounded-lg bg-red-500/15 text-red-400">
        <Icon name="alert" size={17} />
      </span>
      <div class="min-w-0">
        <p class="text-sm font-semibold text-zinc-50">
          {t('Halaman {page} mengalami error', { page: t(pageLabel(router.current)) })}
        </p>
        <p class="mt-1 text-[13px] break-words text-zinc-400">{message}</p>
        <p class="mt-2 text-xs text-zinc-500">
          {t('Halaman lain tetap bisa dipakai. Detailnya tersimpan di logs/main.log.')}
        </p>
      </div>
    </div>
    <div class="flex flex-wrap gap-2">
      <Button variant="primary" icon="refresh" onclick={reset}>{t('Muat ulang halaman')}</Button>
      <Button icon="copy" onclick={copy}>{t('Salin detail')}</Button>
      <Button variant="ghost" icon="dashboard" onclick={() => router.go('dashboard')}>
        {t('Ke Dashboard')}
      </Button>
    </div>
  </div>
</div>

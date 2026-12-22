<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import { alerts } from '../../stores/alerts.svelte'
  import { router } from '../../stores/router.svelte'
  import { runs } from '../../stores/runs.svelte'
  import { settings } from '../../stores/settings.svelte'
  import { updates } from '../../stores/update.svelte'
  import Icon from '../ui/Icon.svelte'
  import Tooltip from '../ui/Tooltip.svelte'

  /** Bilah status bawah: executor, masalah server, run aktif, update, dan versi. */
  const executor = $derived.by(() => {
    const s = settings.current
    if (!s) return { label: t('Memuat…'), ready: false }
    if (s.executor === 'direct') return { label: t('Langsung ke server'), ready: true }
    if (s.executor === 'wsl') return { label: `WSL ${s.wsl.distro || 'default'}`, ready: true }
    return s.ssh.host
      ? { label: `${s.ssh.username}@${s.ssh.host}`, ready: true }
      : { label: t('Control node belum diatur'), ready: false }
  })

  const status = $derived(updates.status)
  const item =
    'flex h-full items-center gap-1.5 px-1.5 outline-none hover:bg-white/[0.05] hover:text-zinc-200 focus-visible:ring-[3px] focus-visible:ring-ring'
</script>

<footer
  class="flex h-7 shrink-0 items-center gap-1 border-t border-border bg-background px-1.5 text-[11px] text-zinc-500 tabular-nums"
>
  <Tooltip content={t('Executor: tempat Ansible dijalankan. Klik untuk mengatur.')} side="top">
    {#snippet trigger(props)}
      <button
        {...props}
        type="button"
        class={item}
        onclick={() => router.go('settings', 'executor')}
      >
        <span class={['size-1.5 rounded-full', executor.ready ? 'bg-emerald-400' : 'bg-amber-400']}
        ></span>
        {executor.label}
      </button>
    {/snippet}
  </Tooltip>

  {#if alerts.active.length}
    <button type="button" class={[item, 'text-amber-400']} onclick={() => alerts.show()}>
      <Icon name="alert" size={12} />
      {t('{n} masalah server', { n: alerts.active.length })}
    </button>
  {/if}

  {#if runs.activeCount > 0}
    <button type="button" class={[item, 'text-zinc-300']} onclick={() => router.go('runs')}>
      <Icon name="refresh" size={12} class="animate-spin" />
      {t('{n} run berjalan', { n: runs.activeCount })}
    </button>
  {/if}

  <div class="ml-auto flex h-full items-center gap-1">
    {#if status?.state === 'ready'}
      <button
        type="button"
        onclick={() => updates.open()}
        class="flex h-5 items-center gap-1 rounded bg-primary-500 px-2 font-semibold text-on-primary outline-none hover:bg-primary-600 focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <Icon name="download" size={12} />
        {t('Restart & update ke {version}', { version: status.version })}
      </button>
    {:else if status?.state === 'downloading'}
      <button type="button" class={item} onclick={() => updates.open()}>
        <Icon name="download" size={12} />
        {t('Mengunduh {version}', { version: status.version })}
        <span class="h-1 w-16 overflow-hidden rounded-full bg-white/[0.08]">
          <span
            class="block h-full rounded-full bg-sky-500 transition-[width]"
            style:width="{status.percent ?? 0}%"
          ></span>
        </span>
        {status.percent ?? 0}%
      </button>
    {:else if status?.state === 'available'}
      <button
        type="button"
        class={[item, 'font-medium text-zinc-100']}
        onclick={() => updates.open()}
      >
        <Icon name="download" size={12} class="text-emerald-400" />
        {t('Versi {version} tersedia', { version: status.version })}
      </button>
    {/if}

    <Tooltip
      content={status?.state === 'error'
        ? t('Gagal cek update: {error} Klik untuk coba lagi.', { error: status.error ?? '' })
        : t('Cek update')}
      side="top"
    >
      {#snippet trigger(props)}
        <button
          {...props}
          type="button"
          class={item}
          disabled={updates.checking}
          onclick={() => updates.check()}
        >
          {#if updates.checking || status?.state === 'checking'}
            <Icon name="refresh" size={11} class="animate-spin" />
          {:else if status?.state === 'error'}
            <Icon name="alert" size={11} class="text-amber-400" />
          {/if}
          v{status?.current ?? ''}
        </button>
      {/snippet}
    </Tooltip>
    <a
      href="https://studiolab.id"
      target="_blank"
      rel="noreferrer"
      class="flex h-full items-center px-1.5 hover:text-zinc-200"
    >
      Powered by <span class="ml-1 font-medium text-zinc-400">studiolab.id</span>
    </a>
  </div>
</footer>

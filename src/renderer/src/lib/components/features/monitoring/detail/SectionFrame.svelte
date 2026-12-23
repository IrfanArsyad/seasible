<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HostInspect, InspectSection } from '@shared/types'
  import { i18n, t } from '../../../../i18n/index.svelte'
  import { Alert, Button, Icon, Skeleton, Tooltip } from '../../../ui'
  import type { HostInspector } from './inspect.svelte'

  /**
   * Kerangka satu tab detail server: baris alat (filter di kiri, waktu dan refresh di kanan),
   * lalu isi. Mengurus muat pertama, skeleton, dan pesan gagal supaya semua tab seragam.
   */
  interface Props {
    inspector: HostInspector
    section: InspectSection
    toolbar?: Snippet<[data: HostInspect]>
    children: Snippet<[data: HostInspect]>
  }

  let { inspector, section, toolbar, children }: Props = $props()

  const state = $derived(inspector.get(section))

  $effect(() => {
    inspector.ensure(section)
  })

  const time = (iso: string): string =>
    new Date(iso).toLocaleTimeString(i18n.tag, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
</script>

<div class="flex flex-col gap-3">
  <div class="flex min-h-8 flex-wrap items-center gap-2">
    <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      {#if state.data && toolbar}{@render toolbar(state.data)}{/if}
    </div>
    {#if state.data}
      {#if !state.data.root}
        <Tooltip
          content={t(
            'Diambil tanpa root. Beberapa data (proses milik user lain, log, firewall) bisa tidak lengkap. Simpan password sudo di Inventory untuk data lengkap.'
          )}
        >
          {#snippet trigger(props)}
            <span {...props} class="flex items-center gap-1 text-[11px] text-amber-400">
              <Icon name="lock" size={11} />
              {t('Tanpa root')}
            </span>
          {/snippet}
        </Tooltip>
      {/if}
      <span class="text-[11px] text-zinc-500 tabular-nums">{time(state.data.collectedAt)}</span>
    {/if}
    <Button
      size="icon-sm"
      variant="ghost"
      icon="refresh"
      tooltip={t('Muat ulang')}
      loading={state.loading}
      onclick={() => inspector.load(section)}
    />
  </div>

  {#if state.error && !state.data}
    <Alert tone="danger" title={t('Gagal mengambil data')}>
      <p class="break-words">{state.error}</p>
      <Button
        size="sm"
        variant="secondary"
        class="mt-3"
        icon="refresh"
        onclick={() => inspector.load(section)}
      >
        {t('Coba lagi')}
      </Button>
    </Alert>
  {:else if !state.data}
    <div class="flex flex-col gap-2">
      {#each [0, 1, 2, 3, 4, 5] as i (i)}
        <Skeleton class="h-8 w-full" />
      {/each}
    </div>
  {:else}
    {#if state.error}
      <p class="text-xs text-red-400">{t('Gagal memperbarui: {error}', { error: state.error })}</p>
    {/if}
    {@render children(state.data)}
  {/if}
</div>

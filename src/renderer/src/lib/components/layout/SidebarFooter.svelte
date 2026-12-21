<script lang="ts">
  import { updates } from '../../stores/update.svelte'
  import Icon from '../ui/Icon.svelte'
  import Tooltip from '../ui/Tooltip.svelte'

  /** Kaki sidebar: status update, versi, dan kredit pembuat. */
  let { collapsed = false }: { collapsed?: boolean } = $props()

  const status = $derived(updates.status)
  const version = $derived(status?.current ?? '')
</script>

<div class="flex shrink-0 flex-col gap-2 border-t border-border px-3 py-2.5">
  {#if status?.state === 'ready'}
    <Tooltip
      content={`Restart & pasang versi ${status.version}`}
      side="right"
      disabled={!collapsed}
    >
      {#snippet trigger(props)}
        <button
          {...props}
          type="button"
          onclick={() => updates.open()}
          class={[
            'flex h-8 items-center gap-2 rounded-md bg-primary-500 text-[12px] font-semibold text-on-primary transition-colors outline-none hover:bg-primary-400 focus-visible:ring-[3px] focus-visible:ring-ring',
            collapsed ? 'justify-center px-0' : 'px-2.5'
          ]}
        >
          <Icon name="download" size={14} />
          {#if !collapsed}<span class="truncate">Restart & update ke {status.version}</span>{/if}
        </button>
      {/snippet}
    </Tooltip>
  {:else if status?.state === 'downloading' && !collapsed}
    <button
      type="button"
      onclick={() => updates.open()}
      class="flex flex-col gap-1 rounded text-left text-[11px] text-zinc-400 outline-none hover:text-zinc-200 focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      <span class="flex items-center justify-between">
        <span>Mengunduh update {status.version}</span>
        <span class="tabular-nums">{status.percent ?? 0}%</span>
      </span>
      <span class="h-1 overflow-hidden rounded-full bg-white/[0.06]">
        <span
          class="block h-full rounded-full bg-primary-500 transition-[width]"
          style:width="{status.percent ?? 0}%"
        ></span>
      </span>
    </button>
  {:else if status?.state === 'available' && !collapsed}
    <button
      type="button"
      onclick={() => updates.open()}
      class="flex h-8 items-center gap-2 rounded-md border border-primary-500/40 bg-primary-500/10 px-2.5 text-[12px] font-medium text-primary-300 outline-none hover:bg-primary-500/15 focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      <Icon name="download" size={14} />
      <span class="truncate">Versi {status.version} tersedia, update</span>
    </button>
  {/if}

  {#if !collapsed}
    <div class="flex items-center gap-1.5 text-[11px] text-zinc-500">
      <Tooltip
        content={status?.state === 'error'
          ? `Gagal cek update: ${status.error ?? ''} Klik untuk coba lagi.`
          : 'Cek update'}
      >
        {#snippet trigger(props)}
          <button
            {...props}
            type="button"
            disabled={updates.checking}
            onclick={() => updates.check()}
            class="flex items-center gap-1 rounded tabular-nums outline-none hover:text-zinc-200 focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            {#if updates.checking || status?.state === 'checking'}
              <Icon name="refresh" size={11} class="animate-spin" />
            {:else if status?.state === 'error'}
              <Icon name="alert" size={11} class="text-amber-400" />
            {/if}
            v{version}
          </button>
        {/snippet}
      </Tooltip>
      <span aria-hidden="true">·</span>
      <span class="truncate">
        Powered by
        <a
          href="https://studiolab.id"
          target="_blank"
          rel="noreferrer"
          class="font-medium text-zinc-400 hover:text-primary-300"
        >
          studiolab.id
        </a>
      </span>
    </div>
  {/if}
</div>

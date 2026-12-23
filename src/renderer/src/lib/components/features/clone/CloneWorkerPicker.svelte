<script lang="ts">
  import { tk } from '@shared/i18n'
  import { t } from '../../../i18n/index.svelte'
  import type { IconName } from '../../ui/Icon.svelte'
  import Alert from '../../ui/Alert.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { clone, type CloneWorker } from '../../../stores/clone.svelte'

  let { disabled = false }: { disabled?: boolean } = $props()

  const OPTIONS: { id: CloneWorker; label: string; icon: IconName; color: string; hint: string }[] =
    [
      {
        id: 'claude',
        label: 'Claude Code',
        icon: 'sparkle',
        color: 'text-orange-400',
        hint: tk('AI menyusun rencana, mencegah duplikat dan bentrok, lalu mengawasi.')
      },
      {
        id: 'codex',
        label: 'Codex',
        icon: 'code',
        color: 'text-sky-400',
        hint: tk('AI menyusun rencana, mencegah duplikat dan bentrok, lalu mengawasi.')
      },
      {
        id: 'manual',
        label: 'Manual',
        icon: 'hand',
        color: 'text-zinc-400',
        hint: tk('Anda sendiri yang memilih isi yang disalin.')
      }
    ]

  function statusOf(id: CloneWorker): 'ok' | 'off' | 'loading' | null {
    if (id === 'manual') return null
    if (!clone.agentsLoaded) return 'loading'
    return clone.agents.find((a) => a.agent === id)?.ok ? 'ok' : 'off'
  }

  const active = $derived(OPTIONS.find((o) => o.id === clone.worker) ?? OPTIONS[0])
</script>

<div class="flex flex-col gap-2">
  <div class="flex flex-wrap items-center gap-3">
    <span class="text-xs font-medium text-zinc-400">{t('Dikerjakan oleh')}</span>
    <div
      role="radiogroup"
      aria-label={t('Dikerjakan oleh')}
      class="inline-flex rounded-lg border border-border bg-white/[0.02] p-0.5"
    >
      {#each OPTIONS as option (option.id)}
        {@const status = statusOf(option.id)}
        {@const on = clone.worker === option.id}
        <button
          type="button"
          role="radio"
          aria-checked={on}
          {disabled}
          class={[
            'flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
            on
              ? 'bg-white/[0.08] text-zinc-50 shadow-sm'
              : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
          ]}
          onclick={() => clone.setWorker(option.id)}
        >
          <Icon name={option.icon} size={13} class={option.color} />
          {option.label}
          {#if status}
            <span
              class={[
                'size-1.5 rounded-full',
                status === 'ok'
                  ? 'bg-emerald-400'
                  : status === 'off'
                    ? 'bg-red-400'
                    : 'animate-pulse bg-zinc-500'
              ]}
              title={status === 'ok'
                ? t('Siap')
                : status === 'off'
                  ? t('Belum siap')
                  : t('Memeriksa')}
            ></span>
          {/if}
        </button>
      {/each}
    </div>
    <span class="text-xs text-zinc-500">{t(active.hint)}</span>
  </div>
  {#if clone.useAi && clone.agentStatus && !clone.agentStatus.ok}
    <Alert tone="warning" title={t('{agent} belum siap', { agent: clone.agentStatus.label })}>
      {clone.agentStatus.message}
      {#if clone.agentStatus.fix}
        <code
          class="mt-1.5 block rounded bg-black/30 px-2 py-1 font-mono text-[11px] text-zinc-200 select-all"
        >
          {clone.agentStatus.fix}
        </code>
      {/if}
      <button
        type="button"
        class="mt-1.5 text-xs text-primary-400 hover:underline"
        onclick={() => clone.loadAgents()}
      >
        {t('Periksa lagi')}
      </button>
    </Alert>
  {/if}
</div>

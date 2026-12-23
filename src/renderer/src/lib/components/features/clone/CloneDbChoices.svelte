<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { DB_ENGINE_LABEL, nativeDb } from '@shared/clone-db'
  import type { CloneDbContainer, CloneDbMode, CloneTarget } from '@shared/types'
  import type { CloneDbRow } from '../../../stores/clone.svelte'
  import Icon from '../../ui/Icon.svelte'

  interface Props {
    containers: CloneDbContainer[]
    rows: CloneDbRow[]
    target: CloneTarget | null
    /** Nama AI pemberi saran, untuk label. */
    agent: string
    onchange: (container: string, mode: CloneDbMode) => void
  }

  let { containers, rows, target, agent, onchange }: Props = $props()

  const rowOf = (name: string): CloneDbRow | undefined => rows.find((r) => r.container === name)
</script>

<!-- Database di container: tetap di Docker (default, seperti server lama) atau pakai database server. -->
<ul class="flex flex-col gap-2">
  {#each containers as c (c.name)}
    {@const row = rowOf(c.name)}
    {@const native = nativeDb(target, c.engine)}
    {@const label = DB_ENGINE_LABEL[c.engine]}
    {@const options = [
      { mode: 'docker' as const, text: t('Tetap Docker') },
      {
        mode: 'native' as const,
        text: native
          ? t('Pakai {engine} server', { engine: label })
          : t('Pasang {engine} server', { engine: label })
      }
    ]}
    <li class="rounded-lg border border-border bg-white/[0.02] px-3 py-2.5">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Icon name="database" size={15} class="shrink-0 text-emerald-400" />
        <div class="min-w-0 flex-1">
          <p class="truncate text-[13px] text-zinc-100">
            {c.name}
            <span class="text-zinc-500">· {t('{engine} di Docker', { engine: label })}</span>
          </p>
          <p class="truncate font-mono text-[11px] text-zinc-500">
            {c.image}{c.ports.length ? ` · port ${c.ports.join(', ')}` : ''}{c.running
              ? ''
              : ` · ${t('tidak berjalan')}`}
          </p>
        </div>
        <div
          class="inline-flex shrink-0 gap-0.5 rounded-md bg-white/[0.04] p-0.5 text-xs font-medium"
          role="radiogroup"
          aria-label={t('Tempat database {name}', { name: c.name })}
        >
          {#each options as option (option.mode)}
            {@const on = row?.mode === option.mode}
            <button
              type="button"
              role="radio"
              aria-checked={on}
              disabled={option.mode === 'native' && !c.running}
              class={[
                'h-6 cursor-pointer rounded-[5px] px-2 transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                on
                  ? 'bg-primary-500/15 text-primary-300 shadow-sm ring-1 ring-primary-500/30'
                  : 'text-zinc-400 hover:text-zinc-200'
              ]}
              onclick={() => onchange(c.name, option.mode)}
            >
              {option.text}
            </button>
          {/each}
        </div>
      </div>
      {#if native && c.running}
        <p class="mt-1.5 text-xs text-zinc-300">
          {t(
            'Server baru sudah punya {engine} {version}. Tetap pakai Docker seperti server lama, atau pakai {engine} server?',
            { engine: label, version: native.version }
          )}
        </p>
      {/if}
      {#if row?.note}
        <p class="mt-1 text-xs text-zinc-500">{row.note}</p>
      {/if}
      {#if row?.advice}
        {@const advice = row.advice}
        <p class="mt-1 flex flex-wrap items-start gap-x-1.5 text-xs text-violet-300/90">
          <Icon name="sparkle" size={11} class="mt-0.5 shrink-0" />
          <span class="min-w-0 flex-1">
            {advice.mode === 'native'
              ? t('Saran {agent}: pakai {engine} server.', { agent, engine: label })
              : t('Saran {agent}: tetap Docker.', { agent })}
            {advice.reason}
          </span>
          {#if advice.mode !== row.mode}
            <button
              type="button"
              class="cursor-pointer font-medium text-violet-300 underline-offset-2 hover:underline"
              onclick={() => onchange(c.name, advice.mode)}
            >
              {t('Ikuti saran')}
            </button>
          {/if}
        </p>
      {/if}
    </li>
  {/each}
</ul>

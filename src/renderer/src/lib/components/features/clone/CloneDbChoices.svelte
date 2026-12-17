<script lang="ts">
  import { DB_ENGINE_LABEL, nativeDb } from '@shared/clone-db'
  import type { CloneDbChoice, CloneDbContainer, CloneDbMode, CloneTarget } from '@shared/types'
  import Icon from '../../ui/Icon.svelte'

  interface Props {
    containers: CloneDbContainer[]
    choices: (CloneDbChoice & { by: 'ai' | 'default' | 'user' })[]
    target: CloneTarget | null
    onchange: (container: string, mode: CloneDbMode) => void
  }

  let { containers, choices, target, onchange }: Props = $props()

  const choiceOf = (name: string): Props['choices'][number] | undefined =>
    choices.find((c) => c.container === name)
</script>

<!-- Database di container: tetap di Docker atau dipindah ke database bawaan server baru. -->
<ul class="flex flex-col gap-2">
  {#each containers as c (c.name)}
    {@const choice = choiceOf(c.name)}
    {@const native = nativeDb(target, c.engine)}
    {@const label = DB_ENGINE_LABEL[c.engine]}
    <li class="rounded-lg border border-border bg-white/[0.02] px-3 py-2.5">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Icon name="database" size={15} class="shrink-0 text-emerald-400" />
        <div class="min-w-0 flex-1">
          <p class="truncate text-[13px] text-zinc-100">
            {c.name}
            <span class="text-zinc-500">· {label}</span>
          </p>
          <p class="truncate font-mono text-[11px] text-zinc-500">
            {c.image}{c.ports.length ? ` · port ${c.ports.join(', ')}` : ''}{c.running
              ? ''
              : ' · tidak berjalan'}
          </p>
        </div>
        <div
          class="inline-flex shrink-0 gap-0.5 rounded-md bg-white/[0.04] p-0.5 text-xs font-medium"
          role="radiogroup"
          aria-label={`Tempat database ${c.name}`}
        >
          {#each [{ mode: 'docker', text: 'Tetap di Docker' }, { mode: 'native', text: native ? `Pindah ke ${label} bawaan` : `Pasang ${label} bawaan` }] as option (option.mode)}
            {@const on = choice?.mode === option.mode}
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
              onclick={() => onchange(c.name, option.mode as CloneDbMode)}
            >
              {option.text}
            </button>
          {/each}
        </div>
      </div>
      {#if choice?.reason}
        <p
          class={[
            'mt-1.5 flex gap-1 text-xs',
            choice.by === 'ai' ? 'text-violet-300/90' : 'text-zinc-400'
          ]}
        >
          {#if choice.by === 'ai'}
            <Icon name="sparkle" size={11} class="mt-0.5 shrink-0" />
          {/if}
          <span>
            {#if choice.by === 'user'}
              Anda mengubah pilihan {choice.mode === 'docker'
                ? 'menjadi tetap di Docker'
                : `menjadi pindah ke ${label} bawaan`}. Saran awal: {choice.reason}
            {:else}
              {choice.reason}
            {/if}
          </span>
        </p>
      {/if}
    </li>
  {/each}
</ul>

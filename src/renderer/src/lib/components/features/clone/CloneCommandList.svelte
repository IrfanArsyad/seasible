<script lang="ts">
  import type { CloneAiCommand } from '@shared/types'
  import Checkbox from '../../ui/Checkbox.svelte'

  interface Props {
    commands: CloneAiCommand[]
    selected: string[]
    ontoggle: (id: string, on: boolean) => void
  }

  let { commands, selected, ontoggle }: Props = $props()
</script>

<!-- Perintah usulan AI yang dijalankan sebagai root di server baru. -->
<ul class="flex flex-col gap-2">
  {#each commands as cmd (cmd.id)}
    {@const on = selected.includes(cmd.id)}
    <li class="rounded-lg border border-border bg-white/[0.02] px-3 py-2.5">
      <label class="flex cursor-pointer items-start gap-2.5">
        <span class="pt-0.5">
          <Checkbox checked={on} aria-label={cmd.title} onchange={(v) => ontoggle(cmd.id, v)} />
        </span>
        <span class="min-w-0 flex-1">
          <span class={['block text-[13px]', on ? 'text-zinc-100' : 'text-zinc-400']}>
            {cmd.title}
          </span>
          {#if cmd.why}
            <span class="block text-xs text-zinc-500">{cmd.why}</span>
          {/if}
        </span>
      </label>
      <pre
        class={[
          'mt-2 ml-7 max-h-40 overflow-auto rounded-md bg-black/30 px-2.5 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap',
          on ? 'text-zinc-300' : 'text-zinc-600'
        ]}>{cmd.command}</pre>
    </li>
  {/each}
</ul>

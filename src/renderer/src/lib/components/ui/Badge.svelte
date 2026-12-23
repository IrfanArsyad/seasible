<script lang="ts" module>
  export type BadgeTone = 'neutral' | 'success' | 'danger' | 'warning' | 'info' | 'primary'
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    tone?: BadgeTone
    dot?: boolean
    /** Titik berdenyut terus, untuk sesuatu yang sedang berjalan. */
    pulse?: boolean
    /**
     * Titik berdenyut sekali setiap kali nilai ini berubah, misalnya waktu data terakhir masuk.
     * Untuk status yang tampil lama: denyut tanpa akhir membuat GPU menggambar ulang terus.
     */
    beat?: unknown
    children: Snippet
  }

  let { tone = 'neutral', dot = false, pulse = false, beat, children }: Props = $props()

  const tones: Record<BadgeTone, string> = {
    neutral: 'border-white/10 bg-white/[0.04] text-zinc-300',
    success: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    danger: 'border-red-500/25 bg-red-500/10 text-red-300',
    warning: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    info: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
    primary: 'border-brand/30 bg-brand/10 text-brand-text'
  }
</script>

<span
  class={[
    'inline-flex h-5 shrink-0 items-center gap-1.5 rounded-md border px-1.5 text-[11px] font-medium whitespace-nowrap',
    tones[tone]
  ]}
>
  {#if dot}
    <span class="relative flex size-1.5">
      {#if pulse}
        <span class="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60"
        ></span>
      {:else if beat !== undefined}
        {#key beat}
          <span
            class="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60 [animation-iteration-count:1]"
          ></span>
        {/key}
      {/if}
      <span class="relative inline-flex size-1.5 rounded-full bg-current"></span>
    </span>
  {/if}
  {@render children()}
</span>

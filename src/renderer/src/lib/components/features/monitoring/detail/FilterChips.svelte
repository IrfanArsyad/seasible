<script lang="ts" module>
  export interface ChipOption<V> {
    id: V
    label: string
    count?: number
    /** Warna hitungan bila ada isinya, misalnya `danger` untuk yang gagal. */
    tone?: 'danger' | 'warning'
  }
</script>

<script lang="ts" generics="T extends string">
  /** Filter kecil berbentuk chip, satu pilihan aktif. */
  let { options, value = $bindable() }: { options: ChipOption<T>[]; value: T } = $props()
</script>

<div class="flex flex-wrap items-center gap-1" role="radiogroup">
  {#each options as option (option.id)}
    {@const selected = value === option.id}
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      class={[
        'flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
        selected
          ? 'border-primary-500/40 bg-primary-500/10 text-primary-300'
          : 'border-border text-zinc-400 hover:border-white/20 hover:text-zinc-200'
      ]}
      onclick={() => (value = option.id)}
    >
      {option.label}
      {#if option.count !== undefined}
        <span
          class={[
            'tabular-nums',
            option.count && option.tone === 'danger'
              ? 'text-red-400'
              : option.count && option.tone === 'warning'
                ? 'text-amber-400'
                : 'text-zinc-500'
          ]}
        >
          {option.count}
        </span>
      {/if}
    </button>
  {/each}
</div>

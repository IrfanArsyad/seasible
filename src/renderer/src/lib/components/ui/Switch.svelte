<script lang="ts">
  interface Props {
    checked?: boolean
    label: string
    description?: string
    disabled?: boolean
    /** Sembunyikan teks label (tetap dibaca screen reader). */
    hideLabel?: boolean
    onchange?: (checked: boolean) => void
  }

  let {
    checked = $bindable(false),
    label,
    description,
    disabled = false,
    hideLabel = false,
    onchange
  }: Props = $props()
</script>

<label
  class={['flex min-w-0 items-start gap-3', disabled ? 'opacity-50' : 'cursor-pointer']}
  title={hideLabel ? label : undefined}
>
  <span class="relative mt-px inline-flex shrink-0">
    <input
      type="checkbox"
      role="switch"
      class="peer sr-only"
      bind:checked
      {disabled}
      onchange={(e) => onchange?.(e.currentTarget.checked)}
    />
    <span
      class="h-[18px] w-8 rounded-full border border-transparent bg-zinc-700 shadow-xs transition-colors duration-200 peer-checked:bg-primary-500 peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring"
    ></span>
    <span
      class="absolute top-[3px] left-[3px] size-3 rounded-full bg-solid-white shadow-sm transition-[transform,background-color] peer-checked:bg-on-primary duration-200 ease-[cubic-bezier(.4,1.6,.6,1)] peer-checked:translate-x-3.5"
    ></span>
  </span>
  <span class={['flex min-w-0 flex-col gap-0.5', hideLabel && 'sr-only']}>
    <span class="text-sm leading-tight text-zinc-200">{label}</span>
    {#if description}
      <span class="text-xs leading-relaxed text-zinc-500">{description}</span>
    {/if}
  </span>
</label>

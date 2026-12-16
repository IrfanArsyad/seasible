<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLButtonAttributes } from 'svelte/elements'
  import { mergeProps } from 'bits-ui'
  import Icon, { type IconName } from './Icon.svelte'
  import Spinner from './Spinner.svelte'
  import Tooltip from './Tooltip.svelte'

  type Variant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger'
  type Size = 'sm' | 'md' | 'icon' | 'icon-sm'

  interface Props extends HTMLButtonAttributes {
    variant?: Variant
    size?: Size
    icon?: IconName
    loading?: boolean
    /** Teks tooltip. Wajib untuk tombol ikon tanpa label. */
    tooltip?: string
    children?: Snippet
  }

  let {
    variant = 'secondary',
    size = 'md',
    icon,
    loading = false,
    tooltip,
    disabled,
    type = 'button',
    class: className,
    children,
    ...rest
  }: Props = $props()

  const variants: Record<Variant, string> = {
    primary:
      'bg-primary-500 font-semibold text-on-primary hover:bg-primary-600 focus-visible:ring-primary-500/50',
    secondary:
      'border border-input bg-field text-zinc-200 hover:border-white/20 hover:bg-muted hover:text-zinc-50 [&_svg]:text-zinc-400 hover:[&_svg]:text-zinc-200',
    soft: 'bg-primary-500/12 text-primary-400 hover:bg-primary-500/20',
    ghost: 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-50',
    danger: 'bg-red-600 text-solid-white hover:bg-red-500 focus-visible:ring-red-500/40'
  }

  const sizes: Record<Size, string> = {
    sm: 'h-7 gap-1.5 rounded-md px-2.5 text-xs',
    md: 'h-8 gap-1.5 rounded-md px-3 text-[13px]',
    icon: 'size-8 rounded-md',
    'icon-sm': 'size-7 rounded-md'
  }

  const iconSize = $derived(size === 'sm' || size === 'icon-sm' ? 14 : 15)
</script>

{#snippet button(extra: Record<string, unknown>)}
  <button
    {...mergeProps(extra, rest)}
    {type}
    disabled={disabled || loading}
    aria-busy={loading}
    aria-label={rest['aria-label'] ?? (!children ? tooltip : undefined)}
    class={[
      'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap outline-none select-none',
      'transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:translate-y-px',
      'focus-visible:ring-[3px] focus-visible:ring-ring',
      'disabled:pointer-events-none disabled:opacity-50',
      variants[variant],
      sizes[size],
      className
    ]}
  >
    {#if loading}
      <Spinner size={iconSize} />
    {:else if icon}
      <Icon name={icon} size={iconSize} />
    {/if}
    {@render children?.()}
  </button>
{/snippet}

{#if tooltip}
  <Tooltip content={tooltip}>
    {#snippet trigger(props)}{@render button(props)}{/snippet}
  </Tooltip>
{:else}
  {@render button({})}
{/if}

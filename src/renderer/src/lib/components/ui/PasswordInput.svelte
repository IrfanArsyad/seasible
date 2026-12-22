<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import type { ClassValue } from 'svelte/elements'
  import Field from './Field.svelte'
  import Icon, { type IconName } from './Icon.svelte'
  import Tooltip from './Tooltip.svelte'
  import { controlBorder, controlClass } from './styles'

  interface Props {
    value?: string
    label?: string
    hint?: string
    error?: string
    placeholder?: string
    /** Tampilkan tombol pembuat password acak. */
    generator?: boolean
    length?: number
    id?: string
    class?: ClassValue | null
  }

  let {
    value = $bindable(''),
    label,
    hint,
    error,
    placeholder,
    generator = true,
    length = 20,
    id,
    class: className
  }: Props = $props()

  const generatedId = $props.id()
  const inputId = $derived(id ?? generatedId)

  let visible = $state(false)
  let copied = $state(false)

  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_.!@#%'

  function generate(): void {
    const bytes = crypto.getRandomValues(new Uint32Array(length))
    value = Array.from(bytes, (n) => ALPHABET[n % ALPHABET.length]).join('')
    visible = true
  }

  async function copy(): Promise<void> {
    if (!value) return
    await navigator.clipboard.writeText(value)
    copied = true
    setTimeout(() => (copied = false), 1500)
  }
</script>

{#snippet action(icon: IconName, tip: string, onclick: () => void, disabled = false)}
  <Tooltip content={tip}>
    {#snippet trigger(props)}
      <button
        {...props}
        type="button"
        {onclick}
        {disabled}
        aria-label={tip}
        class="flex size-7 items-center justify-center rounded text-zinc-500 transition-colors outline-none hover:bg-white/[0.06] hover:text-zinc-200 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
      >
        <Icon name={icon} size={14} />
      </button>
    {/snippet}
  </Tooltip>
{/snippet}

<Field id={inputId} {label} {hint} {error} class={className}>
  <div class="relative">
    <input
      id={inputId}
      type={visible ? 'text' : 'password'}
      autocomplete="new-password"
      spellcheck="false"
      {placeholder}
      bind:value
      aria-invalid={Boolean(error)}
      class={[
        controlClass,
        controlBorder(Boolean(error)),
        'h-8 font-mono',
        generator ? 'pr-24' : 'pr-16'
      ]}
    />
    <div class="absolute inset-y-0 right-1 flex items-center gap-0.5">
      {@render action(
        visible ? 'eyeOff' : 'eye',
        visible ? t('Sembunyikan') : t('Tampilkan'),
        () => {
          visible = !visible
        }
      )}
      {#if generator}
        {@render action('wand', t('Buat password acak'), generate)}
      {/if}
      {@render action(copied ? 'check' : 'copy', copied ? t('Tersalin') : t('Salin'), copy, !value)}
    </div>
  </div>
</Field>

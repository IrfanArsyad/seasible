<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  import type { ClassValue } from 'svelte/elements'
  import { fade } from 'svelte/transition'
  import Field from './Field.svelte'
  import Icon from './Icon.svelte'
  import Tooltip from './Tooltip.svelte'
  import { controlBorder, controlClass } from './styles'

  /**
   * Kolom rahasia yang hanya bisa ditulis: tidak ada tombol tampilkan atau salin, dan nilai
   * yang sudah tersimpan tidak pernah dikirim balik ke renderer. Cocok untuk passphrase
   * dan password yang disimpan terenkripsi.
   */
  interface Props {
    value?: string
    label?: string
    hint?: string
    error?: string
    placeholder?: string
    /** Sudah ada nilai tersimpan. Kolom kosong berarti nilai lama dipertahankan. */
    stored?: boolean
    /** Hapus nilai tersimpan. Tombol hanya muncul bila diisi dan `stored` bernilai true. */
    onclear?: () => void
    disabled?: boolean
    /** Fokus otomatis saat berada di dalam Modal. */
    autofocus?: boolean
    id?: string
    class?: ClassValue | null
  }

  let {
    value = $bindable(''),
    label,
    hint,
    error,
    placeholder,
    stored = false,
    onclear,
    disabled = false,
    autofocus = false,
    id,
    class: className
  }: Props = $props()

  const generatedId = $props.id()
  const inputId = $derived(id ?? generatedId)
  const showStored = $derived(stored && !value)

  const block = (event: Event): void => event.preventDefault()
</script>

<Field id={inputId} {label} {hint} {error} class={className}>
  <div class="relative">
    <span
      class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-zinc-500"
      aria-hidden="true"
    >
      <Icon name="lock" size={14} />
    </span>
    <input
      id={inputId}
      type="password"
      autocomplete="new-password"
      spellcheck="false"
      placeholder={showStored ? '' : placeholder}
      bind:value
      {disabled}
      data-autofocus={autofocus || undefined}
      aria-invalid={Boolean(error)}
      oncopy={block}
      oncut={block}
      ondragstart={block}
      class={[
        controlClass,
        controlBorder(Boolean(error)),
        'h-8 pl-9 font-mono placeholder:font-sans',
        showStored && onclear ? 'pr-32' : 'pr-3'
      ]}
    />
    {#if showStored}
      <div
        class="pointer-events-none absolute inset-y-0 left-9 flex items-center gap-1.5 text-[13px] text-zinc-500"
        transition:fade={{ duration: 100 }}
      >
        <span class="tracking-[0.2em]">••••••••</span>
        <span
          class="rounded-full bg-emerald-500/10 px-1.5 py-px text-[11px] font-medium text-emerald-400"
        >
          {t('Tersimpan')}
        </span>
      </div>
      {#if onclear && !disabled}
        <div class="absolute inset-y-0 right-1 flex items-center">
          <Tooltip content={t('Hapus yang tersimpan')}>
            {#snippet trigger(props)}
              <button
                {...props}
                type="button"
                onclick={onclear}
                class="flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-zinc-400 transition-colors outline-none hover:bg-red-500/10 hover:text-red-300 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Icon name="trash" size={12} />
                {t('Hapus')}
              </button>
            {/snippet}
          </Tooltip>
        </div>
      {/if}
    {/if}
  </div>
</Field>

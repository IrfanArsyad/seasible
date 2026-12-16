<script lang="ts" module>
  export type AlertTone = 'info' | 'success' | 'warning' | 'danger'
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { ClassValue } from 'svelte/elements'
  import Icon, { type IconName } from './Icon.svelte'
  import Spinner from './Spinner.svelte'

  interface Props {
    tone?: AlertTone
    /** Kalimat utama. Bila kosong, `children` menjadi isi utama. */
    title?: string
    /** Default mengikuti `tone`. */
    icon?: IconName
    /**
     * `card`: kotak bergaris tepi, untuk di dalam halaman atau form.
     * `banner`: selebar panel dengan garis bawah, untuk di bawah header panel.
     */
    variant?: 'card' | 'banner'
    /** Ganti ikon dengan spinner, untuk proses yang sedang berjalan. */
    loading?: boolean
    /** Tombol di sisi kanan, misalnya aksi perbaikan. */
    action?: Snippet
    children?: Snippet
    class?: ClassValue | null
  }

  let {
    tone = 'info',
    title,
    icon,
    variant = 'card',
    loading = false,
    action,
    children,
    class: className
  }: Props = $props()

  const tones: Record<
    AlertTone,
    { box: string; iconColor: string; titleColor: string; icon: IconName }
  > = {
    info: {
      box: 'border-sky-500/25 bg-sky-500/[0.07]',
      iconColor: 'text-sky-400',
      titleColor: 'text-sky-100',
      icon: 'info'
    },
    success: {
      box: 'border-emerald-500/25 bg-emerald-500/[0.07]',
      iconColor: 'text-emerald-400',
      titleColor: 'text-emerald-100',
      icon: 'check'
    },
    warning: {
      box: 'border-amber-500/25 bg-amber-500/[0.07]',
      iconColor: 'text-amber-400',
      titleColor: 'text-amber-100',
      icon: 'alert'
    },
    danger: {
      box: 'border-red-500/25 bg-red-500/[0.08]',
      iconColor: 'text-red-400',
      titleColor: 'text-red-200',
      icon: 'alert'
    }
  }

  const style = $derived(tones[tone])
</script>

<div
  role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
  class={[
    'flex items-start gap-3 text-[13px]',
    variant === 'card' ? 'rounded-md border px-3 py-2.5' : 'border-b px-4 py-2.5',
    style.box,
    className
  ]}
>
  {#if loading}
    <Spinner size={15} class={`mt-0.5 ${style.iconColor}`} />
  {:else}
    <Icon name={icon ?? style.icon} size={15} class={['mt-0.5', style.iconColor]} />
  {/if}
  <div class="min-w-0 flex-1 leading-relaxed">
    {#if title}
      <p class={['font-medium', style.titleColor]}>{title}</p>
      {#if children}<div class="mt-0.5 text-zinc-400">{@render children()}</div>{/if}
    {:else if children}
      <div class={style.titleColor}>{@render children()}</div>
    {/if}
  </div>
  {#if action}<div class="flex shrink-0 items-center gap-2 self-center">
      {@render action()}
    </div>{/if}
</div>

<script lang="ts">
  import { t } from '../../i18n/index.svelte'
  let { size = 16, class: className = '' }: { size?: number; class?: string } = $props()
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  class={['shrink-0 animate-spin', className]}
  role="status"
  aria-label={t('Memuat')}
>
  <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity="0.25" stroke-width="3" />
  <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
</svg>

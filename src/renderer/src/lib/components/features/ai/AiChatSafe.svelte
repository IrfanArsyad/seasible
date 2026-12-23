<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { ai } from '../../../stores/ai.svelte'
  import { Button, EmptyState } from '../../ui'
  import AiChat from './AiChat.svelte'

  /**
   * AiChat dengan pengaman: bila tampilan chat error, panel menampilkan pesan dan tombol
   * pulih, bukan area kosong.
   */
  let { compact = false }: { compact?: boolean } = $props()

  const describe = (error: unknown): string =>
    error instanceof Error ? error.message : String(error)
</script>

<svelte:boundary onerror={(error) => console.error('AiChat error', error)}>
  <AiChat {compact} />
  {#snippet failed(error, reset)}
    <div class="flex h-full items-center justify-center p-4">
      <EmptyState
        icon="alert"
        title={t('Tampilan chat error')}
        description={t('Percakapan tetap tersimpan. Detail: {error}', { error: describe(error) })}
      >
        {#snippet action()}
          <Button size="sm" icon="refresh" onclick={reset}>{t('Tampilkan lagi')}</Button>
          <Button
            size="sm"
            variant="ghost"
            icon="plus"
            onclick={() => {
              ai.reset()
              reset()
            }}
          >
            {t('Percakapan baru')}
          </Button>
        {/snippet}
      </EmptyState>
    </div>
  {/snippet}
</svelte:boundary>

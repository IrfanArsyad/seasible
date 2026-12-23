<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import type { CloneApproval } from '@shared/types'
  import Button from '../../ui/Button.svelte'
  import Icon from '../../ui/Icon.svelte'
  import { clone } from '../../../stores/clone.svelte'
  import { attempt } from '../../../utils/action'

  let { approval }: { approval: CloneApproval } = $props()
  let busy = $state(false)

  async function answer(allowed: boolean): Promise<void> {
    busy = true
    await attempt(() => clone.approve(allowed))
    busy = false
  }
</script>

<!-- Perbaikan usulan AI menunggu persetujuan; clone berhenti sampai dijawab. -->
<section class="rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-5 py-4">
  <div class="flex items-start gap-3">
    <Icon name="sparkle" size={17} class="mt-0.5 shrink-0 text-amber-400" />
    <div class="min-w-0 flex-1">
      <p class="text-[14px] font-semibold text-zinc-50">{approval.title}</p>
      <p class="mt-1 text-[13px] leading-relaxed text-zinc-300">{approval.reason}</p>
      <ul class="mt-3 flex flex-col gap-2">
        {#each approval.commands as cmd, i (i)}
          <li>
            <p class="text-xs text-zinc-400">{cmd.title}</p>
            <pre
              class="mt-1 max-h-40 overflow-auto rounded-md bg-black/30 px-2.5 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-zinc-200">{cmd.command}</pre>
          </li>
        {/each}
      </ul>
      <p class="mt-2 text-xs text-zinc-500">
        {t('Dijalankan sebagai root di server baru. Server lama tidak disentuh.')}
      </p>
      <div class="mt-3 flex gap-2">
        <Button size="sm" icon="play" loading={busy} onclick={() => answer(true)}>
          {t('Jalankan perbaikan')}
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onclick={() => answer(false)}>
          {t('Lewati')}
        </Button>
      </div>
    </div>
  </div>
</section>

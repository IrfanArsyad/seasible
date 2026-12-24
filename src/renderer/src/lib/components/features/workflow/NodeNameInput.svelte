<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { workflows, type FlowNode } from '../../../stores/workflows.svelte'
  import { Input } from '../../ui'

  /** Nama node atau langkah. Nama bawaan resep tampil dalam bahasa yang dipilih. */
  let { node, label }: { node: FlowNode; label: string } = $props()

  /** Teks mentah selama mengetik: menerjemahkannya di tengah jalan akan mengubah ketikan. */
  let draft = $state<string | null>(null)
</script>

<Input
  {label}
  bind:value={
    () => draft ?? t(node.data.label),
    (value) => {
      draft = value ?? ''
      workflows.updateData(node.id, { label: draft })
    }
  }
  onblur={() => (draft = null)}
/>

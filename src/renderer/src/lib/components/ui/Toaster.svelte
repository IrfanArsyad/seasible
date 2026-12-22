<script lang="ts">
  import { Toaster } from 'svelte-sonner'
  import { theme } from '../../stores/theme.svelte'
</script>

<Toaster
  theme={theme.resolved}
  position="bottom-right"
  closeButton
  visibleToasts={4}
  offset={{ right: 16, bottom: 40 }}
/>

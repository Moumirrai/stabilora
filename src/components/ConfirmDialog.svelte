<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button/index.js';
  import { confirmDialog } from '../app/confirmDialog.svelte';
</script>

<Dialog.Root
  bind:open={confirmDialog.open}
  onOpenChange={(open) => {
    if (!open) confirmDialog.answer(false);
  }}
>
  <Dialog.Content showCloseButton={false} class="p-7">
    <Dialog.Header>
      <Dialog.Title>{confirmDialog.title}</Dialog.Title>
      <Dialog.Description class="text-sm">
        {confirmDialog.description}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button
        size="lg"
        variant="secondary"
        onclick={() => confirmDialog.answer(false)}
      >
        Cancel
      </Button>
      <Button
        size="lg"
        variant="warning"
        onclick={() => confirmDialog.answer(true)}
      >
        {confirmDialog.confirmLabel}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

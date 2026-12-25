<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import { confirmDialog } from '../app/confirmDialog.svelte';
</script>

<Dialog.Root
  bind:open={confirmDialog.open}
  onOpenChange={(open) => {
    if (!open) confirmDialog.answer(false);
  }}
>
  <Dialog.Content showCloseButton={false}>
    <Dialog.Header>
      <Dialog.Title class="text-lg">{confirmDialog.title}</Dialog.Title>
      <Dialog.Description class="text-base">
        {confirmDialog.description}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button
        variant="secondary"
        class="min-w-28"
        onclick={() => confirmDialog.answer(false)}
      >
        Cancel
      </Button>
      <Button
        variant="warning"
        class="min-w-28"
        onclick={() => confirmDialog.answer(true)}
      >
        {confirmDialog.confirmLabel}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

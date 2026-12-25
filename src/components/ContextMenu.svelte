<script lang="ts">
  import * as ContextMenu from '$lib/components/ui/context-menu';
  import { commands } from '../app/commands';
  import { CommandId } from '../commands/commandIds';
  import { formatShortcut } from '../commands/shortcuts';

  let { children } = $props();
</script>

<ContextMenu.Root>
  <ContextMenu.Trigger class="w-full h-full [outline:none]">
    {@render children()}
  </ContextMenu.Trigger>

  <ContextMenu.Content class="w-52">
    <ContextMenu.Item
      disabled={!commands.isEnabled(CommandId.ViewFitInView)}
      onclick={() => commands.run(CommandId.ViewFitInView)}
    >
      Fit in View
    </ContextMenu.Item>
    <ContextMenu.Item
      disabled={!commands.isEnabled(CommandId.EditUndo)}
      onclick={() => commands.run(CommandId.EditUndo)}
    >
      Undo
      <ContextMenu.Shortcut>{formatShortcut('Ctrl+Z')}</ContextMenu.Shortcut>
    </ContextMenu.Item>
    <ContextMenu.Item
      disabled={!commands.isEnabled(CommandId.EditRedo)}
      onclick={() => commands.run(CommandId.EditRedo)}
    >
      Redo
      <ContextMenu.Shortcut>{formatShortcut('Ctrl+Y')}</ContextMenu.Shortcut>
    </ContextMenu.Item>
    <!--
    <ContextMenu.Sub>
      <ContextMenu.SubTrigger>More Tools</ContextMenu.SubTrigger>
      <ContextMenu.SubContent class="w-48">
        <ContextMenu.Item>
          Save Page As...
          <ContextMenu.Shortcut>Shift + Cmd + S</ContextMenu.Shortcut>
        </ContextMenu.Item>
        <ContextMenu.Item>Create Shortcut...</ContextMenu.Item>
        <ContextMenu.Item>Name Window...</ContextMenu.Item>
        <ContextMenu.Separator />
        <ContextMenu.Item>Developer Tools</ContextMenu.Item>
      </ContextMenu.SubContent>
    </ContextMenu.Sub>
    -->
  </ContextMenu.Content>
</ContextMenu.Root>

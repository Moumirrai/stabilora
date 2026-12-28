<script lang="ts">
  import * as Menubar from '$lib/components/ui/menubar';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Separator } from '$lib/components/ui/separator';
  import { Undo, Redo, Code } from '@lucide/svelte';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import { Kbd } from '$lib/components/ui/kbd';
  import { commands } from '../../app/commands';
  import { app } from '../../app/App';
  import { settingsDialog } from '../../app/settingsDialog.svelte';
  import { CommandId } from '../../commands/commandIds';
  import { formatShortcut } from '../../commands/shortcuts';

  function shortcut(id: CommandId): string {
    const first = commands.shortcuts(id)[0];
    return first ? formatShortcut(first) : '';
  }
</script>

<Menubar.Root class="rounded-none border-b border-none px-2">
  <Menubar.Menu>
    <Menubar.Trigger>File</Menubar.Trigger>
    <Menubar.Content>
      <Menubar.Item
        disabled={!commands.isEnabled(CommandId.ProjectNew)}
        onclick={() => commands.run(CommandId.ProjectNew)}
      >
        New
        <Menubar.Shortcut>{shortcut(CommandId.ProjectNew)}</Menubar.Shortcut>
      </Menubar.Item>
      <Menubar.Item
        disabled={!commands.isEnabled(CommandId.ProjectOpen)}
        onclick={() => commands.run(CommandId.ProjectOpen)}
      >
        Open
        <Menubar.Shortcut>{shortcut(CommandId.ProjectOpen)}</Menubar.Shortcut>
      </Menubar.Item>
      <Menubar.Separator />
      <Menubar.Item
        disabled={!commands.isEnabled(CommandId.ProjectSave)}
        title={commands.disabledReason(CommandId.ProjectSave) ?? undefined}
        onclick={() => commands.run(CommandId.ProjectSave)}
      >
        Save
        <Menubar.Shortcut>{shortcut(CommandId.ProjectSave)}</Menubar.Shortcut>
      </Menubar.Item>
      <Menubar.Sub>
        <Menubar.SubTrigger
          disabled={!commands.isEnabled(CommandId.ProjectSaveAs)}
          title={commands.disabledReason(CommandId.ProjectSaveAs) ?? undefined}
        >
          Save As
        </Menubar.SubTrigger>
        <Menubar.SubContent class="w-44">
          <Menubar.Item
            disabled={!commands.isEnabled(CommandId.ProjectSaveAsPng)}
            title={commands.disabledReason(CommandId.ProjectSaveAsPng) ??
              undefined}
            onclick={() => commands.run(CommandId.ProjectSaveAsPng)}
          >
            PNG file
          </Menubar.Item>
          <Menubar.Item
            disabled={!commands.isEnabled(CommandId.ProjectSaveAsJson)}
            title={commands.disabledReason(CommandId.ProjectSaveAsJson) ??
              undefined}
            onclick={() => commands.run(CommandId.ProjectSaveAsJson)}
          >
            JSON file
          </Menubar.Item>
        </Menubar.SubContent>
      </Menubar.Sub>
      <Menubar.Separator />
      <Menubar.Item
        disabled={!app.project}
        onclick={() => settingsDialog.show('project')}
      >
        Project settings
      </Menubar.Item>
      <Menubar.Item onclick={() => settingsDialog.show()}>
        Settings
      </Menubar.Item>
    </Menubar.Content>
  </Menubar.Menu>
  <Menubar.Menu>
    <Menubar.Trigger class="relative">View</Menubar.Trigger>
    <Menubar.Content>
      <Menubar.Item
        disabled={!commands.isEnabled(CommandId.ViewFitInView)}
        onclick={() => commands.run(CommandId.ViewFitInView)}
      >
        Fit in view
      </Menubar.Item>
      <Menubar.Separator />
      <Menubar.Item
        disabled={!commands.isEnabled(CommandId.ViewToggleSidebar)}
        onclick={() => commands.run(CommandId.ViewToggleSidebar)}
      >
        Toggle Floating Sidebar
      </Menubar.Item>
    </Menubar.Content>
  </Menubar.Menu>
  <Menubar.Menu>
    <Menubar.Trigger>Export</Menubar.Trigger>
    <Menubar.Content></Menubar.Content>
  </Menubar.Menu>
  <Menubar.Menu>
    <Menubar.Trigger>Help</Menubar.Trigger>
    <Menubar.Content>
      <Menubar.Item
        onclick={() =>
          window
            .open('https://github.com/Moumirrai/stabilora/issues/new', '_blank')
            ?.focus()}
        >New Github Issue<Menubar.Shortcut><Code size="14" /></Menubar.Shortcut
        ></Menubar.Item
      >
    </Menubar.Content>
  </Menubar.Menu>
  <Separator orientation="vertical" class="h-5" />
  <Tooltip.Root>
    <Tooltip.Trigger>
      {#snippet child({ props })}
        <Button
          {...props}
          disabled={!commands.isEnabled(CommandId.EditUndo)}
          onclick={() => commands.run(CommandId.EditUndo)}
          variant="ghost"
          class="px-2"
        >
          <Undo size="16" />
        </Button>
      {/snippet}
    </Tooltip.Trigger>
    <Tooltip.Content>
      Undo
      {#if shortcut(CommandId.EditUndo)}
        <Kbd>{shortcut(CommandId.EditUndo)}</Kbd>
      {/if}
    </Tooltip.Content>
  </Tooltip.Root>
  <Tooltip.Root>
    <Tooltip.Trigger>
      {#snippet child({ props })}
        <Button
          {...props}
          disabled={!commands.isEnabled(CommandId.EditRedo)}
          onclick={() => commands.run(CommandId.EditRedo)}
          variant="ghost"
          class="px-2"
        >
          <Redo size="16" />
        </Button>
      {/snippet}
    </Tooltip.Trigger>
    <Tooltip.Content>
      Redo
      {#if shortcut(CommandId.EditRedo)}
        <Kbd>{shortcut(CommandId.EditRedo)}</Kbd>
      {/if}
    </Tooltip.Content>
  </Tooltip.Root>
</Menubar.Root>

<script lang="ts">
  import * as Menubar from '$lib/components/ui/menubar';
  import { Button } from '$lib/components/ui/button';
  import { Separator } from '$lib/components/ui/separator';
  import { Undo, Redo, Code } from '@lucide/svelte';
  import { app } from '../../app/App';
  import { sceneStore } from '../../app/SceneStore.svelte';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import { downloadProject } from '../../project/project';

  let { onToggleSidebar }: { onToggleSidebar?: () => void } = $props();

  let fileInput: HTMLInputElement | undefined;

  function handleNew() {
    app.project?.reset();
  }

  function handleSave() {
    const project = app.project?.snapshot();
    if (project) downloadProject(project);
  }

  async function handleOpen(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    const currentProject = app.project;
    input.value = '';
    if (!file || !currentProject) return;

    try {
      await currentProject.openFile(file);
    } catch (error) {
      alert(
        `Could not open project: ${error instanceof Error ? error.message : error}`
      );
    }
  }
</script>

<input
  bind:this={fileInput}
  type="file"
  accept=".json,application/json"
  class="hidden"
  onchange={handleOpen}
/>

<Menubar.Root class="rounded-none border-b border-none px-2">
  <Menubar.Menu>
    <Menubar.Trigger class="font-bold">File</Menubar.Trigger>
    <Menubar.Content>
      <Menubar.Item onclick={handleNew}>
        New <Menubar.Shortcut>Ctrl + N</Menubar.Shortcut>
      </Menubar.Item>
      <Menubar.Item onclick={() => fileInput?.click()}>Open</Menubar.Item>
      <Menubar.Separator />
      <Menubar.Item onclick={handleSave}>
        Save <Menubar.Shortcut>Ctrl + S</Menubar.Shortcut>
      </Menubar.Item>
      <Menubar.Separator />
      <Menubar.Item>Preferences</Menubar.Item>
    </Menubar.Content>
  </Menubar.Menu>
  <Menubar.Menu>
    <Menubar.Trigger class="relative">View</Menubar.Trigger>
    <Menubar.Content>
      <Menubar.Item onclick={() => app.scene?.fitInView()}
        >Fit in view</Menubar.Item
      >
      <Menubar.Separator />
      <Menubar.Item onclick={() => onToggleSidebar?.()}
        >Toggle Floating Sidebar</Menubar.Item
      >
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
        >New Github Issue<Menubar.Shortcut><Code size="16" /></Menubar.Shortcut
        ></Menubar.Item
      >
    </Menubar.Content>
  </Menubar.Menu>
  <Separator orientation="vertical" class="h-5" />
  <Tooltip.Root delayDuration={0}>
    <Tooltip.Trigger id="undo_tooltip">
      <Button
        disabled={!sceneStore.canUndo}
        onclick={() => {
          app.scene?.undo();
        }}
        variant="ghost"
        class="px-2 h-7"><Undo size="16" /></Button
      >
    </Tooltip.Trigger>
    <Tooltip.Content><p>Undo (Ctrl + Z)</p></Tooltip.Content>
  </Tooltip.Root>
  <Tooltip.Root delayDuration={0}>
    <Tooltip.Trigger id="redo_tooltip">
      <Button
        disabled={!sceneStore.canRedo}
        onclick={() => {
          app.scene?.redo();
        }}
        variant="ghost"
        class="px-2 h-7"
      >
        <Redo size="16" />
      </Button>
    </Tooltip.Trigger>
    <Tooltip.Content><p>Redo (Ctrl + Shift + Z)</p></Tooltip.Content>
  </Tooltip.Root>
</Menubar.Root>

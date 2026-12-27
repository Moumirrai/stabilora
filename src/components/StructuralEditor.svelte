<script lang="ts">
  import PixiViewportComponent from './PixiViewportComponent.svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import ContextMenu from './ContextMenu.svelte';
  import type { ViewportEngine } from '../viewport/ViewportEngine';
  import { Scene } from '../scene/Scene';
  import { app } from '../app/App';
  import { CurrentProject } from '../project/CurrentProject.svelte';
  import { displaySettings } from '../config/displaySettings.svelte';
  import { buildFrame } from '../utils/DemoFrame';
  import { commands, registerToolCommands } from '../app/commands';
  import { formatShortcut } from '../commands/shortcuts';

  let scene = $derived(app.scene);
  let toolbarTools = $derived(scene?.tools.all ?? []);
  let activeToolId = $derived(scene?.tools.activeToolId ?? null);

  function toolTitle(tool: (typeof toolbarTools)[number]): string {
    const shortcut = commands.shortcuts(tool.commandId)[0];
    return shortcut
      ? `${tool.label} (${formatShortcut(shortcut)})`
      : tool.label;
  }

  function loadModel() {
    const scene = app.scene;
    if (!scene) return;
    scene.repository.commit(buildFrame(8, 8));
  }

  async function handleViewport(
    viewport: ViewportEngine,
    isCancelled: () => boolean
  ): Promise<() => void> {
    // Scene owns rendering, selection and pointer interaction (see
    // InteractionController). The Svelte layer only wires up the viewport.
    const scene = await Scene.create(viewport);
    if (isCancelled()) {
      scene.destroy();
      return () => {};
    }

    displaySettings.apply(scene);
    const { project, restored } = await CurrentProject.create(scene);
    if (isCancelled()) {
      scene.destroy();
      return () => {};
    }

    app.attach(project);
    const unregisterToolCommands = registerToolCommands(scene);

    if (!restored) {
      loadModel();
      scene.fitInView(true);
    }

    return () => {
      unregisterToolCommands();
      app.detach(project);
      scene.destroy();
    };
  }
</script>

<div class="h-full relative">
  <ContextMenu>
    <PixiViewportComponent onviewport={handleViewport} />
  </ContextMenu>
  <div
    class="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2 rounded-xl bg-card p-2 shadow-lg ring-1 ring-foreground/10"
  >
    {#each toolbarTools as tool (tool.id)}
      <Button
        variant={activeToolId === tool.id ? 'highlight' : 'ghost'}
        size="icon"
        class="size-8 rounded-lg"
        disabled={!scene?.tools.isToolEnabled(tool.id)}
        title={toolTitle(tool)}
        aria-label={tool.label}
        onclick={() => commands.run(tool.commandId)}
      >
        {#if tool.icon}
          <tool.icon class="h-4 w-4" />
        {/if}
      </Button>
    {/each}
  </div>
</div>

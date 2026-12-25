<script lang="ts">
  import PixiViewportComponent from './PixiViewportComponent.svelte';
  import { Button } from '$lib/components/ui/button';
  import * as Card from '$lib/components/ui/card/index.js';
  import ContextMenu from './ContextMenu.svelte';
  import type { ViewportEngine } from '../viewport/ViewportEngine';
  import { Scene } from '../scene/Scene';
  import { app } from '../app/App';
  import { CurrentProject } from '../project/CurrentProject.svelte';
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
  <Card.Root
    class="absolute bottom-4 left-1/2 transform -translate-x-1/2 p-2 flex flex-row gap-2"
  >
    {#each toolbarTools as tool (tool.id)}
      <Button
        variant={activeToolId === tool.id ? 'default' : 'ghost'}
        size="icon"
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
  </Card.Root>
</div>

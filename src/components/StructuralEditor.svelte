<script lang="ts">
  import PixiViewportComponent from './PixiViewportComponent.svelte';
  import { fly } from 'svelte/transition';
  import { cubicIn, cubicOut } from 'svelte/easing';
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import { Kbd } from '$lib/components/ui/kbd';
  import ContextMenu from './ContextMenu.svelte';
  import type { ViewportEngine } from '../viewport/ViewportEngine';
  import { Scene } from '../scene/Scene';
  import { app } from '../app/App';
  import { CurrentProject } from '../project/CurrentProject.svelte';
  import { displaySettings } from '../config/displaySettings.svelte';
  import { config as appConfig } from '../config/config.svelte';
  import { buildFrame } from '../utils/DemoFrame';
  import { commands, registerToolCommands } from '../app/commands';
  import { formatShortcut } from '../commands/shortcuts';
  import {
    ALL_REPOSITORY_KINDS,
    sceneStore,
  } from '../app/SceneStore.svelte';
  import { readSelection } from '../inspector/selection';

  let scene = $derived(app.scene);
  let toolbarTools = $derived(scene?.tools.all ?? []);
  let activeToolId = $derived(scene?.tools.activeToolId ?? null);
  let pickHint = $derived(scene?.state.pickHint ?? null);
  let selection = $derived.by(() => {
    void sceneStore.selectionVersion();
    void sceneStore.version(ALL_REPOSITORY_KINDS);
    return readSelection(scene);
  });

  $effect(() => {
    const current = app.scene;
    if (!current) return;
    const project = app.project;
    if (project) {
      void project.config.units;
      void project.config.precision;
    } else {
      void appConfig.app.newProjectUnits;
      void appConfig.app.precision;
    }
    displaySettings.apply(current);
    current.requestRender();
  });

  function toolShortcut(tool: (typeof toolbarTools)[number]): string {
    const shortcut = commands.shortcuts(tool.commandId)[0];
    return shortcut ? formatShortcut(shortcut) : '';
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
  <ContextMenu {selection}>
    <PixiViewportComponent onviewport={handleViewport} />
  </ContextMenu>
  {#if pickHint}
    <div
      class="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center"
    >
      <div
        class="flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground shadow-md"
        in:fly={{ y: -8, duration: 110, easing: cubicOut }}
        out:fly={{ y: -8, duration: 80, easing: cubicIn }}
      >
        <span class="size-1.5 animate-pulse rounded-full bg-foreground"></span>
        <span>{pickHint}</span>
        <span class="text-muted-foreground">· Esc to cancel</span>
      </div>
    </div>
  {/if}
  <div
    class="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2 rounded-xl bg-card p-2 shadow-lg ring-1 ring-foreground/10"
  >
    {#each toolbarTools as tool (tool.id)}
      {@const shortcut = toolShortcut(tool)}
      <Tooltip.Root>
        <Tooltip.Trigger>
          {#snippet child({ props })}
            <Button
              {...props}
              variant={activeToolId === tool.id ? 'highlight' : 'ghost'}
              size="icon"
              class="size-10 rounded-lg"
              disabled={!scene?.tools.isToolEnabled(tool.id)}
              aria-label={tool.label}
              onclick={() => commands.run(tool.commandId)}
            >
              {#if tool.icon}
                <tool.icon class="h-5 w-5" />
              {/if}
            </Button>
          {/snippet}
        </Tooltip.Trigger>
        <Tooltip.Content side="top" sideOffset={6}>
          {tool.label}
          {#if shortcut}
            <Kbd>{shortcut}</Kbd>
          {/if}
        </Tooltip.Content>
      </Tooltip.Root>
    {/each}
  </div>
</div>

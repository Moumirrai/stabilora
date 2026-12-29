<script lang="ts">
  import PixiViewportComponent from './PixiViewportComponent.svelte';
  import { fly } from 'svelte/transition';
  import { cubicIn, cubicOut } from 'svelte/easing';
  import ContextMenu from './ContextMenu.svelte';
  import ViewportToolbar from './ViewportToolbar.svelte';
  import type { ViewportEngine } from '../viewport/ViewportEngine';
  import { Scene } from '../scene/Scene';
  import { app } from '../app/App';
  import { CurrentProject } from '../project/CurrentProject.svelte';
  import { displaySettings } from '../config/displaySettings.svelte';
  import { config as appConfig } from '../config/config.svelte';
  import { buildFrame } from '../utils/DemoFrame';
  import { registerToolCommands } from '../app/commands';
  import { ALL_REPOSITORY_KINDS, sceneStore } from '../app/SceneStore.svelte';
  import { readSelection } from '../inspector/selection';

  let { bottomPanelOpen = $bindable(false) } = $props();

  let scene = $derived(app.scene);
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
  <ViewportToolbar bind:bottomPanelOpen />
</div>

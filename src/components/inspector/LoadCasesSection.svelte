<script lang="ts">
  import { ChevronRight, Eye, Plus } from '@lucide/svelte';
  import * as ContextMenu from '$lib/components/ui/context-menu';
  import { Button } from '$lib/components/ui/button/index.js';
  import { cn } from '$lib/utils';
  import { app } from '../../app/App';
  import {
    ALL_REPOSITORY_KINDS,
    sceneStore,
  } from '../../app/SceneStore.svelte';
  import { addLoadCase } from '../../scene/loadCaseActions';
  import CollapsibleBody from './CollapsibleBody.svelte';

  let { open, ontoggle }: { open: boolean; ontoggle: () => void } = $props();

  const version = $derived(sceneStore.version(ALL_REPOSITORY_KINDS));
  const loadCases = $derived.by(() => {
    void version;
    const model = app.scene?.model;
    if (!model) return [];
    return [...model.loadCases.values()].map((loadCase) => ({
      id: loadCase.id,
      name: loadCase.name,
      type: loadCase.type,
    }));
  });
  const activeLoadCaseId = $derived.by(() => {
    void version;
    return app.scene?.activeLoadCaseId ?? null;
  });

  function setActiveLoadCase(id: string) {
    app.scene?.setActiveLoadCase(id);
  }

  function handleAddLoadCase() {
    if (!app.scene) return;
    addLoadCase(app.scene);
  }
</script>

<section>
  <div class="flex items-center gap-0.5">
    <button
      type="button"
      class="flex h-6 min-w-0 flex-1 items-center gap-0.5 rounded-md pr-1 text-left outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30"
      aria-expanded={open}
      aria-controls="load-cases-section-body"
      onclick={ontoggle}
    >
      <ChevronRight
        class={cn(
          'size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ease-out motion-reduce:transition-none',
          open && 'rotate-90'
        )}
      />
      <span class="ui-eyebrow"> Load cases </span>
      <span class="ml-auto text-xs tabular-nums text-muted-foreground">
        {loadCases.length}
      </span>
    </button>
    <Button
      variant="ghost"
      size="icon-sm"
      class="shrink-0 text-muted-foreground"
      aria-label="Add load case"
      title="Add load case"
      onclick={handleAddLoadCase}
    >
      <Plus class="size-3.5" />
    </Button>
  </div>

  <CollapsibleBody {open} id="load-cases-section-body">
    <div class="space-y-1 pt-2">
      {#if loadCases.length === 0}
        <p class="ui-hint">No load cases.</p>
      {:else}
        <ul class="space-y-1">
          {#each loadCases as loadCase (loadCase.id)}
            {@const active = loadCase.id === activeLoadCaseId}
            <li>
              <ContextMenu.Root>
                <ContextMenu.Trigger class="w-full">
                  <button
                    type="button"
                    class={cn(
                      'ui-list-row w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
                      active && 'bg-muted/70 text-foreground'
                    )}
                    aria-current={active ? 'true' : undefined}
                    title={active ? 'Active load case' : 'Make active'}
                    onclick={() => setActiveLoadCase(loadCase.id)}
                  >
                    <span
                      class={cn(
                        'min-w-0 flex-1 truncate',
                        active && 'font-medium'
                      )}
                    >
                      {loadCase.name}
                    </span>
                    <span
                      class="flex size-5 shrink-0 items-center justify-center text-muted-foreground"
                    >
                      {#if active}
                        <Eye class="size-3.5" aria-hidden="true" />
                      {/if}
                    </span>
                    <span
                      class="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
                    >
                      {loadCase.type}
                    </span>
                  </button>
                </ContextMenu.Trigger>
                <ContextMenu.Content class="w-44">
                  <ContextMenu.Item disabled>Rename</ContextMenu.Item>
                  <ContextMenu.Item disabled>Duplicate</ContextMenu.Item>
                  <ContextMenu.Item disabled>Delete</ContextMenu.Item>
                </ContextMenu.Content>
              </ContextMenu.Root>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </CollapsibleBody>
</section>

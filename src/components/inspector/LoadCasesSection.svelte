<script lang="ts">
  import { ChevronRight } from '@lucide/svelte';
  import { cn } from '$lib/utils';
  import { app } from '../../app/App';
  import {
    ALL_REPOSITORY_KINDS,
    sceneStore,
  } from '../../app/SceneStore.svelte';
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
</script>

<section>
  <button
    type="button"
    class="flex h-6 w-full items-center gap-0.5 rounded-md pr-1 text-left outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30"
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

  <CollapsibleBody {open} id="load-cases-section-body">
    <div class="space-y-1 pt-2">
      {#if loadCases.length === 0}
        <p class="ui-hint">No load cases.</p>
      {:else}
        <ul class="space-y-1">
          {#each loadCases as loadCase (loadCase.id)}
            <li class="ui-list-row">
              <span class="truncate">{loadCase.name}</span>
              <span
                class="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
              >
                {loadCase.type}
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </CollapsibleBody>
</section>

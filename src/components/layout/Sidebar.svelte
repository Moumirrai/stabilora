<script lang="ts">
  import { Settings } from '@lucide/svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Separator } from '$lib/components/ui/separator';
  import { cn } from '$lib/utils.js';
  import { app } from '../../app/App';
  import { settingsDialog } from '../../app/settingsDialog.svelte';
  import type { SelectedEntity } from '../../inspector/types';
  import ProjectNameInput from '../ProjectNameInput.svelte';
  import LoadCasesSection from '../inspector/LoadCasesSection.svelte';
  import SelectionInspector from '../inspector/SelectionInspector.svelte';

  let {
    class: className,
    selection,
  }: { class?: string; selection: SelectedEntity[] } = $props();

  const selecting = $derived(selection.length > 0);

  let loadCasesOpen = $state(true);
  let loadCasesPinned = $state(false);
  let wasSelecting = false;

  $effect(() => {
    const nowSelecting = selecting;
    if (nowSelecting === wasSelecting) return;
    wasSelecting = nowSelecting;
    if (!loadCasesPinned) loadCasesOpen = !nowSelecting;
  });

  function toggleLoadCases() {
    loadCasesOpen = !loadCasesOpen;
    loadCasesPinned = loadCasesOpen;
  }
</script>

<div class={cn('flex h-full min-h-0 flex-col', className)}>
  <div class="px-3 pb-2 pt-3">
    <div class="flex flex-col gap-1">
      <span class="ui-eyebrow">Project</span>
      <div class="flex items-center gap-1">
        <ProjectNameInput
          class="ui-input min-w-0 flex-1 font-medium"
          disabled={!app.project}
          placeholder="No project open"
        />
        <Button
          variant="ghost"
          size="icon-sm"
          class="shrink-0"
          aria-label="Project settings"
          title="Project settings"
          disabled={!app.project}
          onclick={() => settingsDialog.show('project')}
        >
          <Settings class="size-3.5" />
        </Button>
      </div>
    </div>
  </div>
  <Separator />
  <div class="min-h-0 flex-1 overflow-y-auto">
    <div class="p-3 pb-2">
      <LoadCasesSection open={loadCasesOpen} ontoggle={toggleLoadCases} />
    </div>
    <Separator />
    {#key selecting}
      <div class="context-enter">
        {#if selecting}
          <SelectionInspector {selection} />
        {:else}
          <p class="ui-hint p-3">
            Select nodes or elements in the viewport to edit their properties
            here.
          </p>
        {/if}
      </div>
    {/key}
  </div>
</div>

<style>
  @keyframes context-in {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .context-enter {
    animation: context-in 160ms ease-out both;
  }

  @media (prefers-reduced-motion: reduce) {
    .context-enter {
      animation: none;
    }
  }
</style>

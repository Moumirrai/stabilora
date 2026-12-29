<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import { Kbd } from '$lib/components/ui/kbd';
  import { Table2 } from '@lucide/svelte';
  import { app } from '../app/App';
  import { commands } from '../app/commands';
  import { formatShortcut } from '../commands/shortcuts';

  let { bottomPanelOpen = $bindable(false) } = $props();

  let scene = $derived(app.scene);
  let toolbarTools = $derived(scene?.tools.all ?? []);
  let activeToolId = $derived(scene?.tools.activeToolId ?? null);

  function toolShortcut(tool: (typeof toolbarTools)[number]): string {
    const shortcut = commands.shortcuts(tool.commandId)[0];
    return shortcut ? formatShortcut(shortcut) : '';
  }
</script>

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
  <div class="mx-0.5 w-px self-stretch bg-border" aria-hidden="true"></div>
  <Tooltip.Root>
    <Tooltip.Trigger>
      {#snippet child({ props })}
        <Button
          {...props}
          variant={bottomPanelOpen ? 'highlight' : 'ghost'}
          size="icon"
          class="size-10 rounded-lg"
          aria-label="Toggle table panel"
          aria-pressed={bottomPanelOpen}
          onclick={() => (bottomPanelOpen = !bottomPanelOpen)}
        >
          <Table2 class="h-5 w-5" />
        </Button>
      {/snippet}
    </Tooltip.Trigger>
    <Tooltip.Content side="top" sideOffset={6}>
      Toggle table panel
    </Tooltip.Content>
  </Tooltip.Root>
</div>

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { fade } from 'svelte/transition';
  import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
  } from '$lib/components/ui/tabs/index.js';
  import StructuralEditor from '../components/StructuralEditor.svelte';
  import Menu from '../components/layout/Menu.svelte';
  import SidebarHost from '../components/layout/SidebarHost.svelte';
  import { SplitPane } from '@rich_harris/svelte-split-pane';
  import NodesTable from '../components/tables/NodesTable.svelte';
  import ReactionsTable from '../components/tables/ReactionsTable.svelte';
  import { commands } from '../app/commands';
  import { CommandId } from '../commands/commandIds';

  let showPanel = $state(false);
  let activeTab = $state('nodes');
  let sidebarHost = $state<SidebarHost | undefined>();

  const unregisterToggleSidebar = commands.register({
    id: CommandId.ViewToggleSidebar,
    title: 'Toggle Floating Sidebar',
    run: () => sidebarHost?.toggleSidebar(),
  });
  onDestroy(unregisterToggleSidebar);
</script>

<div class="h-screen flex flex-col">
  <div class="relative z-50 border-b bg-background md:block">
    <Menu />
  </div>

  <div
    class={[
      'relative flex-1 overflow-hidden min-h-0',
      showPanel && 'split-pane-handle',
    ]}
  >
    <SplitPane
      type="rows"
      id="main-vertical"
      min={showPanel ? '-50%' : '100%'}
      max={showPanel ? '-200px' : '100%'}
      pos={showPanel ? '-300px' : '100%'}
    >
      {#snippet a()}
        <div class="relative overflow-hidden min-w-0 min-h-0 h-full">
          <SidebarHost bind:this={sidebarHost}>
            <StructuralEditor bind:bottomPanelOpen={showPanel} />
          </SidebarHost>
        </div>
      {/snippet}

      {#snippet b()}
        {#if showPanel}
          <div
            class="border-t overflow-hidden h-full"
            out:fade={{ duration: 220 }}
          >
            <Tabs
              bind:value={activeTab}
              orientation="vertical"
              class="flex h-full flex-row gap-0"
            >
              <TabsList
                class="flex h-full w-44 shrink-0 flex-col items-stretch justify-start gap-0.5 rounded-none border-r border-border bg-background p-3"
              >
                <TabsTrigger
                  value="nodes"
                  class="h-6 w-full flex-none justify-start rounded-md border-0 px-2 text-left text-xs font-normal text-muted-foreground shadow-none hover:bg-muted/60 hover:text-foreground data-active:bg-muted data-active:font-medium data-active:text-foreground data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-muted"
                  >Nodes</TabsTrigger
                >
                <TabsTrigger
                  value="reactions"
                  class="h-6 w-full flex-none justify-start rounded-md border-0 px-2 text-left text-xs font-normal text-muted-foreground shadow-none hover:bg-muted/60 hover:text-foreground data-active:bg-muted data-active:font-medium data-active:text-foreground data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-muted"
                  >Reactions</TabsTrigger
                >
              </TabsList>
              <TabsContent value="nodes" class="min-h-0 h-full">
                <NodesTable />
              </TabsContent>
              <TabsContent value="reactions" class="min-h-0 h-full">
                <ReactionsTable />
              </TabsContent>
            </Tabs>
          </div>
        {/if}
      {/snippet}
    </SplitPane>
  </div>
</div>

<style>
  :global(.konva-container-wrapper) {
    width: 100%;
    height: 100%;
  }

  :global(svelte-split-pane[data-pane='main-vertical']) {
    transition: grid-template-rows 220ms cubic-bezier(0.2, 0, 0, 1);
  }

  :global(
    svelte-split-pane[data-pane='main-vertical']:has(
        + svelte-split-pane-mousecatcher
      )
  ) {
    transition: none;
  }
</style>

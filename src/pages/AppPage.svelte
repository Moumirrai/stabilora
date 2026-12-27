<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Button } from '$lib/components/ui/button/index.js';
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

  <div class="relative flex-1 overflow-hidden min-h-0">
    <SidebarHost bind:this={sidebarHost}>
      <SplitPane
        type="rows"
        id="main-vertical"
        min={showPanel ? '-50%' : '100%'}
        max={showPanel ? '-200px' : '100%'}
        pos={showPanel ? '-300px' : '100%'}
      >
        {#snippet a()}
          <div class="relative overflow-hidden min-w-0 min-h-0 h-full">
            <StructuralEditor />
            <Button
              variant={showPanel ? 'selected' : 'secondary'}
              onclick={() => (showPanel = !showPanel)}
              class="absolute bottom-0 right-0 m-2 text-sm"
            >
              {showPanel ? 'Hide' : 'Show'} Panel
            </Button>
          </div>
        {/snippet}

        {#snippet b()}
          {#if showPanel}
            <div class="border-t overflow-hidden h-full">
              <Tabs
                bind:value={activeTab}
                orientation="vertical"
                class="flex h-full flex-row gap-0"
              >
                <TabsList
                  class="shrink-0 justify-start gap-1 rounded-none bg-background p-1"
                >
                  <TabsTrigger
                    value="nodes"
                    class="border-0 shadow-none data-active:bg-muted data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-muted"
                    >Nodes</TabsTrigger
                  >
                  <TabsTrigger
                    value="reactions"
                    class="border-0 shadow-none data-active:bg-muted data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-muted"
                    >Reactions</TabsTrigger
                  >
                </TabsList>
                <TabsContent
                  value="nodes"
                  class="min-h-0 h-full border-l border-border"
                >
                  <NodesTable />
                </TabsContent>
                <TabsContent
                  value="reactions"
                  class="min-h-0 h-full border-l border-border"
                >
                  <ReactionsTable />
                </TabsContent>
              </Tabs>
            </div>
          {/if}
        {/snippet}
      </SplitPane>
    </SidebarHost>
  </div>
</div>

<style>
  :global(.konva-container-wrapper) {
    width: 100%;
    height: 100%;
  }
</style>

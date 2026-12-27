<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { NumericalInput } from '$lib/components/ui/numerical-input';
  import { cn } from '$lib/utils';
  import { app } from '../../app/App';
  import { settingsDialog } from '../../app/settingsDialog.svelte';
  import { config as appConfig } from '../../config/config.svelte';
  import type { UnitsConfig } from '../../config/config';
  import { displaySettings } from '../../config/displaySettings.svelte';
  import ProjectSettingsPanel from './ProjectSettingsPanel.svelte';
  import UnitFields from './UnitFields.svelte';

  const nav = $derived([
    { id: 'display' as const, label: 'Display' },
    { id: 'defaults' as const, label: 'Defaults' },
    ...(app.project ? [{ id: 'project' as const, label: 'Project' }] : []),
  ]);

  const appUnits = $derived(appConfig.app.newProjectUnits);
  const activeSection = $derived(
    settingsDialog.section === 'project' && !app.project
      ? 'display'
      : settingsDialog.section
  );

  function setAppUnit(key: keyof UnitsConfig, value: string) {
    appConfig.app.newProjectUnits = {
      ...appConfig.app.newProjectUnits,
      [key]: value,
    } as UnitsConfig;
  }

  function applyDisplay() {
    displaySettings.apply(app.scene);
  }
</script>

<Dialog.Root bind:open={settingsDialog.open}>
  <Dialog.Content
    class="flex h-[min(80vh,620px)] w-[min(92vw,860px)] flex-row gap-0 overflow-hidden p-0 sm:max-w-[860px]"
  >
    <aside class="flex w-44 shrink-0 flex-col border-r border-border p-3">
      <div class="px-2 pb-3 pt-1">
        <Dialog.Title>Settings</Dialog.Title>
      </div>
      <nav class="flex flex-col gap-0.5">
        {#each nav as item (item.id)}
          <button
            type="button"
            class={cn(
              'h-6 rounded-md px-2 text-left text-xs transition-colors',
              activeSection === item.id
                ? 'bg-muted font-medium text-foreground'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            )}
            onclick={() => (settingsDialog.section = item.id)}
          >
            {item.label}
          </button>
        {/each}
      </nav>
    </aside>

    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
      <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {#if activeSection === 'display'}
          <div class="space-y-5">
            <section class="space-y-2">
              <h3 class="ui-eyebrow">Visibility</h3>
              <div class="grid grid-cols-2 gap-3">
                <label class="ui-check-row">
                  <span>Node labels</span>
                  <Checkbox
                    checked={displaySettings.nodeLabelsVisible}
                    onCheckedChange={(checked) => {
                      displaySettings.nodeLabelsVisible = checked === true;
                      applyDisplay();
                    }}
                  />
                </label>
                <label class="ui-check-row">
                  <span>Reactions</span>
                  <Checkbox
                    checked={displaySettings.reactionsVisible}
                    onCheckedChange={(checked) => {
                      displaySettings.reactionsVisible = checked === true;
                      applyDisplay();
                    }}
                  />
                </label>
              </div>
            </section>

            <section class="space-y-2">
              <h3 class="ui-eyebrow">Sizes</h3>
              <div class="grid grid-cols-2 gap-3">
                <div class="ui-field">
                  <span class="ui-label">Node label size</span>
                  <NumericalInput
                    value={displaySettings.nodeLabelSize}
                    min={6}
                    max={48}
                    step={1}
                    precision={0}
                    suffix=" px"
                    onchange={(value) => {
                      displaySettings.nodeLabelSize = value;
                      applyDisplay();
                    }}
                  />
                </div>
                <div class="ui-field">
                  <span class="ui-label">Reaction label size</span>
                  <NumericalInput
                    value={displaySettings.reactionLabelSize}
                    min={6}
                    max={48}
                    step={1}
                    precision={0}
                    suffix=" px"
                    onchange={(value) => {
                      displaySettings.reactionLabelSize = value;
                      applyDisplay();
                    }}
                  />
                </div>
                <div class="ui-field">
                  <span class="ui-label">Reaction size</span>
                  <NumericalInput
                    value={displaySettings.reactionSize}
                    min={16}
                    max={60}
                    step={1}
                    precision={0}
                    suffix=" px"
                    onchange={(value) => {
                      displaySettings.reactionSize = value;
                      applyDisplay();
                    }}
                  />
                </div>
                <div class="ui-field">
                  <span class="ui-label">Support size</span>
                  <NumericalInput
                    value={displaySettings.supportSize}
                    min={20}
                    max={60}
                    step={1}
                    precision={0}
                    suffix=" px"
                    onchange={(value) => {
                      displaySettings.supportSize = value;
                      applyDisplay();
                    }}
                  />
                </div>
              </div>
            </section>

            <section class="space-y-2">
              <h3 class="ui-eyebrow">Numbers</h3>
              <div class="grid grid-cols-2 gap-3">
                <div class="ui-field">
                  <span class="ui-label">Decimal precision</span>
                  <NumericalInput
                    value={appConfig.app.precision}
                    min={0}
                    max={10}
                    step={1}
                    precision={0}
                    onchange={(value) =>
                      (appConfig.app.precision = Math.round(value))}
                  />
                </div>
              </div>
            </section>
          </div>
        {:else if activeSection === 'project'}
          <ProjectSettingsPanel />
        {:else if activeSection === 'defaults'}
          <div class="space-y-5">
            <section class="space-y-2">
              <h3 class="ui-eyebrow">Units for new projects</h3>
              <UnitFields units={appUnits} onchange={setAppUnit} />
            </section>
          </div>
        {/if}
      </div>
    </div>
  </Dialog.Content>
</Dialog.Root>

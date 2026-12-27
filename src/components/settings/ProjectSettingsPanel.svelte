<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { toast } from 'svelte-sonner';
  import { app } from '../../app/App';
  import { config } from '../../config/config.svelte';
  import { unitsEqual, type UnitsConfig } from '../../config/config';
  import ProjectNameInput from '../ProjectNameInput.svelte';
  import UnitFields from './UnitFields.svelte';

  const projectUnits = $derived(app.project?.config.units);
  const defaultUnits = $derived(config.app.newProjectUnits);
  const matchesDefaults = $derived(
    projectUnits ? unitsEqual(projectUnits, defaultUnits) : false
  );
  const defaultUnitsSummary = $derived(Object.values(defaultUnits).join(' · '));

  function setProjectUnit(key: keyof UnitsConfig, value: string) {
    const project = app.project;
    if (!project) return;
    project.setUnits({
      ...project.config.units,
      [key]: value,
    } as UnitsConfig);
  }

  function saveAsDefaults() {
    const project = app.project;
    if (!project || matchesDefaults) return;
    config.app.newProjectUnits = { ...project.config.units };
    toast.success('Saved as defaults for new projects');
  }
</script>

<div class="space-y-5">
  <section class="space-y-2">
    <h3 class="ui-eyebrow">Details</h3>
    <label class="ui-field">
      <span class="ui-label">Name</span>
      <ProjectNameInput class="ui-input" />
    </label>
  </section>

  <section class="space-y-2">
    <h3 class="ui-eyebrow">Units</h3>
    {#if projectUnits}
      <UnitFields units={projectUnits} onchange={setProjectUnit} />
    {/if}
    <div class="space-y-2 pt-1">
      <p class="ui-hint">
        {#if matchesDefaults}
          These units match the defaults for new projects.
        {:else}
          These units apply only to this project. New projects use
          <span class="tabular-nums">{defaultUnitsSummary}</span>.
        {/if}
      </p>
      <Button
        variant="secondary"
        disabled={matchesDefaults}
        onclick={saveAsDefaults}
      >
        Save as defaults for new projects
      </Button>
    </div>
  </section>
</div>

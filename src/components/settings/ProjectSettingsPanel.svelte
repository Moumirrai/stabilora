<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { NumericalInput } from '$lib/components/ui/numerical-input';
  import { app } from '../../app/App';
  import { config } from '../../config/config.svelte';
  import { unitsEqual, type UnitsConfig } from '../../config/config';
  import ProjectNameInput from '../ProjectNameInput.svelte';
  import UnitFields from './UnitFields.svelte';

  const projectUnits = $derived(app.project?.config.units);
  const projectPrecision = $derived(app.project?.config.precision);
  const defaultUnits = $derived(config.app.newProjectUnits);
  const defaultPrecision = $derived(config.app.precision);
  const matchesDefaults = $derived(
    projectUnits && projectPrecision !== undefined
      ? unitsEqual(projectUnits, defaultUnits) &&
          projectPrecision === defaultPrecision
      : false
  );
  const defaultsSummary = $derived(
    `${Object.values(defaultUnits).join(' · ')} · ${defaultPrecision} dp`
  );

  function setProjectUnit(key: keyof UnitsConfig, value: string) {
    const project = app.project;
    if (!project) return;
    project.setUnits({
      ...project.config.units,
      [key]: value,
    } as UnitsConfig);
  }

  function setProjectPrecision(value: number) {
    app.project?.setPrecision(value);
  }

  function saveAsDefaults() {
    const project = app.project;
    if (!project || matchesDefaults) return;
    config.app.newProjectUnits = { ...project.config.units };
    config.app.precision = project.config.precision;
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
  </section>

  <section class="space-y-2">
    <h3 class="ui-eyebrow">Numbers</h3>
    <div class="ui-field max-w-40">
      <span class="ui-label">Decimal precision</span>
      <NumericalInput
        value={projectPrecision ?? defaultPrecision}
        min={0}
        max={10}
        step={1}
        precision={0}
        onchange={setProjectPrecision}
      />
    </div>
  </section>

  <section class="space-y-2">
    <div class="space-y-2 pt-1">
      <p class="ui-hint">
        {#if matchesDefaults}
          These units and precision match the defaults for new projects.
        {:else}
          These units and precision apply only to this project. New projects
          use <span class="tabular-nums">{defaultsSummary}</span>.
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

<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { ButtonGroup } from '$lib/components/ui/button-group';
  import { cn } from '$lib/utils';
  import type { UnitsConfig } from '../../config/config';
  import {
    ANGLE_UNITS,
    FORCE_UNITS,
    LENGTH_UNITS,
    MOMENT_UNITS,
    PRESSURE_UNITS,
  } from '../../units/units';

  let {
    units,
    onchange,
    class: className = 'grid-cols-2',
  }: {
    units: UnitsConfig;
    onchange: (key: keyof UnitsConfig, value: string) => void;
    class?: string;
  } = $props();

  const fields: { key: keyof UnitsConfig; label: string; options: string[] }[] =
    [
      { key: 'length', label: 'Length', options: Object.keys(LENGTH_UNITS) },
      { key: 'force', label: 'Force', options: Object.keys(FORCE_UNITS) },
      { key: 'moment', label: 'Moment', options: Object.keys(MOMENT_UNITS) },
      {
        key: 'pressure',
        label: 'Pressure',
        options: Object.keys(PRESSURE_UNITS),
      },
      {
        key: 'angle',
        label: 'Angle',
        options: Object.keys(ANGLE_UNITS),
      },
    ];
</script>

<div class={cn('grid gap-x-4 gap-y-3', className)}>
  {#each fields as field (field.key)}
    <div class="flex flex-col gap-1">
      <span class="ui-label">{field.label}</span>
      <ButtonGroup class="w-full">
        {#each field.options as option (option)}
          {@const active = units[field.key] === option}
          <Button
            variant={active ? 'selected' : 'secondary'}
            class="min-w-0 flex-1 px-1 tabular-nums"
            aria-pressed={active}
            onclick={() => onchange(field.key, option)}
          >
            {option}
          </Button>
        {/each}
      </ButtonGroup>
    </div>
  {/each}
</div>

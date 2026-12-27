<script lang="ts">
  import type { PropertyState } from '../../inspector/types';
  import { formatDisplay, unitLabel } from './propertyFormatting';

  let { property }: { property: PropertyState } = $props();

  const descriptor = $derived(property.descriptor);
  const displayText = $derived(formatDisplay(property.value, descriptor));
  const unit = $derived(unitLabel(descriptor));
</script>

<div class="ui-field">
  <span class="ui-label" title={descriptor.label}>{descriptor.label}</span>
  <div
    class="flex h-6 items-center justify-between gap-1 text-xs tabular-nums"
    title={property.mixed ? 'Values differ' : displayText}
  >
    <span
      class={['truncate', property.mixed && 'italic text-muted-foreground']}
    >
      {property.mixed ? 'Mixed' : displayText}
    </span>
    {#if unit}
      <span class="ui-affix">
        {unit}
      </span>
    {/if}
  </div>
</div>

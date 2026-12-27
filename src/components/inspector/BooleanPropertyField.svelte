<script lang="ts">
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { app } from '../../app/App';
  import { setPropertyValue } from '../../inspector/apply';
  import type { PropertyState } from '../../inspector/types';

  let { property }: { property: PropertyState } = $props();

  const descriptor = $derived(property.descriptor);

  function commit(checked: boolean) {
    const scene = app.scene;
    if (!scene) return;
    setPropertyValue(scene, property, checked);
  }
</script>

<div class="ui-field">
  <span class="ui-label" title={descriptor.label}>{descriptor.label}</span>
  <label class="ui-check-row">
    <span class={property.mixed ? 'italic text-muted-foreground' : ''}>
      {property.mixed ? 'Mixed' : property.value === true ? 'Yes' : 'No'}
    </span>
    <Checkbox
      checked={!property.mixed && property.value === true}
      indeterminate={property.mixed}
      onCheckedChange={(checked) => commit(checked === true)}
    />
  </label>
</div>

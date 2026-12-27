<script lang="ts">
  import { X } from '@lucide/svelte';
  import { app } from '../../app/App';
  import { buildSelectionSummary } from '../../inspector/selection';
  import type {
    EntityKind,
    PropertyState,
    SelectedEntity,
  } from '../../inspector/types';
  import PropertyField from './PropertyField.svelte';
  import ConstraintsSection from './ConstraintsSection.svelte';
  import { propertyIdentity } from './propertyFormatting';

  let { selection }: { selection: SelectedEntity[] } = $props();

  type PropertyRow =
    | { key: string; kind: 'field'; property: PropertyState }
    | { key: string; kind: 'numbers'; properties: PropertyState[] };

  function propertyRows(properties: readonly PropertyState[]): PropertyRow[] {
    const rows: PropertyRow[] = [];
    let numbers: PropertyState[] = [];

    function flushNumbers() {
      for (let index = 0; index < numbers.length; index += 2) {
        const pair = numbers.slice(index, index + 2);
        rows.push({
          key: pair.map(propertyIdentity).join('|'),
          kind: 'numbers',
          properties: pair,
        });
      }
      numbers = [];
    }

    for (const property of properties) {
      if (property.descriptor.kind === 'number') {
        numbers.push(property);
      } else {
        flushNumbers();
        rows.push({
          key: propertyIdentity(property),
          kind: 'field',
          property,
        });
      }
    }
    flushNumbers();
    return rows;
  }

  const summary = $derived.by(() => {
    const scene = app.scene;
    return scene ? buildSelectionSummary(selection, scene.model) : null;
  });

  function removeGroup(kind: EntityKind) {
    const scene = app.scene;
    if (!scene) return;
    const remaining = selection.filter((item) => item.kind !== kind);
    scene.selection.replaceSelection(remaining.map((item) => item.entity));
  }
</script>

{#if summary}
  <div class="space-y-4 p-3">
    <div class="space-y-2">
      <h2 class="ui-title truncate">
        {summary.title}
      </h2>

      {#if summary.groups.length > 1}
        <div class="flex flex-wrap gap-1.5">
          {#each summary.groups as group (group.kind)}
            <button
              type="button"
              class="group inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title={`Remove ${group.plural.toLowerCase()} from selection`}
              onclick={() => removeGroup(group.kind)}
            >
              {group.count}
              {group.count === 1 ? group.label : group.plural}
              <X class="size-3 opacity-50 group-hover:opacity-100" />
            </button>
          {/each}
        </div>
      {/if}
    </div>

    {#if summary.sections.length === 0}
      <p class="ui-hint">
        No shared editable properties. Use the type chips above to narrow the
        selection.
      </p>
    {/if}

    {#each summary.sections as section (section.title)}
      <section class="space-y-2">
        <h3 class="ui-eyebrow">
          {section.title}
        </h3>
        {#if section.title === 'Constraints'}
          <ConstraintsSection properties={section.properties} />
        {:else}
          <div class="space-y-3">
            {#each propertyRows(section.properties) as row (row.key)}
              {#if row.kind === 'numbers'}
                <div
                  class={`grid gap-2 ${row.properties.length > 1 ? 'grid-cols-2' : ''}`}
                >
                  {#each row.properties as property (propertyIdentity(property))}
                    <PropertyField {property} compact />
                  {/each}
                </div>
              {:else}
                <PropertyField property={row.property} />
              {/if}
            {/each}
          </div>
        {/if}
      </section>
    {/each}
  </div>
{/if}

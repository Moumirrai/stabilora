<script lang="ts">
  import type { Component } from 'svelte';
  import type { PropertyKind, PropertyState } from '../../inspector/types';
  import BooleanPropertyField from './BooleanPropertyField.svelte';
  import NumberPropertyField from './NumberPropertyField.svelte';
  import ReadonlyPropertyField from './ReadonlyPropertyField.svelte';
  import TextPropertyField from './TextPropertyField.svelte';

  let {
    property,
    compact = false,
  }: { property: PropertyState; compact?: boolean } = $props();

  const editors: Record<
    PropertyKind,
    Component<{ property: PropertyState; compact?: boolean }>
  > = {
    text: TextPropertyField,
    number: NumberPropertyField,
    boolean: BooleanPropertyField,
  };

  const Editor = $derived(editors[property.descriptor.kind]);
</script>

{#if property.descriptor.set}
  <Editor {property} {compact} />
{:else}
  <ReadonlyPropertyField {property} />
{/if}

<script lang="ts">
  import { app } from '../../app/App';
  import { setPropertyValue } from '../../inspector/apply';
  import type { PropertyState } from '../../inspector/types';
  import { formatEdit, unitLabel } from './propertyFormatting';

  let { property }: { property: PropertyState } = $props();

  const descriptor = $derived(property.descriptor);
  const unit = $derived(unitLabel(descriptor));
  const editText = $derived(formatEdit(property.value, descriptor));

  let focused = $state(false);
  let draft = $state('');
  let baseline = $state('');
  let inputRef: HTMLInputElement | undefined = $state();

  $effect(() => {
    if (focused) return;
    draft = property.mixed ? '' : editText;
    baseline = property.mixed ? '' : editText;
  });

  function handleFocus() {
    focused = true;
    draft = property.mixed ? '' : editText;
    baseline = property.mixed ? '' : editText;
    requestAnimationFrame(() => inputRef?.select());
  }

  function submit(): boolean {
    const scene = app.scene;
    if (!scene || !descriptor.set || draft === baseline) return false;
    const next = draft.trim();
    if (property.mixed && next === '') return false;
    const changed = setPropertyValue(scene, property, next);
    if (changed) baseline = draft;
    return changed;
  }

  function handleBlur() {
    submit();
    focused = false;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      (event.currentTarget as HTMLInputElement).blur();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      draft = baseline;
      (event.currentTarget as HTMLInputElement).blur();
    }
  }
</script>

<div class="ui-field">
  <span class="ui-label" title={descriptor.label}>{descriptor.label}</span>
  <div class="ui-input-shell">
    <input
      bind:this={inputRef}
      bind:value={draft}
      class="w-full min-w-0 flex-1 bg-transparent text-sm tabular-nums outline-none placeholder:italic placeholder:text-muted-foreground"
      placeholder={property.mixed ? 'Mixed' : ''}
      title={property.mixed ? 'Values differ — type to set all' : undefined}
      spellcheck="false"
      onfocus={handleFocus}
      onblur={handleBlur}
      onkeydown={handleKeydown}
    />
    {#if unit}
      <span class="ui-affix">
        {unit}
      </span>
    {/if}
  </div>
</div>

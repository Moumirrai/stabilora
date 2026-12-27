<script lang="ts">
  import { untrack } from 'svelte';
  import { Crosshair } from '@lucide/svelte';
  import { cn } from '$lib/utils';
  import { app } from '../../app/App';
  import { setPropertyValue } from '../../inspector/apply';
  import type { PropertyState } from '../../inspector/types';

  let {
    property,
    ariaLabel = 'Master node',
    picking = false,
    cyclic = false,
    onpick,
  }: {
    property: PropertyState;
    ariaLabel?: string;
    picking?: boolean;
    cyclic?: boolean;
    onpick?: () => void;
  } = $props();

  const initialValue = untrack(() =>
    property.mixed ? '' : String(property.value ?? '')
  );
  let focused = $state(false);
  let draft = $state(initialValue);
  let baseline = $state(initialValue);

  const displayValue = $derived(
    property.mixed ? '' : String(property.value ?? '')
  );

  $effect(() => {
    if (focused) return;
    draft = displayValue;
    baseline = displayValue;
  });

  function commit() {
    const scene = app.scene;
    if (!scene || !property.descriptor.set) return;
    const next = draft.trim();
    if (property.mixed && next === '') return;
    if (!property.mixed && next === baseline) return;
    const changed = setPropertyValue(scene, property, next);
    if (!changed) {
      draft = displayValue;
      baseline = displayValue;
    } else {
      baseline = next;
    }
  }

  function handleFocus() {
    focused = true;
    draft = displayValue;
    baseline = displayValue;
  }

  function handleBlur() {
    commit();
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

<div class="flex h-full min-w-0 flex-1 items-center">
  <input
    class="h-full min-w-0 flex-1 bg-transparent px-1 text-right text-sm font-medium text-foreground tabular-nums outline-none placeholder:italic placeholder:text-muted-foreground focus:bg-background/30"
    bind:value={draft}
    placeholder={property.mixed ? 'Mixed' : 'Pick node'}
    aria-label={ariaLabel}
    title={property.mixed ? 'Master nodes differ' : 'Master node name or id'}
    spellcheck="false"
    onfocus={handleFocus}
    onblur={handleBlur}
    onkeydown={handleKeydown}
  />
  <button
    type="button"
    class={cn(
      'flex h-full w-6 shrink-0 items-center justify-center rounded-none text-muted-foreground transition-colors outline-none hover:bg-muted/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30',
      picking &&
        'bg-neutral-600 text-white hover:bg-neutral-500 hover:text-white',
      cyclic && !picking && 'text-warning hover:text-warning'
    )}
    aria-label={`Pick master node for ${ariaLabel}`}
    aria-pressed={picking}
    title="Pick master node in the viewport"
    onclick={onpick}
  >
    <Crosshair class="size-3.5" />
  </button>
</div>

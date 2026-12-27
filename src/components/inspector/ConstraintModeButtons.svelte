<script lang="ts">
  import { Activity, CircleDashed, Link, Lock } from '@lucide/svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import { cn } from '$lib/utils';
  import type { ConstraintMode } from '../../inspector/adapters';

  let {
    active,
    label,
    disabled = false,
    onselect,
  }: {
    active: ConstraintMode | null;
    label: string;
    disabled?: boolean;
    onselect: (mode: ConstraintMode) => void;
  } = $props();

  const MODES = [
    { id: 'free', title: 'Free', Icon: CircleDashed },
    { id: 'fixed', title: 'Fixed (Dirichlet)', Icon: Lock },
    { id: 'spring', title: 'Spring support', Icon: Activity },
    { id: 'link', title: 'Link (dependent DOF)', Icon: Link },
  ] as const;
</script>

<div class="flex items-stretch">
  {#each MODES as mode (mode.id)}
    {@const isActive = active === mode.id}
    <Button
      variant={isActive ? 'selected' : 'ghost'}
      size="icon-xs"
      class={cn(
        'h-full w-6 rounded-none border-0 px-0 focus-visible:ring-0',
        isActive ? 'relative z-10' : 'text-muted-foreground'
      )}
      aria-pressed={isActive}
      aria-label={`${label}: ${mode.title}`}
      title={isActive && mode.id !== 'free'
        ? `${label} · ${mode.title} (click to clear)`
        : `${label} · ${mode.title}`}
      {disabled}
      onclick={() =>
        onselect(isActive && mode.id !== 'free' ? 'free' : mode.id)}
    >
      <mode.Icon class="size-3.5" />
    </Button>
  {/each}
</div>

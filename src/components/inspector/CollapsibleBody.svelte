<script lang="ts">
  import type { Snippet } from 'svelte';

  let { open, id, children }: { open: boolean; id: string; children: Snippet } =
    $props();
</script>

<div
  {id}
  class="collapsible-body"
  class:open
  aria-hidden={!open}
  inert={open ? undefined : true}
>
  <div>
    {@render children()}
  </div>
</div>

<style>
  .collapsible-body {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
    transition:
      grid-template-rows 200ms ease-out,
      opacity 160ms ease-out;
  }

  .collapsible-body.open {
    grid-template-rows: 1fr;
    opacity: 1;
  }

  .collapsible-body > div {
    min-height: 0;
    overflow: hidden;
  }

  @media (prefers-reduced-motion: reduce) {
    .collapsible-body {
      transition: none;
    }
  }
</style>

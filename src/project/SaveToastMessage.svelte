<script lang="ts">
  let { prefix, filename }: { prefix: string; filename: string } = $props();
</script>

{prefix}
<code
  class="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
  >{filename}</code
>

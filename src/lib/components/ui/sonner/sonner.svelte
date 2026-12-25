<script lang="ts">
  import { mode } from 'mode-watcher';
  import {
    Toaster as Sonner,
    type ToasterProps as SonnerProps,
  } from 'svelte-sonner';
  import Loader2Icon from '@lucide/svelte/icons/loader-2';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import OctagonXIcon from '@lucide/svelte/icons/octagon-x';
  import InfoIcon from '@lucide/svelte/icons/info';
  import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
  import { cn } from '$lib/utils.js';

  let { class: className, style, ...restProps }: SonnerProps = $props();
</script>

<Sonner
  theme={mode.current}
  class={cn('toaster group', className)}
  style={`--normal-bg: var(--color-popover); --normal-text: var(--color-popover-foreground); --normal-border: var(--color-border); ${style ?? ''}`}
  toastOptions={{
    classes: {
      toast: 'cn-toast',
    },
    style: 'padding: 10px 12px;',
  }}
  {...restProps}
>
  {#snippet loadingIcon()}
    <Loader2Icon class="size-4 animate-spin text-white" />
  {/snippet}
  {#snippet successIcon()}
    <CircleCheckIcon class="size-4 text-white" />
  {/snippet}
  {#snippet errorIcon()}
    <OctagonXIcon class="size-4 text-[#f87171]" />
  {/snippet}
  {#snippet infoIcon()}
    <InfoIcon class="size-4" />
  {/snippet}
  {#snippet warningIcon()}
    <TriangleAlertIcon class="size-4 text-[#ffcc00]" />
  {/snippet}
</Sonner>

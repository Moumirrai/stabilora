<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tick } from 'svelte';
  import Button from '$lib/components/ui/button/button.svelte';
  import Maximize2Icon from '@lucide/svelte/icons/maximize-2';
  import { cn } from '$lib/utils.js';
  import { SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from '../../config/config';
  import { config } from '../../config/config.svelte';
  import Sidebar from './Sidebar.svelte';

  let { children }: { children: Snippet } = $props();

  const SIDEBAR_UNDOCK_ANCHOR = 40;

  const KEYBOARD_RESIZE_STEP = 16;
  const KEYBOARD_RESIZE_STEP_LARGE = 50;

  type SidebarMode = 'docked' | 'floating' | 'hidden';

  function clampSidebarWidth(value: number): number {
    return Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, value));
  }

  let mode = $state<SidebarMode>(
    config.app.sidebar.docked ? 'docked' : 'hidden'
  );
  let sidebarWidth = $state(clampSidebarWidth(config.app.sidebar.width));
  let floatingHovering = $state(false);
  let floatingPressed = $state(false);
  let sidebarResizing = $state(false);
  let keyboardResizing = $state(false);
  let dragAnimatedMargin = $state(false);
  let sidebarRef = $state<HTMLDivElement | undefined>();
  let resizerRef = $state<HTMLDivElement | undefined>();
  let pendingRestoreWidth = $state<number | undefined>();
  let keyboardResizeTimer: number | undefined;

  const isDocked = $derived(mode === 'docked');
  const isFloating = $derived(mode === 'floating');
  const isHidden = $derived(mode === 'hidden');

  $effect(() => {
    if (sidebarResizing) return;
    config.app.sidebar.docked = mode === 'docked';
    config.app.sidebar.width = pendingRestoreWidth ?? sidebarWidth;
  });

  function blurSidebarFocus() {
    if (sidebarRef?.contains(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
    }
  }

  function stopKeyboardResize() {
    if (keyboardResizeTimer !== undefined) {
      window.clearTimeout(keyboardResizeTimer);
      keyboardResizeTimer = undefined;
    }
    keyboardResizing = false;
  }

  function setSidebarWidthFromKeyboard(value: number) {
    sidebarWidth = clampSidebarWidth(value);
    keyboardResizing = true;
    if (keyboardResizeTimer !== undefined) {
      window.clearTimeout(keyboardResizeTimer);
    }
    keyboardResizeTimer = window.setTimeout(() => {
      keyboardResizeTimer = undefined;
      keyboardResizing = false;
    }, 180);
  }

  function flushPendingWidthRestore() {
    if (pendingRestoreWidth !== undefined) {
      sidebarWidth = pendingRestoreWidth;
      pendingRestoreWidth = undefined;
    }
  }

  function startSidebarResize(event: PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    flushPendingWidthRestore();
    stopKeyboardResize();

    const startX = event.clientX;
    const startWidth = sidebarWidth;
    const startedDocked = isDocked;
    let previewingUndock = false;

    sidebarResizing = true;
    dragAnimatedMargin = false;

    const onMove = (moveEvent: PointerEvent) => {
      const rawWidth = startWidth + (startX - moveEvent.clientX);

      if (startedDocked) {
        if (rawWidth < SIDEBAR_UNDOCK_ANCHOR) {
          if (!previewingUndock) {
            previewingUndock = true;
            dragAnimatedMargin = true;
            sidebarWidth = SIDEBAR_MIN_WIDTH;
            blurSidebarFocus();
            mode = 'hidden';
            floatingHovering = false;
          }
          return;
        }

        if (previewingUndock) {
          previewingUndock = false;
          dragAnimatedMargin = true;
          mode = 'docked';
        }

        if (rawWidth > SIDEBAR_MIN_WIDTH) dragAnimatedMargin = false;

        sidebarWidth = clampSidebarWidth(rawWidth);
        return;
      }

      sidebarWidth = clampSidebarWidth(rawWidth);
    };

    const onUp = () => {
      if (previewingUndock) {
        pendingRestoreWidth = clampSidebarWidth(startWidth);
      }

      sidebarResizing = false;
      dragAnimatedMargin = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function handleFloatingEnter() {
    floatingHovering = true;
    mode = 'floating';
  }

  function openFloatingFromHotEdge() {
    if (sidebarResizing) return;
    flushPendingWidthRestore();
    mode = 'floating';
  }

  function hasEditableFocus(): boolean {
    const el = document.activeElement;
    return (
      !!sidebarRef?.contains(el) &&
      el instanceof HTMLElement &&
      el.matches(
        'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]), textarea, select, [contenteditable="true"]'
      )
    );
  }

  function closeFloatingSidebar() {
    if (mode === 'floating') mode = 'hidden';
  }

  function handleFloatingLeave() {
    floatingHovering = false;
    if (!floatingPressed && !sidebarResizing && !hasEditableFocus()) {
      closeFloatingSidebar();
    }
  }

  function handleFloatingFocusOut() {
    window.setTimeout(() => {
      if (mode !== 'floating') return;
      if (
        floatingHovering ||
        floatingPressed ||
        sidebarResizing ||
        sidebarRef?.contains(document.activeElement)
      ) {
        return;
      }
      mode = 'hidden';
    }, 0);
  }

  function handleFloatingPointerDown() {
    if (floatingPressed) return;
    floatingPressed = true;
    window.addEventListener(
      'pointerup',
      () => {
        floatingPressed = false;
        if (!floatingHovering && !sidebarResizing && !hasEditableFocus()) {
          closeFloatingSidebar();
        }
      },
      { once: true }
    );
  }

  function hideSidebar() {
    stopKeyboardResize();
    blurSidebarFocus();
    mode = 'hidden';
    floatingHovering = false;
  }

  function dockSidebar() {
    stopKeyboardResize();
    flushPendingWidthRestore();
    const hadFocus = sidebarRef?.contains(document.activeElement) ?? false;
    mode = 'docked';
    floatingHovering = false;
    if (hadFocus) {
      void tick().then(() => resizerRef?.focus());
    }
  }

  export function toggleSidebar() {
    if (isDocked) hideSidebar();
    else dockSidebar();
  }

  function handleResizerKeyDown(event: KeyboardEvent) {
    const step = event.shiftKey
      ? KEYBOARD_RESIZE_STEP_LARGE
      : KEYBOARD_RESIZE_STEP;

    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        setSidebarWidthFromKeyboard(sidebarWidth + step);
        break;
      case 'ArrowRight':
        event.preventDefault();
        if (isDocked && sidebarWidth <= SIDEBAR_MIN_WIDTH) {
          hideSidebar();
        } else {
          setSidebarWidthFromKeyboard(sidebarWidth - step);
        }
        break;
      case 'Home':
        event.preventDefault();
        setSidebarWidthFromKeyboard(SIDEBAR_MIN_WIDTH);
        break;
      case 'End':
        event.preventDefault();
        setSidebarWidthFromKeyboard(SIDEBAR_MAX_WIDTH);
        break;
    }
  }

  function handleWindowKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || mode !== 'floating') return;
    blurSidebarFocus();
    mode = 'hidden';
    floatingHovering = false;
  }
</script>

<svelte:window onkeydown={handleWindowKeyDown} />

<div class="relative h-full min-h-0">
  <div
    class={cn(
      'relative h-full min-w-0 min-h-0 overflow-hidden',
      ((!sidebarResizing && !keyboardResizing) || dragAnimatedMargin) &&
        'transition-[margin-right] duration-200 ease-out'
    )}
    style="margin-right: {isDocked ? `${sidebarWidth}px` : '0px'}"
  >
    {@render children()}
  </div>

  {#if !isDocked}
    <div
      class="absolute inset-y-0 right-0 z-20 w-1.5"
      aria-hidden="true"
      onpointerenter={openFloatingFromHotEdge}
    ></div>
  {/if}

  <div
    bind:this={sidebarRef}
    id="sidebar"
    role="complementary"
    aria-label="Sidebar"
    aria-hidden={isHidden}
    inert={isHidden}
    class={cn(
      'absolute inset-y-0 right-0 z-30 flex transition-transform duration-200 ease-out',
      !isDocked && 'pl-3',
      isHidden && 'pointer-events-none translate-x-full'
    )}
    onpointerenter={isDocked ? undefined : handleFloatingEnter}
    onpointerleave={isDocked ? undefined : handleFloatingLeave}
    onfocusout={isDocked ? undefined : handleFloatingFocusOut}
    onpointerdown={isFloating ? handleFloatingPointerDown : undefined}
  >
    <div
      class={cn(
        'relative my-2 mr-2 flex overflow-hidden rounded-lg border border-border bg-background shadow-lg transition-[margin,border-radius,border-color,box-shadow] duration-200 ease-out',
        isDocked &&
          'my-0 mr-0 rounded-none border-y-transparent border-r-transparent shadow-none'
      )}
      style="width: {sidebarWidth}px"
    >
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div
        bind:this={resizerRef}
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        aria-controls="sidebar"
        aria-valuemin={SIDEBAR_MIN_WIDTH}
        aria-valuemax={SIDEBAR_MAX_WIDTH}
        aria-valuenow={Math.round(sidebarWidth)}
        aria-valuetext={`${Math.round(sidebarWidth)} pixels`}
        title="Drag to resize · Double-click to toggle sidebar"
        class={cn(
          'sidebar-resizer absolute inset-y-0 left-0 z-10 w-2 cursor-ew-resize touch-none focus-visible:outline-none',
          sidebarResizing && 'resizing'
        )}
        onpointerdown={startSidebarResize}
        onkeydown={handleResizerKeyDown}
        ondblclick={toggleSidebar}
      ></div>
      <Sidebar class="w-full h-full overflow-y-auto" />
      {#if !isDocked}
        <Button
          variant="outline"
          size="icon-xs"
          onclick={dockSidebar}
          aria-label="Dock sidebar"
          title="Dock sidebar"
          class="absolute bottom-2 left-2 z-20 rounded-md shadow-sm"
        >
          <Maximize2Icon />
        </Button>
      {/if}
    </div>
  </div>
</div>

<style>
  .sidebar-resizer::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 0.25rem;
    background: var(--border);
    opacity: 0;
    transition: opacity 200ms ease;
  }

  .sidebar-resizer:hover::after {
    opacity: 1;
    transition-delay: 400ms;
  }

  .sidebar-resizer.resizing::after,
  .sidebar-resizer:focus-visible::after {
    opacity: 1;
    transition: none;
  }
</style>

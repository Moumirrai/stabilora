<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { toast } from 'svelte-sonner';
  import {
    buildCopyText,
    clampIndex,
    edgeScrollDelta,
    isInRange,
    normalizeRange,
    rowFromPointerY,
    stepCell,
    type CellRange,
  } from './selection';

  export interface TableColumn {
    label: string;
    width?: string;
    align?: 'left' | 'right';
    get: (index: number) => string;
    /** Custom copy text; falls back to display text. */
    copy?: (index: number) => string;
  }

  export type { CellRange };

  export interface CellEditing {
    key: string;
    j: number;
  }

  export interface VirtualTableHandle {
    scrollToIndex: (index: number) => void;
    focusCell: (index: number, col: number) => void;
    setSelection: (index: number, col: number) => void;
    clearSelection: () => void;
    getSelectedRange: () => CellRange | null;
    selectAll: () => void;
    selectColumn: (j: number) => void;
  }

  const MIN_COL_WIDTH = 70;

  let {
    total,
    version,
    rowHeight = 24,
    headerHeight = 24,
    overscan = 10,
    columns,
    getKey,
    editing = null,
    selectedKeys = null,
    oncellclick,
    oncelledit,
    ondblclickcell,
    onselection,
    editor,
    onscroll,
  }: {
    total: number;
    /** Bump when cell text may have changed without structural change. */
    version: number;
    rowHeight?: number;
    headerHeight?: number;
    overscan?: number;
    columns: TableColumn[];
    getKey: (index: number) => string;
    editing?: CellEditing | null;
    /** Externally selected row keys (e.g. viewport selection). */
    selectedKeys?: ReadonlySet<string> | null;
    oncellclick?: (index: number, col: number) => void;
    oncelledit?: (
      index: number,
      col: number,
      opts: { seed?: string; select?: boolean; edit?: boolean }
    ) => void;
    ondblclickcell?: (index: number, col: number) => void;
    onselection?: (range: CellRange | null) => void;
    editor?: import('svelte').Snippet<[number, number]>;
    onscroll?: () => void;
  } = $props();

  let scrollEl: HTMLDivElement | undefined = $state();
  let scrollTop = $state(0);
  let viewportH = $state(0);
  let focused = $state<CellEditing | null>(null);

  // Track selection endpoints by stable key; `i` is a fallback if the row
  // is deleted mid-drag.
  interface SelEnd {
    key: string;
    i: number;
    j: number;
  }
  let selAnchor = $state<SelEnd | null>(null);
  let selCursor = $state<SelEnd | null>(null);
  let dragging = $state(false);
  // True when the drag started on a header: selection extends whole columns.
  let dragFromHeader = $state(false);
  // Drag-selected column + last pointer position (edge autoscroll).
  let dragCol: number | null = null;
  let dragY = $state<number | null>(null);
  let dragX = $state<number | null>(null);

  // Key -> row index, rebuilt lazily so ticks cost nothing while nothing
  // is selected.
  let keyIndexCache: {
    total: number;
    version: number;
    map: Map<string, number>;
  } = {
    total: -1,
    version: -1,
    map: new Map(),
  };

  function indexOfKey(key: string, fallback: number): number {
    if (keyIndexCache.total !== total || keyIndexCache.version !== version) {
      const m = new Map<string, number>();
      for (let n = 0; n < total; n++) m.set(getKey(n), n);
      keyIndexCache = { total, version, map: m };
    }
    return keyIndexCache.map.get(key) ?? clampIndex(fallback, total - 1);
  }

  const selRect = $derived.by((): CellRange | null => {
    if (!selAnchor || !selCursor || total <= 0) return null;
    return normalizeRange(
      {
        i: indexOfKey(selAnchor.key, selAnchor.i),
        j: selAnchor.j,
      },
      {
        i: indexOfKey(selCursor.key, selCursor.i),
        j: selCursor.j,
      },
      total,
      columns.length
    );
  });

  // Notify owner when the range changes (derived fires on every change).
  $effect(() => {
    onselection?.(selRect);
  });

  function displayCell(i: number, j: number): string {
    return columns[j]?.get(i) ?? '';
  }

  // Subscribe the template to `version` so value-only ticks re-render cells.
  function cellText(i: number, j: number): string {
    void version;
    return displayCell(i, j);
  }

  function resolveCopy(i: number, j: number): string {
    return columns[j]?.copy?.(i) ?? displayCell(i, j);
  }

  function isSelected(i: number, j: number): boolean {
    const r = selRect;
    return r !== null && isInRange(r, i, j);
  }

  export function getSelectedRange(): CellRange | null {
    return selRect;
  }

  export function clearSelection() {
    selAnchor = selCursor = null;
  }

  export function setSelection(i: number, j: number) {
    collapseTo(i, j);
  }

  export function selectAll() {
    if (total <= 0 || columns.length === 0) return;
    selAnchor = { key: getKey(0), i: 0, j: 0 };
    selCursor = {
      key: getKey(total - 1),
      i: total - 1,
      j: columns.length - 1,
    };
  }

  export function selectColumn(j: number) {
    if (total <= 0) return;
    const c = clampIndex(j, columns.length - 1);
    selAnchor = { key: getKey(0), i: 0, j: c };
    selCursor = { key: getKey(total - 1), i: total - 1, j: c };
  }

  function collapseTo(i: number, j: number) {
    const c = clampIndex(j, columns.length - 1);
    const r = clampIndex(i, total - 1);
    const end: SelEnd = { key: getKey(r), i: r, j: c };
    selAnchor = selCursor = end;
  }

  function extendTo(i: number, j: number) {
    const c = clampIndex(j, columns.length - 1);
    const r = clampIndex(i, total - 1);
    if (!selAnchor) selAnchor = { key: getKey(r), i: r, j: c };
    selCursor = { key: getKey(r), i: r, j: c };
  }

  function cellEl(i: number, j: number): HTMLElement | null {
    return (
      (scrollEl?.querySelector(
        `[data-i="${i}"][data-j="${j}"]`
      ) as HTMLElement | null) ?? null
    );
  }

  // Column weights in fr units, seeded from measured px so resizing trades
  // space between neighbors instead of overflowing.
  let colFracs = $state<number[] | null>(null);
  let resizing = $state<number | null>(null);

  function measureWidths() {
    if (!scrollEl) return;
    const els = scrollEl.querySelectorAll('[data-header-cell]');
    if (els.length !== columns.length) return;
    const w: number[] = [];
    els.forEach((el) =>
      w.push((el as HTMLElement).getBoundingClientRect().width)
    );
    if (w.every((v) => v > 0)) colFracs = w;
  }

  let resizeTeardown: (() => void) | null = null;
  onDestroy(() => resizeTeardown?.());

  function onGripPointerDown(e: PointerEvent, j: number) {
    e.preventDefault();
    if (!colFracs || colFracs.length !== columns.length) measureWidths();
    if (!colFracs || colFracs.length !== columns.length) return;
    // Resize a boundary pair so the total stays constant; the last column
    // pairs leftwards.
    const a = j + 1 < columns.length ? j : j - 1;
    const b = j + 1 < columns.length ? j + 1 : j;
    if (a < 0 || !scrollEl) return;
    const fracs = colFracs;
    const startA = fracs[a] ?? MIN_COL_WIDTH;
    const startB = fracs[b] ?? MIN_COL_WIDTH;
    const startX = e.clientX;
    resizing = j;
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = 'col-resize';
    // Capture so releasing outside the window still ends the drag.
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Synthetic event has no pointer; window listeners cover it.
    }
    const onMove = (ev: PointerEvent) => {
      const el = scrollEl;
      if (!el || el.clientWidth <= 0) return;
      const totalFr = fracs.reduce((s, v) => s + v, 0);
      const minFr = (MIN_COL_WIDTH * totalFr) / el.clientWidth;
      const dFr = ((ev.clientX - startX) * totalFr) / el.clientWidth;
      let nA = startA + dFr;
      let nB = startB - dFr;
      if (nA < minFr) {
        nA = minFr;
        nB = startA + startB - minFr;
      } else if (nB < minFr) {
        nB = minFr;
        nA = startA + startB - minFr;
      }
      colFracs = fracs.map((v, k) => (k === a ? nA : k === b ? nB : v));
    };
    const onUp = () => {
      resizing = null;
      document.body.style.cursor = prevCursor;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      resizeTeardown = null;
    };
    resizeTeardown = onUp;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  // Expected scrollTop after a programmatic set; only a matching scroll
  // event is swallowed, anything else is a genuine user scroll.
  let expectedScrollTop: number | null = null;

  function setScrollTop(top: number) {
    if (!scrollEl) return;
    expectedScrollTop = top;
    scrollEl.scrollTop = top;
  }

  export function scrollToIndex(index: number) {
    if (!scrollEl) return;
    const clamped = clampIndex(index, total - 1);
    const top = clamped * rowHeight;
    const bottom = top + rowHeight;
    const vh = viewportH || scrollEl.clientHeight;
    if (top < scrollTop) {
      setScrollTop(top);
    } else if (bottom + headerHeight > scrollTop + vh) {
      setScrollTop(bottom + headerHeight - vh);
    }
  }

  export function focusCell(index: number, col: number) {
    const clamped = clampIndex(index, total - 1);
    const c = clampIndex(col, columns.length - 1);
    scrollToIndex(clamped);
    const attempt = (tries: number) => {
      const cell = cellEl(clamped, c);
      if (cell) {
        const el = scrollEl;
        if (el) {
          const crect = el.getBoundingClientRect();
          const r = cell.getBoundingClientRect();
          if (r.left < crect.left) el.scrollLeft -= crect.left - r.left;
          else if (r.right > crect.right)
            el.scrollLeft += r.right - crect.right;
        }
        focused = { key: getKey(clamped), j: c };
        cell.focus({ preventScroll: true });
        return;
      }
      if (tries > 0) requestAnimationFrame(() => attempt(tries - 1));
    };
    tick().then(() => attempt(4));
  }

  function stepFocus(
    i: number,
    j: number,
    di: number,
    dj: number,
    extend: boolean
  ) {
    const n = stepCell(i, j, di, dj, total, columns.length);
    if (extend) extendTo(n.i, n.j);
    else collapseTo(n.i, n.j);
    focusCell(n.i, n.j);
  }

  function onCellKey(e: KeyboardEvent, i: number, j: number) {
    if (editing !== null && getKey(i) === editing.key && editing.j === j)
      return;
    // Don't hijack IME composition (Enter/arrows commit the candidate).
    if (e.isComposing || e.key === 'Process') return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === 'a' || e.key === 'A')) {
      e.preventDefault();
      selectAll();
      return;
    }
    switch (e.key) {
      case 'ArrowUp':
        e.preventDefault();
        stepFocus(i, j, -1, 0, e.shiftKey);
        break;
      case 'ArrowDown':
        e.preventDefault();
        stepFocus(i, j, 1, 0, e.shiftKey);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        stepFocus(i, j, 0, -1, e.shiftKey);
        break;
      case 'ArrowRight':
        e.preventDefault();
        stepFocus(i, j, 0, 1, e.shiftKey);
        break;
      case 'Escape':
        clearSelection();
        break;
      case 'Enter':
        e.preventDefault();
        stepFocus(i, j, 1, 0, e.shiftKey);
        break;
      case 'F2':
        e.preventDefault();
        oncelledit?.(i, j, { select: false, edit: true });
        break;
      case 'Tab': {
        e.preventDefault();
        const d = e.shiftKey ? -1 : 1;
        const n = stepCell(i, j, 0, d, total, columns.length);
        const wrapped =
          (d > 0 && i === total - 1 && j === columns.length - 1) ||
          (d < 0 && i === 0 && j === 0);
        const ni = wrapped ? (d > 0 ? 0 : total - 1) : n.i;
        collapseTo(ni, n.j);
        focusCell(ni, n.j);
        break;
      }
      default: {
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          oncelledit?.(i, j, { seed: e.key });
        }
      }
    }
  }

  function onCellMouseDown(e: MouseEvent, i: number, j: number) {
    // Let the editor keep native behavior.
    if (editing !== null && getKey(i) === editing.key && editing.j === j)
      return;
    // Kill any native text selection; we render our own highlight.
    document.getSelection()?.removeAllRanges();
    e.preventDefault();
    if (e.shiftKey) extendTo(i, j);
    else collapseTo(i, j);
    dragging = true;
    dragFromHeader = false;
    dragCol = j;
    dragY = e.clientY;
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    oncellclick?.(i, j);
  }

  function onCellMouseEnter(e: MouseEvent, i: number, j: number) {
    if (!dragging) return;
    if ((e.buttons & 1) === 0) {
      dragging = false;
      dragFromHeader = false;
      dragCol = null;
      return;
    }
    dragCol = j;
    if (dragFromHeader) extendColumnCursor(j);
    else extendTo(i, j);
  }

  function onHeaderMouseEnter(j: number) {
    if (!dragging || !dragFromHeader) return;
    extendColumnCursor(j);
  }

  // Header drags select whole columns: the cursor end spans to the last row
  // so the normalized range covers full columns.
  function extendColumnCursor(j: number) {
    if (total <= 0) return;
    dragCol = j;
    selCursor = {
      key: getKey(total - 1),
      i: total - 1,
      j: clampIndex(j, columns.length - 1),
    };
  }

  function onHeaderMouseDown(e: MouseEvent, j: number) {
    document.getSelection()?.removeAllRanges();
    e.preventDefault();
    if (e.shiftKey && selAnchor) {
      selCursor = {
        key: getKey(total - 1),
        i: total - 1,
        j: clampIndex(j, columns.length - 1),
      };
    } else {
      selectColumn(j);
    }
    dragging = true;
    dragFromHeader = true;
    dragCol = j;
    dragY = e.clientY;
    dragX = e.clientX;
  }

  $effect(() => {
    if (!dragging) return;
    const up = () => {
      dragging = false;
      dragFromHeader = false;
      dragCol = null;
      dragY = null;
      dragX = null;
    };
    window.addEventListener('mouseup', up, { once: true });
    window.addEventListener('pointerup', up, { once: true });
    const onMove = (e: PointerEvent) => {
      dragY = e.clientY;
      dragX = e.clientX;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('mouseup', up);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointermove', onMove);
    };
  });

  // Scroll the list and extend the selection while dragging near an edge.
  $effect(() => {
    if (!dragging) return;
    const el = scrollEl;
    if (!el) return;
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const y = dragY;
      const x = dragX;
      if (y === null || x === null || dragCol === null || total <= 0) return;
      const rect = el.getBoundingClientRect();
      const dy = edgeScrollDelta(y, rect.top, rect.bottom);
      const dx = edgeScrollDelta(x, rect.left, rect.right);
      if (dy === 0 && dx === 0) return;
      if (dy !== 0) el.scrollTop += dy;
      if (dx !== 0) el.scrollLeft += dx;
      // Column under the pointer after scrolling; mouseenter may lag behind.
      const hit = document.elementFromPoint(x, y)?.closest('[data-j]');
      const j = hit ? Number(hit.getAttribute('data-j')) : dragCol;
      if (dragFromHeader) extendColumnCursor(j);
      else
        extendTo(
          rowFromPointerY(
            el.scrollTop,
            y,
            rect.top,
            headerHeight,
            rowHeight,
            total
          ),
          j
        );
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  // Clicking / tabbing outside the table clears the highlight.
  $effect(() => {
    const el = scrollEl;
    if (!el) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && el.contains(e.target)) return;
      selAnchor = selCursor = null;
    };
    const onFocusOut = (e: FocusEvent) => {
      // Skip while editing: editor remounts on arrow-move fire focusout
      // with a null relatedTarget before the new editor mounts.
      if (editing !== null) return;
      const next = e.relatedTarget;
      if (next instanceof Node && el.contains(next)) return;
      // null relatedTarget = transient loss while the editor closes; a real
      // outside click is already covered by the pointerdown handler.
      if (next === null) return;
      selAnchor = selCursor = null;
    };
    window.addEventListener('pointerdown', onPointerDown, { capture: true });
    el.addEventListener('focusout', onFocusOut);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, {
        capture: true,
      } as EventListenerOptions);
      el.removeEventListener('focusout', onFocusOut);
    };
  });

  // Copy path for Ctrl+C / context menu; no native selection exists, so the
  // range is serialized from the column copy hooks, truncated at the cap.
  function onCopy(e: ClipboardEvent) {
    const sel = document.getSelection();
    const inEditor =
      sel?.anchorNode instanceof Node &&
      (sel.anchorNode instanceof Element
        ? sel.anchorNode
        : sel.anchorNode.parentElement
      )?.closest?.('[contenteditable]');
    if (inEditor) return;
    const r = selRect;
    if (!r || !scrollEl || total <= 0) return;
    const { text, truncated } = buildCopyText(resolveCopy, r);
    if (truncated) {
      toast.warning('Copy truncated', {
        description: 'Some selected cells were not copied.',
      });
    }
    e.clipboardData?.setData('text/plain', text);
    e.preventDefault();
  }

  // Clamp selection when rows disappear.
  $effect(() => {
    void total;
    if (total <= 0) selAnchor = selCursor = null;
  });

  $effect(() => {
    if (!scrollEl) return;
    const el = scrollEl;
    const onScroll = () => {
      scrollTop = el.scrollTop;
      if (
        expectedScrollTop !== null &&
        Math.abs(el.scrollTop - expectedScrollTop) < 0.5
      ) {
        expectedScrollTop = null;
        return;
      }
      expectedScrollTop = null;
      onscroll?.();
    };
    const ro = new ResizeObserver(() => {
      viewportH = el.clientHeight;
    });
    viewportH = el.clientHeight;
    scrollTop = el.scrollTop;
    el.addEventListener('scroll', onScroll, { passive: true });
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro.disconnect();
    };
  });

  $effect(() => {
    if (scrollEl && focused === null && total > 0) {
      focused = { key: getKey(start), j: 0 };
    }
  });

  const start = $derived(
    Math.max(0, Math.floor(scrollTop / rowHeight) - overscan)
  );
  const end = $derived(
    Math.min(
      total,
      Math.ceil((scrollTop + (viewportH || 600)) / rowHeight) + overscan
    )
  );
  const padTop = $derived(start * rowHeight);
  const padBottom = $derived((total - end) * rowHeight);

  const visibleIndices = $derived.by(() => {
    const out: number[] = [];
    for (let i = start; i < end; i++) out.push(i);
    return out;
  });

  const gridTemplate = $derived(
    colFracs && colFracs.length === columns.length
      ? colFracs.map((f) => `minmax(${MIN_COL_WIDTH}px, ${f}fr)`).join(' ')
      : columns.map((c) => c.width ?? '1fr').join(' ')
  );

  // Keep the row width at the sum of column minimums so forced overflow
  // stretches rows instead of spilling past the row box.
  const gridMinWidth = $derived(columns.length * MIN_COL_WIDTH);

  // Measure real header widths once mounted / when the column set changes.
  $effect(() => {
    if (!scrollEl) return;
    void columns.length;
    if (colFracs && colFracs.length === columns.length) return;
    const id = requestAnimationFrame(() => measureWidths());
    return () => cancelAnimationFrame(id);
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={scrollEl}
  class="table-scroll h-full w-full overflow-x-auto overflow-y-scroll text-xs select-none"
  oncopy={onCopy}
>
  <div
    class="bg-background divide-x divide-border sticky top-0 z-10 grid shadow-[inset_0_-1px_0_0_var(--border)]"
    style="grid-template-columns: {gridTemplate}; min-width: {gridMinWidth}px; height: {headerHeight}px"
  >
    {#each columns as col, j (j)}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div
        data-header-cell=""
        class="text-muted-foreground relative flex items-center self-stretch px-3 align-middle font-semibold tabular-nums cursor-default select-none"
        class:text-right={col.align === 'right'}
        class:text-left={col.align !== 'right'}
        onmousedown={(e) => onHeaderMouseDown(e, j)}
        onmouseenter={() => onHeaderMouseEnter(j)}
      >
        <span class="min-w-0 flex-1 truncate">{col.label}</span>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="group absolute top-0 z-20 h-full w-3 cursor-col-resize touch-none {j ===
          columns.length - 1
            ? 'right-0'
            : '-right-1.5'}"
          onpointerdown={(e) => onGripPointerDown(e, j)}
          onmousedown={(e) => e.stopPropagation()}
          ondblclick={(e) => {
            // Back to the default column width specs.
            e.preventDefault();
            colFracs = null;
          }}
        >
          <div
            class="mx-auto h-full w-0.5 {resizing === j
              ? 'bg-primary/60'
              : 'bg-transparent group-hover:bg-primary/40'}"
          ></div>
        </div>
      </div>
    {/each}
  </div>

  {#if padTop > 0}
    <div style="height:{padTop}px"></div>
  {/if}

  {#each visibleIndices as i (getKey(i))}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="divide-x divide-border grid {i % 2 === 0
        ? 'bg-muted/40 dark:bg-input/20'
        : ''}"
      style="grid-template-columns: {gridTemplate}; min-width: {gridMinWidth}px; height:{rowHeight}px; contain: strict;"
    >
      {#each columns as col, j (j)}
        {@const key = getKey(i)}
        {@const isEd =
          editing !== null && key === editing.key && editing.j === j}
        {@const isFo =
          focused !== null && key === focused.key && focused.j === j}
        {@const sel = editing === null && isSelected(i, j)}
        {@const isExtSel = selectedKeys?.has(key) ?? false}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions, a11y_no_noninteractive_tabindex -->
        <div
          data-cell=""
          data-i={i}
          data-j={j}
          class="min-w-0 self-stretch flex items-center truncate px-3 font-mono tabular-nums focus:outline-none select-none {isEd
            ? 'ring-2 ring-inset ring-yellow-400/25'
            : sel
              ? 'bg-yellow-400/20'
              : isExtSel
                ? 'bg-primary/[0.07]'
                : ''}"
          class:justify-end={col.align === 'right'}
          tabindex={isFo ? 0 : -1}
          onfocusin={() => {
            focused = { key, j };
          }}
          onkeydown={(e) => onCellKey(e, i, j)}
          onmousedown={(e) => onCellMouseDown(e, i, j)}
          onmouseenter={(e) => onCellMouseEnter(e, i, j)}
          onclick={(e) => {
            // While editing, leave focus (and the caret) in the editor so
            // clicking can reposition the caret instead of blurring it.
            if (isEd) return;
            e.currentTarget.focus({ preventScroll: true });
          }}
          ondblclick={() =>
            ondblclickcell?.(i, j) ??
            oncelledit?.(i, j, { select: false, edit: true })}
        >
          {#if isEd && editor}
            {@render editor(i, j)}
          {:else}
            <span
              data-text
              class="block min-w-0 flex-1 truncate"
              class:text-right={col.align === 'right'}>{cellText(i, j)}</span
            >
          {/if}
        </div>
      {/each}
    </div>
  {/each}

  {#if padBottom > 0}
    <div style="height:{padBottom}px"></div>
  {/if}
</div>

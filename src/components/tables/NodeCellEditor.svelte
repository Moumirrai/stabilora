<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { Transaction, UpdateNodeOperation } from '@stabilora/arcora';
  import { app } from '../../app/App';
  import { units } from '../../units/conversion.svelte';

  let {
    id,
    col,
    precision = 2,
    initial,
    selectAll = true,
    caretMode = false,
    fillIds,
    ondone,
    onmove,
    onflush,
  }: {
    id: string;
    col: number;
    precision?: number;
    initial?: string;
    selectAll?: boolean;
    /** Arrows move the text caret instead of committing to another cell. */
    caretMode?: boolean;
    /** Nodes filled by Ctrl+Enter; a single node commits to itself only. */
    fillIds?: string[];
    ondone: (committed: boolean) => void;
    onmove: (di: number, dj: number, reopen: boolean) => void;
    onflush: (fn: () => void) => void;
  } = $props();

  let draft = $state('');
  let editorRef: HTMLDivElement | undefined = $state();
  let initialDisplay: string | null = null;

  function isDirty(): boolean {
    return initialDisplay === null || draft !== initialDisplay;
  }

  function commitValue(ids: readonly string[]) {
    const scene = app.scene;
    if (!scene) return;
    let parsed = 0;
    if (col !== 0) {
      const v = parseFloat(draft);
      if (!Number.isFinite(v)) return;
      parsed = units.length.toSI(v);
    }
    const txn = new Transaction(
      col === 0
        ? ids.length > 1
          ? 'Rename nodes'
          : 'Rename node'
        : ids.length > 1
          ? 'Move nodes'
          : 'Move node'
    );
    let count = 0;
    for (const nodeId of ids) {
      const n = scene.model.nodes.get(nodeId);
      if (!n) continue;
      const data = n.toData();
      if (col === 0) {
        if (draft === (n.name ?? '')) continue;
        data.name = draft;
      } else {
        const cur = col === 1 ? n.pos.x : n.pos.z;
        if (parsed === cur) continue;
        data.coords =
          col === 1 ? { x: parsed, z: n.pos.z } : { x: n.pos.x, z: parsed };
      }
      txn.addCommand(new UpdateNodeOperation(data));
      count++;
    }
    if (count > 0) scene.repository.commit(txn);
  }

  function commitIfDirty() {
    if (isDirty()) commitValue([id]);
  }

  // Ctrl+Enter: apply the drafted value to every node in the range slice.
  function fillAll() {
    if (!fillIds || fillIds.length <= 1) {
      finish(true);
      return;
    }
    if (isDirty()) commitValue(fillIds);
    ondone(true);
  }

  function finish(save: boolean) {
    if (save) commitIfDirty();
    ondone(save);
  }

  function move(e: KeyboardEvent, di: number, dj: number, reopen: boolean) {
    e.preventDefault();
    e.stopPropagation();
    commitIfDirty();
    onmove(di, dj, reopen);
  }

  function onKeydown(e: KeyboardEvent) {
    // Don't hijack IME composition (Enter/arrows commit the candidate).
    if (e.isComposing || e.key === 'Process') return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      fillAll();
    } else if (e.key === 'Tab') {
      move(e, 0, e.shiftKey ? -1 : 1, !caretMode);
    } else if (e.key === 'Enter') {
      move(e, e.shiftKey ? -1 : 1, 0, !caretMode);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finish(false);
    } else if (!caretMode) {
      if (e.key === 'ArrowLeft') {
        move(e, 0, -1, true);
      } else if (e.key === 'ArrowRight') {
        move(e, 0, 1, true);
      } else if (e.key === 'ArrowUp') {
        move(e, -1, 0, true);
      } else if (e.key === 'ArrowDown') {
        move(e, 1, 0, true);
      }
    }
    // In caret mode arrows fall through to native caret movement.
  }

  onMount(() => {
    const n = app.scene?.model.nodes.get(id);
    draft =
      initial ??
      (col === 0
        ? (n?.name ?? '')
        : units.length
            .toDisplay(col === 1 ? (n?.pos.x ?? 0) : (n?.pos.z ?? 0))
            .toFixed(precision));
    initialDisplay = initial === undefined ? draft : null;
    if (editorRef) editorRef.textContent = draft;
    onflush(() => commitIfDirty());
    tick().then(() => {
      const el = editorRef;
      if (!el?.isConnected) return;
      el.focus({ preventScroll: true });
      const sel = window.getSelection();
      if (!sel) return;
      if (selectAll) {
        sel.selectAllChildren(el);
      } else {
        // Caret to the end (F2 / double-click / seed typing).
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    });
  });
</script>

<!-- same box as cell text so metrics can't shift -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={editorRef}
  contenteditable="plaintext-only"
  spellcheck={false}
  class="w-full min-w-0 cursor-text overflow-hidden whitespace-nowrap tabular-nums outline-none select-text"
  class:text-right={col !== 0}
  oninput={() => {
    draft = (editorRef?.innerText ?? '').replace(/\n/g, '');
  }}
  onblur={() => finish(true)}
  onkeydown={onKeydown}
></div>

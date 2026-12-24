<script lang="ts">
  import { app } from '../../app/App';
  import { sceneStore } from '../../app/SceneStore.svelte';
  import VirtualTable, {
    type CellEditing,
    type TableColumn,
    type VirtualTableHandle,
  } from './VirtualTable.svelte';
  import type { CellRange } from './selection';
  import NodeCellEditor from './NodeCellEditor.svelte';
  import { stepCell } from './selection';
  import type { Node } from '@stabilora/arcora';
  import { units } from '../../units/conversion.svelte';

  const nodeIds = $derived.by(() => {
    void sceneStore.version(['node']);
    return app.scene ? [...app.scene.model.nodes.keys()] : [];
  });

  const total = $derived(nodeIds.length);
  const version = $derived(sceneStore.version(['node']));
  const selectedKeys = $derived.by(() => {
    void sceneStore.selectionVersion();
    return app.scene
      ? new Set([...app.scene.selection.selected.keys()])
      : new Set<string>();
  });

  function nodeAt(index: number): Node | undefined {
    return app.scene?.model.nodes.get(nodeIds[index]);
  }

  function numCol(label: string, pick: (n: Node) => number): TableColumn {
    return {
      label,
      width: '130px',
      align: 'right',
      get: (i) => {
        const n = nodeAt(i);
        return n
          ? units.length.toDisplay(pick(n)).toFixed(units.precision)
          : '';
      },
      // Copy the raw value, not the rounded display text.
      copy: (i) => {
        const n = nodeAt(i);
        return n ? String(units.length.toDisplay(pick(n), false)) : '';
      },
    };
  }

  const COLUMNS: TableColumn[] = [
    {
      label: 'Name',
      get: (i) => nodeAt(i)?.name ?? '',
      copy: (i) => nodeAt(i)?.name ?? '',
    },
    numCol('X', (n) => n.pos.x),
    numCol('Z', (n) => n.pos.z),
  ];

  interface Editing extends CellEditing {
    seed?: string;
    select?: boolean;
    edit?: boolean;
    fillIds?: string[];
  }

  let editing = $state<Editing | null>(null);
  let pendingFlush: (() => void) | null = null;
  let tableRef: VirtualTableHandle | undefined = $state();

  function getKey(index: number): string {
    return nodeIds[index] ?? `row:${index}`;
  }

  function closeEditor(refocus: boolean, key?: string, j?: number) {
    pendingFlush = null;
    editing = null;
    if (refocus && key !== undefined && j !== undefined) {
      const idx = nodeIds.indexOf(key);
      if (idx >= 0) tableRef?.focusCell(idx, j);
    }
  }

  function oncellclick() {
    pendingFlush?.();
    pendingFlush = null;
    editing = null;
  }

  function openEditor(
    i: number,
    j: number,
    opts?: { seed?: string; select?: boolean; edit?: boolean }
  ) {
    const key = getKey(i);
    pendingFlush?.();
    pendingFlush = null;
    // A multi-row range stays so Ctrl+Enter fills its column slice.
    const r = tableRef?.getSelectedRange();
    let fillIds: string[] | undefined;
    if (r && r.bottom > r.top) {
      fillIds = [];
      for (let k = r.top; k <= r.bottom; k++) {
        const id = nodeIds[k];
        if (id !== undefined) fillIds.push(id);
      }
    }
    editing = {
      key,
      j,
      seed: opts?.seed,
      select: opts?.select ?? opts?.seed === undefined,
      edit: opts?.edit ?? false,
      fillIds,
    };
    if (!fillIds) tableRef?.setSelection(i, j);
  }

  function moveEdit(di: number, dj: number, reopen = true) {
    if (!editing) return;
    const cur = nodeIds.indexOf(editing.key);
    if (cur < 0) {
      editing = null;
      return;
    }
    let { i: ni, j: nj } = stepCell(
      cur,
      editing.j,
      di,
      dj,
      nodeIds.length,
      COLUMNS.length
    );
    // Wrap past the ends like Tab does.
    if (dj !== 0) {
      if (
        cur === nodeIds.length - 1 &&
        editing.j === COLUMNS.length - 1 &&
        dj > 0
      )
        ni = 0;
      else if (cur === 0 && editing.j === 0 && dj < 0) ni = nodeIds.length - 1;
    }
    pendingFlush?.();
    pendingFlush = null;
    const key = nodeIds[ni];
    if (key === undefined || nodeIds.length === 0) {
      editing = null;
      return;
    }
    if (reopen) editing = { key, j: nj };
    else editing = null;
    tableRef?.setSelection(ni, nj);
    if (reopen) tableRef?.scrollToIndex(ni);
    else tableRef?.focusCell(ni, nj);
  }

  function onscroll() {
    pendingFlush?.();
    pendingFlush = null;
    editing = null;
  }

  function onTableSelection(range: CellRange | null) {
    const scene = app.scene;
    if (!scene || !range) return;
    const ids: string[] = [];
    for (let r = range.top; r <= range.bottom; r++) {
      const id = nodeIds[r];
      if (id !== undefined) ids.push(id);
    }
    const current = scene.selection.selected;
    if (current.size === ids.length && ids.every((id) => current.has(id)))
      return;
    const entities = [];
    for (const id of ids) {
      const n = scene.model.nodes.get(id);
      if (n) entities.push(n);
    }
    scene.selection.replaceSelection(entities);
  }
</script>

<div class="flex h-full min-h-0 flex-col">
  <div class="min-h-0 flex-1">
    <VirtualTable
      bind:this={tableRef}
      {total}
      {version}
      {getKey}
      columns={COLUMNS}
      {editing}
      {selectedKeys}
      {oncellclick}
      onselection={onTableSelection}
      oncelledit={(i, j, opts) => openEditor(i, j, opts)}
      ondblclickcell={(i, j) => openEditor(i, j, { select: false, edit: true })}
      {onscroll}
    >
      {#snippet editor(i, j)}
        {@const id = nodeIds[i]}
        {#if id !== undefined}
          {#key id}
            <NodeCellEditor
              {id}
              col={j}
              precision={units.precision}
              initial={editing?.seed}
              selectAll={editing?.select ?? true}
              caretMode={editing?.edit ?? false}
              fillIds={editing?.fillIds}
              ondone={(committed) => {
                // Stale Tab-move instance must not clear the new editor.
                // Refocus after a fill so the range keeps its highlight.
                if (editing?.key === id && editing?.j === j) {
                  closeEditor(!committed || !!editing?.fillIds, id, j);
                }
              }}
              onmove={(di, dj, reopen) => moveEdit(di, dj, reopen)}
              onflush={(fn) => {
                pendingFlush = fn;
              }}
            />
          {/key}
        {/if}
      {/snippet}
    </VirtualTable>
  </div>
</div>

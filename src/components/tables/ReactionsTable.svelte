<script lang="ts">
  import { Dof } from '@stabilora/arcora';
  import { app } from '../../app/App';
  import {
    ALL_REPOSITORY_KINDS,
    sceneStore,
  } from '../../app/SceneStore.svelte';
  import VirtualTable, { type TableColumn } from './VirtualTable.svelte';
  import { units } from '../../units/conversion.svelte';

  function displayedReaction(r: { value: number; dof: Dof }, round = true) {
    return r.dof === Dof.Ry
      ? units.moment.toDisplay(r.value, round)
      : units.force.toDisplay(r.value, round);
  }

  function reactionAt(index: number) {
    return app.scene?.reactions[index];
  }

  function dofLabel(dof: Dof): string {
    return dof === Dof.Ux ? 'Fx' : dof === Dof.Uz ? 'Fz' : 'My';
  }

  function reactionNodeName(nodeId: string): string {
    return app.scene?.model.nodes.get(nodeId)?.name || nodeId.slice(0, 8);
  }

  const COLUMNS: TableColumn[] = [
    {
      label: 'Node',
      width: '110px',
      get: (i) => {
        const r = reactionAt(i);
        return r ? reactionNodeName(r.nodeId) : '';
      },
      copy: (i) => reactionAt(i)?.nodeId ?? '',
    },
    {
      label: 'DoF',
      width: '70px',
      get: (i) => {
        const r = reactionAt(i);
        return r ? dofLabel(r.dof) : '';
      },
    },
    {
      label: 'Value',
      align: 'right',
      get: (i) => {
        const r = reactionAt(i);
        return r ? displayedReaction(r).toFixed(units.precision) : '';
      },
      // Copy the full-precision value, not the rounded display text.
      copy: (i) => {
        const r = reactionAt(i);
        return r ? String(displayedReaction(r, false)) : '';
      },
    },
  ];

  const version = $derived(
    sceneStore.version(ALL_REPOSITORY_KINDS, { solve: true })
  );
  const total = $derived.by(() => {
    void version;
    return app.scene?.reactions.length ?? 0;
  });

  function getKey(index: number): string {
    const r = app.scene?.reactions[index];
    return r ? `${r.nodeId}:${r.dof}` : `row:${index}`;
  }
</script>

<div class="flex h-full min-h-0 flex-col">
  <div class="min-h-0 flex-1">
    <VirtualTable {total} {version} {getKey} columns={COLUMNS} />
  </div>
</div>

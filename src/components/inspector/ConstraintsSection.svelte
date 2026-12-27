<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Link2, TriangleExclamationPoint } from '@lucide/svelte';
  import { Dof, Node } from '@stabilora/arcora';
  import { Button } from '$lib/components/ui/button/index.js';
  import { ButtonGroup } from '$lib/components/ui/button-group';
  import { cn } from '$lib/utils';
  import { app } from '../../app/App';
  import {
    constraintSelfLinkedNodeId,
    isConstraintMode,
    NODE_CONSTRAINT_DOFS,
    NODE_CONSTRAINT_PROPERTY_IDS,
    NODE_CONSTRAINT_ROTATION_ID,
    tieConstraintLinksTransaction,
    tieConstraintPeerDofs,
    type ConstraintDofSpec,
    type ConstraintMode,
  } from '../../inspector/adapters';
  import { setPropertyValue } from '../../inspector/apply';
  import type { PropertyState } from '../../inspector/types';
  import CollapsibleBody from './CollapsibleBody.svelte';
  import ConstraintModeButtons from './ConstraintModeButtons.svelte';
  import ConstraintNodeField from './ConstraintNodeField.svelte';
  import NumberPropertyField from './NumberPropertyField.svelte';
  import PropertyField from './PropertyField.svelte';
  import { propertyIdentity } from './propertyFormatting';

  interface DofRow {
    spec: ConstraintDofSpec;
    modeProp: PropertyState;
    valueProp: PropertyState;
    stiffnessProp: PropertyState;
    linkNodeProp: PropertyState;
    linkDofProp: PropertyState;
    linkCoeffProp: PropertyState;
    linkConstProp: PropertyState;
    mode: ConstraintMode | null;
    selfLinkedId: string | null;
  }

  const LINK_DOF_LABELS = NODE_CONSTRAINT_DOFS.map((spec) => spec.label);

  const KNOWN_IDS = new Set<string>(NODE_CONSTRAINT_PROPERTY_IDS);

  let { properties }: { properties: PropertyState[] } = $props();

  const byId = $derived(
    new Map(properties.map((property) => [property.descriptor.id, property]))
  );

  function selfLinkedId(property: PropertyState, dof: Dof): string | null {
    const scene = app.scene;
    if (!scene) return null;
    const nodeIds = property.members
      .filter((member) => member.item.kind === 'node')
      .map((member) => member.item.id);
    return constraintSelfLinkedNodeId(nodeIds, dof, scene.model);
  }

  const dofRows = $derived.by((): DofRow[] => {
    const rows: DofRow[] = [];
    for (const spec of NODE_CONSTRAINT_DOFS) {
      const modeProp = byId.get(spec.ids.mode);
      const valueProp = byId.get(spec.ids.value);
      const stiffnessProp = byId.get(spec.ids.stiffness);
      const linkNodeProp = byId.get(spec.ids.linkNode);
      const linkDofProp = byId.get(spec.ids.linkDof);
      const linkCoeffProp = byId.get(spec.ids.linkCoefficient);
      const linkConstProp = byId.get(spec.ids.linkConstant);
      if (
        !modeProp ||
        !valueProp ||
        !stiffnessProp ||
        !linkNodeProp ||
        !linkDofProp ||
        !linkCoeffProp ||
        !linkConstProp
      ) {
        continue;
      }
      const mode =
        !modeProp.mixed && isConstraintMode(modeProp.value)
          ? modeProp.value
          : null;
      rows.push({
        spec,
        modeProp,
        valueProp,
        stiffnessProp,
        linkNodeProp,
        linkDofProp,
        linkCoeffProp,
        linkConstProp,
        mode,
        selfLinkedId: selfLinkedId(linkNodeProp, spec.dof),
      });
    }
    return rows;
  });

  const rotation = $derived(byId.get(NODE_CONSTRAINT_ROTATION_ID));
  const extraProperties = $derived(
    properties.filter((property) => !KNOWN_IDS.has(property.descriptor.id))
  );

  let pickDof = $state<string | null>(null);
  let pickSelectionKey: string | null = null;
  const selectionKey = $derived.by(() => {
    const members = dofRows[0]?.modeProp.members ?? [];
    return members
      .map((member) => `${member.item.kind}:${member.item.id}`)
      .join('|');
  });

  $effect(() => {
    const key = selectionKey;
    if (pickDof !== null && key !== pickSelectionKey) cancelPick();
  });

  onDestroy(() => {
    if (pickDof !== null) cancelPick();
  });

  function nodeDisplayName(nodeId: string): string {
    if (!nodeId) return '';
    const node = app.scene?.model.nodes.get(nodeId);
    return node?.name?.trim() || `#${nodeId.slice(0, 8)}`;
  }

  function setMode(row: DofRow, mode: ConstraintMode) {
    const scene = app.scene;
    if (!scene) return;
    if (pickDof !== null) cancelPick();
    setPropertyValue(scene, row.modeProp, mode);
  }

  function setLinkDof(row: DofRow, target: string) {
    const scene = app.scene;
    if (!scene) return;
    setPropertyValue(scene, row.linkDofProp, target);
  }

  function startPick(row: DofRow) {
    const scene = app.scene;
    if (!scene) return;
    if (pickDof !== null) cancelPick();

    pickDof = row.spec.label;
    pickSelectionKey = selectionKey;
    const property = row.linkNodeProp;

    scene.startPick({
      accept: [Node],
      hint: `Click a node to link ${row.spec.label}`,
      onPick: (node) => {
        pickDof = null;
        pickSelectionKey = null;
        const currentScene = app.scene;
        if (!currentScene) return;
        const currentProperty = byId.get(row.spec.ids.linkNode) ?? property;
        setPropertyValue(currentScene, currentProperty, node.id);
      },
      onCancel: () => {
        pickDof = null;
        pickSelectionKey = null;
      },
    });
  }

  function cancelPick() {
    if (pickDof !== null) app.scene?.cancelPick();
    pickDof = null;
    pickSelectionKey = null;
  }

  function linkTargetText(row: DofRow): string {
    const node = row.linkNodeProp.mixed
      ? '?'
      : String(row.linkNodeProp.value ?? '') || '?';
    const dof = row.linkDofProp.mixed
      ? '?'
      : String(row.linkDofProp.value ?? row.spec.label);
    return `N${node}.${dof}`;
  }

  function nodeRefLabel(row: DofRow): string {
    if (row.linkNodeProp.mixed) return 'node';
    const node = String(row.linkNodeProp.value ?? '');
    return node ? `N${node}` : 'node';
  }

  function peerRows(row: DofRow): DofRow[] {
    const peers = new Set(tieConstraintPeerDofs(row.spec.dof));
    return dofRows.filter((other) => peers.has(other.spec.dof));
  }

  function otherDofLabels(row: DofRow): string {
    return peerRows(row)
      .map((other) => other.spec.label)
      .join(', ');
  }

  function otherDofsTied(row: DofRow): boolean {
    if (row.linkNodeProp.mixed || !row.linkNodeProp.value) return true;
    if (row.linkCoeffProp.mixed) return false;
    const peers = peerRows(row);
    return peers.every(
      (other) =>
        other.mode === 'link' &&
        !other.linkNodeProp.mixed &&
        other.linkNodeProp.value === row.linkNodeProp.value &&
        !other.linkDofProp.mixed &&
        other.linkDofProp.value === other.spec.label &&
        !other.linkCoeffProp.mixed &&
        other.linkCoeffProp.value === row.linkCoeffProp.value &&
        !other.linkConstProp.mixed &&
        (other.linkConstProp.value ?? 0) === 0
    );
  }

  function tieAll(row: DofRow) {
    const scene = app.scene;
    if (!scene) return;
    const nodeIds = row.linkNodeProp.members
      .filter((member) => member.item.kind === 'node')
      .map((member) => member.item.id);
    const txn = tieConstraintLinksTransaction(
      nodeIds,
      row.spec.dof,
      scene.model
    );
    if (txn) scene.repository.commit(txn);
  }
</script>

<div class="space-y-3">
  <div class="space-y-1.5">
    {#each dofRows as row (row.spec.label)}
      {@const cyclic = row.selfLinkedId !== null}
      {@const picking = pickDof === row.spec.label}
      {@const tied = otherDofsTied(row)}
      <div
        class={cn(
          'overflow-hidden rounded-md bg-secondary transition-[box-shadow]',
          row.mode === 'link' && cyclic && 'ring-1 ring-warning/50'
        )}
      >
        <div class="flex h-6 items-stretch">
          <div class="flex items-stretch gap-0.5 pl-1.5">
            <span
              class="flex w-5 items-center text-sm font-medium text-foreground"
            >
              {row.spec.label}
            </span>
            <ConstraintModeButtons
              active={row.mode}
              disabled={!row.modeProp.descriptor.set}
              label={row.spec.label}
              onselect={(mode) => setMode(row, mode)}
            />
          </div>
          <div
            class="flex min-w-0 flex-1 items-center justify-end pl-1"
            class:pr-1={row.mode !== 'link'}
          >
            {#if row.modeProp.mixed || row.mode === null}
              <span class="truncate text-xs text-muted-foreground">
                Mixed
              </span>
            {:else if row.mode === 'free'}
              <span class="text-xs text-muted-foreground">Free</span>
            {:else if row.mode === 'fixed'}
              <div class="min-w-0 flex-1">
                <NumberPropertyField
                  property={row.valueProp}
                  hideLabel
                  variant="ghost"
                  step={row.spec.dof === Dof.Ry ? undefined : 0.5}
                  dragStep={row.spec.dof === Dof.Ry ? undefined : 0.01}
                />
              </div>
            {:else if row.mode === 'spring'}
              <div class="min-w-0 flex-1">
                <NumberPropertyField
                  property={row.stiffnessProp}
                  hideLabel
                  variant="ghost"
                  step={50}
                  fineStep={10}
                  dragStep={25}
                />
              </div>
            {:else if row.mode === 'link'}
              <ConstraintNodeField
                property={row.linkNodeProp}
                ariaLabel={`${row.spec.label} master node`}
                {picking}
                {cyclic}
                onpick={() => startPick(row)}
              />
            {/if}
          </div>
        </div>

        <CollapsibleBody
          open={row.mode === 'link'}
          id={`constraint-link-${row.spec.label}`}
        >
          <div class="space-y-2 border border-border bg-background p-2">
            <div class="flex items-center gap-2">
              <span class="shrink-0 text-xs text-muted-foreground">
                Master DOF
              </span>
              <ButtonGroup class="min-w-0 flex-1">
                {#each LINK_DOF_LABELS as target (target)}
                  {@const active =
                    !row.linkDofProp.mixed && row.linkDofProp.value === target}
                  <Button
                    variant={active ? 'selected' : 'secondary'}
                    class="min-w-0 flex-1 px-1 tabular-nums"
                    aria-pressed={active}
                    disabled={!row.linkDofProp.descriptor.set}
                    onclick={() => setLinkDof(row, target)}
                  >
                    {target}
                  </Button>
                {/each}
              </ButtonGroup>
            </div>

            <div
              class="grid grid-cols-2 gap-1.5"
              title={`${row.spec.label} = ${linkTargetText(row)} × coefficient + offset`}
            >
              <div class="ui-field min-w-0">
                <span class="ui-label">Coefficient</span>
                <NumberPropertyField
                  property={row.linkCoeffProp}
                  hideLabel
                  prefix="×"
                  step={0.1}
                  fineStep={0.01}
                  dragStep={0.05}
                />
              </div>
              <div class="ui-field min-w-0">
                <span class="ui-label">Offset</span>
                <NumberPropertyField
                  property={row.linkConstProp}
                  hideLabel
                  prefix="+"
                  step={row.spec.dof === Dof.Ry ? undefined : 0.01}
                  fineStep={row.spec.dof === Dof.Ry ? undefined : 0.001}
                  dragStep={row.spec.dof === Dof.Ry ? undefined : 0.01}
                />
              </div>
            </div>

            {#if cyclic}
              <div class="flex items-center gap-1 text-xs text-warning">
                <TriangleExclamationPoint class="size-3 shrink-0" />
                <span>
                  Cycle: node {nodeDisplayName(row.selfLinkedId ?? '')} cannot link
                  to itself
                </span>
              </div>
            {/if}

            {#if !tied}
              <Button
                variant="ghost"
                class="w-full text-muted-foreground hover:text-foreground"
                onclick={() => tieAll(row)}
              >
                <Link2 class="size-3.5" />
                Tie {otherDofLabels(row)} to {nodeRefLabel(row)}
              </Button>
            {/if}
          </div>
        </CollapsibleBody>
      </div>
    {/each}
  </div>

  {#if rotation}
    {#key propertyIdentity(rotation)}
      <NumberPropertyField property={rotation} />
    {/key}
  {/if}

  {#each extraProperties as property (propertyIdentity(property))}
    <PropertyField {property} />
  {/each}
</div>

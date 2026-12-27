import {
  Transaction,
  type Model,
  type ModelRepository,
} from '@stabilora/arcora';
import { adapterByKind } from './adapters';
import type {
  PropertyDescriptor,
  PropertyState,
  PropertyValue,
  SelectedEntity,
} from './types';

export interface EditableScene {
  model: Model;
  repository: ModelRepository;
}

export interface PropertySnapshotEntry {
  item: SelectedEntity;
  value: PropertyValue;
}

export function capturePropertyValues(
  scene: Pick<EditableScene, 'model'>,
  property: PropertyState
): PropertySnapshotEntry[] {
  const entries: PropertySnapshotEntry[] = [];
  for (const { item, descriptor } of property.members) {
    const entity = adapterByKind(item.kind).resolve(scene.model, item.id);
    if (entity) {
      entries.push({ item, value: descriptor.get(entity, scene.model) });
    }
  }
  return entries;
}

interface PropertyEdit {
  item: SelectedEntity;
  descriptor: PropertyDescriptor;
  value: PropertyValue;
}

function applyPropertyEdits(
  scene: EditableScene,
  property: PropertyState,
  edits: readonly PropertyEdit[],
  undoable: boolean
): boolean {
  if (!edits.some((edit) => edit.descriptor.set)) return false;

  const txn = new Transaction(`Set ${property.descriptor.label}`);
  let changed = 0;
  for (const { item, descriptor, value } of edits) {
    if (!descriptor.set) continue;
    const entity = adapterByKind(item.kind).resolve(scene.model, item.id);
    if (!entity) continue;
    if (Object.is(descriptor.get(entity, scene.model), value)) continue;
    const operation = descriptor.set(entity, value, scene.model);
    if (!operation) continue;
    txn.addCommand(operation);
    changed++;
  }
  if (changed === 0) return false;
  if (undoable) scene.repository.commit(txn);
  else scene.repository.apply(txn);
  return true;
}

/** Live edit without an undo entry; used while dragging a numeric field. */
export function previewPropertyValues(
  scene: Pick<EditableScene, 'model' | 'repository'>,
  property: PropertyState,
  values: readonly PropertySnapshotEntry[]
): boolean {
  const edits: PropertyEdit[] = [];
  for (const { item, value } of values) {
    const member = property.members.find(
      (candidate) =>
        candidate.item.kind === item.kind && candidate.item.id === item.id
    );
    if (member) edits.push({ ...member, value });
  }
  return applyPropertyEdits(scene, property, edits, false);
}

/** Applies one value to every selected entity exposing the property. */
export function setPropertyValue(
  scene: Pick<EditableScene, 'model' | 'repository'>,
  property: PropertyState,
  value: PropertyValue
): boolean {
  return applyPropertyEdits(
    scene,
    property,
    property.members.map((member) => ({ ...member, value })),
    true
  );
}

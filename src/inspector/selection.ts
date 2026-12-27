import type { Model } from '@stabilora/arcora';
import type { Scene } from '../scene/Scene';
import { ADAPTERS, adapterFor } from './adapters';
import type {
  EntityAdapter,
  EntityKind,
  PropertyDescriptor,
  PropertyMember,
  PropertyState,
  SelectionGroup,
  SelectionSummary,
  SelectedEntity,
} from './types';

/** Live selection resolved against the model, skipping deleted entities. */
export function readSelection(scene: Scene | null): SelectedEntity[] {
  if (!scene) return [];
  const selection: SelectedEntity[] = [];
  for (const item of scene.selection.selected.values()) {
    const adapter = adapterFor(item);
    if (!adapter) continue;
    const entity = adapter.resolve(scene.model, item.id);
    if (entity) selection.push({ kind: adapter.kind, id: item.id, entity });
  }
  return selection;
}

function sharedDescriptors(
  kinds: readonly EntityKind[],
  adapters: readonly EntityAdapter[]
): PropertyDescriptor[] {
  if (kinds.length === 0) return [];
  const findAdapter = (kind: EntityKind): EntityAdapter => {
    const adapter = adapters.find((candidate) => candidate.kind === kind);
    if (!adapter) throw new Error(`Unknown entity kind: ${kind}`);
    return adapter;
  };
  const first = findAdapter(kinds[0]!);
  if (kinds.length === 1) return [...first.properties];
  const others = kinds
    .slice(1)
    .map(
      (kind) => new Set(findAdapter(kind).properties.map((prop) => prop.id))
    );
  return first.properties.filter((property) =>
    others.every((ids) => ids.has(property.id))
  );
}

export function buildSelectionSummary(
  selection: readonly SelectedEntity[],
  model: Model,
  adapters: readonly EntityAdapter[] = ADAPTERS
): SelectionSummary {
  if (selection.length === 0) {
    return { title: '', groups: [], sections: [] };
  }

  const groups: SelectionGroup[] = [];
  for (const adapter of adapters) {
    const count = selection.filter((item) => item.kind === adapter.kind).length;
    if (count > 0) {
      groups.push({
        kind: adapter.kind,
        label: adapter.label,
        plural: adapter.plural,
        count,
      });
    }
  }

  const title = groups
    .map((group) =>
      group.count === 1 ? group.label : `${group.count} ${group.plural}`
    )
    .join(' · ');

  const descriptors = sharedDescriptors(
    groups.map((group) => group.kind),
    adapters
  );
  const bySection = new Map<string, PropertyState[]>();
  for (const descriptor of descriptors) {
    if (descriptor.multi === 'hide' && selection.length > 1) continue;
    const members: PropertyMember[] = [];
    for (const item of selection) {
      const memberDescriptor = adapters
        .find((adapter) => adapter.kind === item.kind)
        ?.properties.find((property) => property.id === descriptor.id);
      if (memberDescriptor) {
        members.push({ item, descriptor: memberDescriptor });
      }
    }
    if (members.length === 0) continue;
    const values = members.map((member) =>
      member.descriptor.get(member.item.entity, model)
    );
    const first = values[0];
    const mixed = values.some((value) => !Object.is(value, first));
    const state: PropertyState = {
      descriptor,
      members,
      mixed,
      value: mixed ? undefined : first,
    };
    const list = bySection.get(descriptor.section);
    if (list) list.push(state);
    else bySection.set(descriptor.section, [state]);
  }

  return {
    title,
    groups,
    sections: [...bySection].map(([title, properties]) => ({
      title,
      properties,
    })),
  };
}

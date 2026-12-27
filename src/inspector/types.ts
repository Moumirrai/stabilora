import type { Element, IOperation, Model, Node } from '@stabilora/arcora';

export type EntityKind = 'node' | 'element';
export type InspectorEntity = Node | Element;

export type PropertyValue = string | number | boolean;
export type PropertyKind = 'text' | 'number' | 'boolean';
export type Quantity =
  | 'length'
  | 'force'
  | 'moment'
  | 'pressure'
  | 'angle'
  | 'translationalStiffness'
  | 'rotationalStiffness';

export interface PropertyDescriptor {
  /** Stable identity; descriptors shared by multiple entity kinds must reuse it. */
  id: string;
  label: string;
  section: string;
  kind: PropertyKind;
  unit?: Quantity;
  /** How the field behaves when multiple entities are selected. Defaults to show. */
  multi?: 'show' | 'hide';
  get(entity: InspectorEntity, model: Model): PropertyValue;
  set?(
    entity: InspectorEntity,
    value: PropertyValue,
    model: Model
  ): IOperation | null;
}

export interface EntityAdapter {
  kind: EntityKind;
  label: string;
  plural: string;
  accepts(entity: unknown): entity is InspectorEntity;
  resolve(model: Model, id: string): InspectorEntity | undefined;
  properties: readonly PropertyDescriptor[];
}

export interface SelectedEntity {
  kind: EntityKind;
  id: string;
  entity: InspectorEntity;
}

export interface PropertyMember {
  item: SelectedEntity;
  descriptor: PropertyDescriptor;
}

export interface PropertyState {
  descriptor: PropertyDescriptor;
  members: PropertyMember[];
  mixed: boolean;
  value: PropertyValue | undefined;
}

export interface PropertySection {
  title: string;
  properties: PropertyState[];
}

export interface SelectionGroup {
  kind: EntityKind;
  label: string;
  plural: string;
  count: number;
}

export interface SelectionSummary {
  title: string;
  groups: SelectionGroup[];
  sections: PropertySection[];
}

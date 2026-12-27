import {
  AddBoundaryConditionOperation,
  Dof,
  Element,
  Node,
  RemoveBoundaryConditionOperation,
  Transaction,
  UpdateBoundaryConditionOperation,
  UpdateNodeOperation,
  type BCData,
  type DependentDofData,
  type IOperation,
  type Model,
} from '@stabilora/arcora';
import type {
  EntityAdapter,
  EntityKind,
  InspectorEntity,
  PropertyDescriptor,
  PropertyKind,
  Quantity,
} from './types';

type PropertyValueByKind = {
  text: string;
  number: number;
  boolean: boolean;
};

type PropertyDef<E extends InspectorEntity, K extends PropertyKind> = {
  id: string;
  label: string;
  section: string;
  multi?: 'show' | 'hide';
  unit?: K extends 'number' ? Quantity : never;
  get(entity: E, model: Model): PropertyValueByKind[K];
  set?(
    entity: E,
    value: PropertyValueByKind[K],
    model: Model
  ): IOperation | null;
};

function builder<K extends PropertyKind>(
  kind: K,
  isValid: (value: unknown) => boolean
) {
  return <E extends InspectorEntity>({
    set,
    ...def
  }: PropertyDef<E, K>): PropertyDescriptor => {
    return {
      ...def,
      kind,
      // Input is validated here once, so individual setters don't have to.
      set:
        set &&
        ((entity: E, value: unknown, model: Model) =>
          isValid(value)
            ? set(entity, value as PropertyValueByKind[K], model)
            : null),
    } as PropertyDescriptor;
  };
}

const textProp = builder('text', (value) => typeof value === 'string');
const numberProp = builder(
  'number',
  (value) => typeof value === 'number' && Number.isFinite(value)
);

/** Structural equality for the plain data objects used by entity operations. */
function isEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => isEqual(item, b[index]))
    );
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const key of keys) {
    if (!isEqual(x[key], y[key])) return false;
  }
  return true;
}

const DOF_INFO = {
  [Dof.Ux]: {
    key: 'ux',
    label: 'Ux',
    valueUnit: 'length',
    stiffnessUnit: 'translationalStiffness',
    defaultStiffness: 1_000_000,
  },
  [Dof.Uz]: {
    key: 'uz',
    label: 'Uz',
    valueUnit: 'length',
    stiffnessUnit: 'translationalStiffness',
    defaultStiffness: 1_000_000,
  },
  [Dof.Ry]: {
    key: 'ry',
    label: 'Ry',
    valueUnit: 'angle',
    stiffnessUnit: 'rotationalStiffness',
    defaultStiffness: 1_000_000,
  },
} as const satisfies Record<
  Dof,
  {
    key: string;
    label: string;
    valueUnit: Quantity;
    stiffnessUnit: Quantity;
    defaultStiffness: number;
  }
>;

type DofInfo = (typeof DOF_INFO)[Dof];
type DofLabel = DofInfo['label'];

const ALL_DOFS: readonly Dof[] = [Dof.Ux, Dof.Uz, Dof.Ry];

export type ConstraintMode = 'free' | 'fixed' | 'spring' | 'link';
type ActiveMode = Exclude<ConstraintMode, 'free'>;
type BCField = 'dirichlet' | 'spring' | 'dependent';
type DofEntry<F extends BCField> = NonNullable<NonNullable<BCData[F]>[Dof]>;

/** Where each mode is stored. Order = precedence when reading. */
const MODE_FIELD = {
  link: 'dependent',
  fixed: 'dirichlet',
  spring: 'spring',
} as const satisfies Record<ActiveMode, BCField>;

const ACTIVE_MODES: readonly ActiveMode[] = ['link', 'fixed', 'spring'];

export function isConstraintMode(value: unknown): value is ConstraintMode {
  return value === 'free' || ACTIVE_MODES.includes(value as ActiveMode);
}

export function constraintModeOf(
  bc: BCData | undefined,
  dof: Dof
): ConstraintMode {
  return (
    ACTIVE_MODES.find((mode) => bc?.[MODE_FIELD[mode]]?.[dof] !== undefined) ??
    'free'
  );
}

function setEntry<F extends BCField>(
  bc: BCData,
  field: F,
  dof: Dof,
  value: DofEntry<F> | undefined
): void {
  const map = {
    ...(bc[field] as Partial<Record<Dof, DofEntry<F>>> | undefined),
  };
  if (value === undefined) delete map[dof];
  else map[dof] = value;
  if (Object.keys(map).length > 0) {
    (bc as Record<BCField, unknown>)[field] = map;
  } else {
    delete bc[field];
  }
}

const INITIAL: Record<ActiveMode, (bc: BCData, dof: Dof) => void> = {
  fixed: (bc, dof) => setEntry(bc, 'dirichlet', dof, 0),
  spring: (bc, dof) =>
    setEntry(bc, 'spring', dof, { stiffness: DOF_INFO[dof].defaultStiffness }),
  link: (bc, dof) => {
    // Empty master id stays unresolved (and fails solve) until the user picks
    // one, rather than silently becoming a fixed DOF.
    setEntry(bc, 'dependent', dof, {
      masters: [{ nodeId: '', dof, coefficient: 1 }],
    });
  },
};

/** Replaces whatever constraint the DOF has with a fresh one of `mode`. */
function applyMode(bc: BCData, dof: Dof, mode: ConstraintMode) {
  for (const active of ACTIVE_MODES) {
    setEntry(bc, MODE_FIELD[active], dof, undefined);
  }
  if (mode !== 'free') INITIAL[mode](bc, dof);
}

function editBC(
  model: Model,
  nodeId: string,
  recipe: (draft: BCData) => void
): IOperation | null {
  const existing = model.boundaryConditions.get(nodeId);
  const before: BCData = existing ?? { nodeId, rotation: 0 };
  const next: BCData = structuredClone(before);
  recipe(next);

  if (isEqual(before, next)) return null;

  const isEmpty =
    !next.dirichlet && !next.spring && !next.dependent && !next.rotation;
  if (isEmpty) {
    return existing ? new RemoveBoundaryConditionOperation(nodeId) : null;
  }
  return existing
    ? new UpdateBoundaryConditionOperation(next)
    : new AddBoundaryConditionOperation(next);
}

export function tieConstraintPeerDofs(sourceDof: Dof): Dof[] {
  return ALL_DOFS.filter((dof) => dof !== sourceDof);
}

export function constraintSelfLinkedNodeId(
  nodeIds: readonly string[],
  dof: Dof,
  model: Model
): string | null {
  return (
    nodeIds.find(
      (id) =>
        model.boundaryConditions.get(id)?.dependent?.[dof]?.masters[0]
          ?.nodeId === id
    ) ?? null
  );
}

export function tieConstraintLinksTransaction(
  nodeIds: readonly string[],
  sourceDof: Dof,
  model: Model
): Transaction | null {
  const peers = tieConstraintPeerDofs(sourceDof);
  if (peers.length === 0) return null;

  const txn = new Transaction(`Tie ${DOF_INFO[sourceDof].label} links`);
  let count = 0;
  for (const nodeId of nodeIds) {
    const source = model.boundaryConditions.get(nodeId)?.dependent?.[sourceDof];
    const master = source?.masters[0];
    if (!source || !master?.nodeId) continue;

    const operation = editBC(model, nodeId, (bc) => {
      for (const dof of peers) {
        applyMode(bc, dof, 'free');
        setEntry(bc, 'dependent', dof, {
          masters: [
            {
              nodeId: master.nodeId,
              dof,
              coefficient: master.coefficient,
            },
          ],
        });
      }
    });
    if (!operation) continue;
    txn.addCommand(operation);
    count++;
  }
  return count > 0 ? txn : null;
}

function nodeLabel(model: Model, id: string): string {
  return model.nodes.get(id)?.name?.trim() || `#${id.slice(0, 8)}`;
}

function resolveNode(model: Model, value: string): Node | undefined {
  const key = value.trim();
  if (!key) return undefined;
  const byId = model.nodes.get(key);
  if (byId) return byId;
  let match: Node | undefined;
  for (const node of model.nodes.values()) {
    if ((node.name ?? '').trim() !== key) continue;
    if (match) return undefined;
    match = node;
  }
  return match;
}

function editNode(
  node: Node,
  recipe: (draft: ReturnType<Node['toData']>) => void
): IOperation | null {
  const before = node.toData();
  const next = structuredClone(before);
  recipe(next);
  return isEqual(before, next) ? null : new UpdateNodeOperation(next);
}

function constraintIds(key: DofInfo['key']) {
  const prefix = `node.constraint.${key}`;
  return {
    mode: `${prefix}.mode`,
    value: `${prefix}.value`,
    stiffness: `${prefix}.stiffness`,
    linkNode: `${prefix}.link.node`,
    linkDof: `${prefix}.link.dof`,
    linkCoefficient: `${prefix}.link.coefficient`,
    linkConstant: `${prefix}.link.constant`,
  } as const;
}

export interface ConstraintDofSpec {
  label: DofLabel;
  dof: Dof;
  valueUnit: Quantity;
  stiffnessUnit: Quantity;
  ids: Readonly<ReturnType<typeof constraintIds>>;
}

export const NODE_CONSTRAINT_DOFS: readonly ConstraintDofSpec[] = ALL_DOFS.map(
  (dof) => {
    const { key, label, valueUnit, stiffnessUnit } = DOF_INFO[dof];
    return {
      dof,
      label,
      valueUnit,
      stiffnessUnit,
      ids: constraintIds(key),
    };
  }
);

export const NODE_CONSTRAINT_ROTATION_ID = 'node.constraint.rotation';

export const NODE_CONSTRAINT_PROPERTY_IDS: readonly string[] = [
  ...NODE_CONSTRAINT_DOFS.flatMap((spec) => Object.values(spec.ids)),
  NODE_CONSTRAINT_ROTATION_ID,
];

function constraintProperties({
  dof,
  label,
  valueUnit,
  stiffnessUnit,
  ids,
}: ConstraintDofSpec): PropertyDescriptor[] {
  const section = 'Constraints';
  const bcOf = (node: Node, model: Model) =>
    model.boundaryConditions.get(node.id);
  const masterOf = (node: Node, model: Model) =>
    bcOf(node, model)?.dependent?.[dof]?.masters[0];

  /** Edit the first link master; a no-op if the DOF isn't linked. */
  const editMaster = (
    node: Node,
    model: Model,
    patch: Partial<DependentDofData['masters'][number]>
  ) =>
    editBC(model, node.id, (bc) => {
      const master = bc.dependent?.[dof]?.masters[0];
      if (master) Object.assign(master, patch);
    });

  return [
    textProp<Node>({
      id: ids.mode,
      label: `${label} mode`,
      section,
      get: (node, model) => constraintModeOf(bcOf(node, model), dof),
      set: (node, mode, model) =>
        isConstraintMode(mode)
          ? editBC(model, node.id, (bc) => {
              if (constraintModeOf(bc, dof) !== mode) {
                applyMode(bc, dof, mode);
              }
            })
          : null,
    }),
    numberProp<Node>({
      id: ids.value,
      label: `${label} prescribed`,
      section,
      unit: valueUnit,
      get: (node, model) => bcOf(node, model)?.dirichlet?.[dof] ?? 0,
      set: (node, value, model) =>
        editBC(model, node.id, (bc) => {
          if (bc.dirichlet?.[dof] !== undefined) {
            setEntry(bc, 'dirichlet', dof, value);
          }
        }),
    }),
    numberProp<Node>({
      id: ids.stiffness,
      label: `${label} stiffness`,
      section,
      unit: stiffnessUnit,
      get: (node, model) => bcOf(node, model)?.spring?.[dof]?.stiffness ?? 0,
      set: (node, value, model) =>
        editBC(model, node.id, (bc) => {
          const spring = bc.spring?.[dof];
          if (spring) spring.stiffness = Math.max(0, value);
        }),
    }),
    textProp<Node>({
      id: ids.linkNode,
      label: `${label} link node`,
      section,
      get: (node, model) => {
        const master = masterOf(node, model);
        return master?.nodeId ? nodeLabel(model, master.nodeId) : '';
      },
      set: (node, value, model) => {
        const target = resolveNode(model, value);
        return target ? editMaster(node, model, { nodeId: target.id }) : null;
      },
    }),
    textProp<Node>({
      id: ids.linkDof,
      label: `${label} link DOF`,
      section,
      get: (node, model) => {
        const master = masterOf(node, model);
        return master ? DOF_INFO[master.dof].label : label;
      },
      set: (node, value, model) => {
        const target = ALL_DOFS.find(
          (candidate) => DOF_INFO[candidate].label === value
        );
        return target === undefined
          ? null
          : editMaster(node, model, { dof: target });
      },
    }),
    numberProp<Node>({
      id: ids.linkCoefficient,
      label: `${label} link coefficient`,
      section,
      get: (node, model) => masterOf(node, model)?.coefficient ?? 1,
      set: (node, coefficient, model) =>
        editMaster(node, model, { coefficient }),
    }),
    numberProp<Node>({
      id: ids.linkConstant,
      label: `${label} link offset`,
      section,
      unit: valueUnit,
      get: (node, model) => bcOf(node, model)?.dependent?.[dof]?.constant ?? 0,
      set: (node, value, model) =>
        editBC(model, node.id, (bc) => {
          const dependent = bc.dependent?.[dof];
          if (!dependent) return;
          if (value === 0) delete dependent.constant;
          else dependent.constant = value;
        }),
    }),
  ];
}

const coordinate = (axis: 'x' | 'z') =>
  numberProp<Node>({
    id: `node.${axis}`,
    label: axis.toUpperCase(),
    section: 'Position',
    unit: 'length',
    get: (node) => node.pos[axis],
    set: (node, value) =>
      editNode(node, (data) => {
        data.coords = { ...data.coords, [axis]: value };
      }),
  });

const nodeProperties: readonly PropertyDescriptor[] = [
  textProp<Node>({
    id: 'common.name',
    label: 'Name',
    section: 'Identity',
    get: (node) => node.name ?? '',
    set: (node, value) =>
      editNode(node, (data) => {
        const name = value.trim();
        if (name) data.name = name;
        else delete data.name;
      }),
  }),
  coordinate('x'),
  coordinate('z'),
  ...NODE_CONSTRAINT_DOFS.flatMap(constraintProperties),
  numberProp<Node>({
    id: NODE_CONSTRAINT_ROTATION_ID,
    label: 'Rotation',
    section: 'Constraints',
    unit: 'angle',
    get: (node, model) => model.boundaryConditions.get(node.id)?.rotation ?? 0,
    set: (node, rotation, model) =>
      editBC(model, node.id, (bc) => {
        bc.rotation = rotation;
      }),
  }),
];

const elementEnd = (id: string, label: string, index: 0 | 1) =>
  textProp<Element>({
    id,
    label,
    section: 'Geometry',
    multi: 'hide',
    get: (element, model) => nodeLabel(model, element.nodeIDs[index]),
  });

// Elements are read-only for now: arcora has no UpdateElementOperation yet.
const elementProperties: readonly PropertyDescriptor[] = [
  numberProp<Element>({
    id: 'element.length',
    label: 'Length',
    section: 'Geometry',
    unit: 'length',
    multi: 'hide',
    get: (element) => element.length,
  }),
  elementEnd('element.start', 'Start', 0),
  elementEnd('element.end', 'End', 1),
];

const ADAPTERS_BY_KIND = {
  node: {
    kind: 'node',
    label: 'Node',
    plural: 'Nodes',
    accepts: (entity: unknown): entity is Node => entity instanceof Node,
    resolve: (model: Model, id: string) => model.nodes.get(id),
    properties: nodeProperties,
  },
  element: {
    kind: 'element',
    label: 'Element',
    plural: 'Elements',
    accepts: (entity: unknown): entity is Element => entity instanceof Element,
    resolve: (model: Model, id: string) => model.elements.get(id),
    properties: elementProperties,
  },
} satisfies Record<EntityKind, EntityAdapter>;

export const ADAPTERS: readonly EntityAdapter[] =
  Object.values(ADAPTERS_BY_KIND);

export function adapterByKind(kind: EntityKind): EntityAdapter {
  return ADAPTERS_BY_KIND[kind];
}

export function adapterFor(entity: unknown): EntityAdapter | undefined {
  return ADAPTERS.find((adapter) => adapter.accepts(entity));
}

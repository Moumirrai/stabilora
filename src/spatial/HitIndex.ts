import RBush from 'rbush';
import type {
  Element,
  Load,
  Model,
  Node,
  RepositoryChange,
  TransactionChanges,
} from '@stabilora/arcora';
import { pointShape, segmentShape, type HitShape } from './HitShapes';
import type { Box2, Vec2 } from './geometry';

export type PickEntity = Node | Element | Load;
export type HitResult = { entity: PickEntity };

export type HitKind = 'node' | 'element' | 'load';
export type HitPart = 'body' | 'label' | 'glyph' | 'outline' | 'infill';
export type BoxSelectionMode = 'touch' | 'inside';

export const HIT_LAYERS = {
  label: 0,
  glyph: 1,
  node: 2,
  element: 3,
  outline: 4,
  infill: 5,
} as const;

export interface HitEntry {
  shape: HitShape;
  entity: PickEntity;
  kind: HitKind;
  part: HitPart;
  layer: number;
  /** Higher order wins distance ties (later rendered wins). */
  order?: number;
  /** Include in `inside` marquee mode when the box intersects the shape. */
  selectOnIntersect?: boolean;
}

export type HitFilter = (entry: HitEntry) => boolean;

export function excludeParts(...parts: HitPart[]): HitFilter {
  const set = new Set(parts);
  return (entry) => !set.has(entry.part);
}

interface IndexedEntry extends HitEntry {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  order: number;
}

function indexEntry(entry: HitEntry, order: number): IndexedEntry {
  const { bounds } = entry.shape;
  return {
    ...entry,
    order: entry.order ?? order,
    minX: bounds.minX,
    minY: bounds.minZ,
    maxX: bounds.maxX,
    maxY: bounds.maxZ,
  };
}

function isModelChange(
  change: RepositoryChange
): change is RepositoryChange & { kind: 'node' | 'element' } {
  return change.kind === 'node' || change.kind === 'element';
}

export interface HitPickQuery {
  point: Vec2;
  tolerance: number;
  filter?: HitFilter;
}

export interface HitBoxQuery {
  box: Box2;
  mode: BoxSelectionMode;
  filter?: HitFilter;
}

export class HitIndex {
  readonly #tree = new RBush<IndexedEntry>();
  readonly #modelEntries = new Map<string, IndexedEntry>();
  #visualEntries: IndexedEntry[] = [];

  rebuildModel(model: Model): void {
    for (const item of this.#modelEntries.values()) this.#tree.remove(item);
    this.#modelEntries.clear();
    for (const node of model.nodes.values()) this.upsertNode(node.id, model);
    for (const element of model.elements.values()) {
      this.upsertElement(element.id, model);
    }
  }

  syncModel(changes: TransactionChanges, model: Model): void {
    for (const [, change] of changes.added) {
      if (isModelChange(change)) this.applyModelChange(change, model);
    }
    for (const [, change] of changes.changed) {
      if (isModelChange(change)) this.applyModelChange(change, model);
    }
    for (const [, change] of changes.removed) {
      if (!isModelChange(change)) continue;
      this.removeModelEntry(change.id);
      if (change.kind === 'node') this.refreshElementsForNode(change.id, model);
    }
  }

  setVisualEntries(entries: readonly HitEntry[]): void {
    for (const item of this.#visualEntries) this.#tree.remove(item);
    this.#visualEntries = entries.map((entry, order) => {
      const indexed = indexEntry(entry, order);
      this.#tree.insert(indexed);
      return indexed;
    });
  }

  pick({ point, tolerance, filter }: HitPickQuery): HitResult | undefined {
    const candidates = this.#tree.search({
      minX: point.x - tolerance,
      minY: point.z - tolerance,
      maxX: point.x + tolerance,
      maxY: point.z + tolerance,
    });

    let best: IndexedEntry | undefined;
    let bestDistance = Infinity;
    for (const entry of candidates) {
      if (filter && !filter(entry)) continue;
      const distance = entry.shape.distance(point);
      if (distance > tolerance) continue;
      if (
        !best ||
        entry.layer < best.layer ||
        (entry.layer === best.layer &&
          (distance < bestDistance - 1e-9 ||
            (Math.abs(distance - bestDistance) <= 1e-9 &&
              entry.order > best.order)))
      ) {
        best = entry;
        bestDistance = distance;
      }
    }
    return best ? { entity: best.entity } : undefined;
  }

  boxSelect({ box, mode, filter }: HitBoxQuery): PickEntity[] {
    const candidates = this.#tree.search({
      minX: box.minX,
      minY: box.minZ,
      maxX: box.maxX,
      maxY: box.maxZ,
    });
    const entities: PickEntity[] = [];
    const seen = new Set<PickEntity>();
    for (const entry of candidates) {
      if (filter && !filter(entry)) continue;
      const intersects =
        mode === 'inside' && !entry.selectOnIntersect
          ? entry.shape.containedBy(box)
          : entry.shape.intersectsBox(box);
      if (!intersects || seen.has(entry.entity)) continue;
      seen.add(entry.entity);
      entities.push(entry.entity);
    }
    return entities;
  }

  private applyModelChange(change: RepositoryChange, model: Model): void {
    if (change.kind === 'node') {
      this.upsertNode(change.id, model);
      this.refreshElementsForNode(change.id, model);
    } else if (change.kind === 'element') {
      this.upsertElement(change.id, model);
    }
  }

  private upsertNode(id: string, model: Model): void {
    this.removeModelEntry(id);
    const node = model.nodes.get(id);
    if (!node) return;
    this.insertModelEntry({
      shape: pointShape({ x: node.pos.x, z: node.pos.z }),
      entity: node,
      kind: 'node',
      part: 'body',
      layer: HIT_LAYERS.node,
      order: 0,
    });
  }

  private upsertElement(id: string, model: Model): void {
    this.removeModelEntry(id);
    const element = model.elements.get(id);
    if (!element) return;
    const a = model.nodes.get(element.nodeIDs[0]);
    const b = model.nodes.get(element.nodeIDs[1]);
    if (!a || !b) return;
    this.insertModelEntry({
      shape: segmentShape(
        { x: a.pos.x, z: a.pos.z },
        { x: b.pos.x, z: b.pos.z }
      ),
      entity: element,
      kind: 'element',
      part: 'body',
      layer: HIT_LAYERS.element,
      order: 0,
    });
  }

  private refreshElementsForNode(nodeId: string, model: Model): void {
    for (const element of model.elements.values()) {
      if (element.nodeIDs[0] === nodeId || element.nodeIDs[1] === nodeId) {
        this.upsertElement(element.id, model);
      }
    }
  }

  private insertModelEntry(entry: HitEntry): void {
    const indexed = indexEntry(entry, 0);
    this.#modelEntries.set(indexed.entity.id, indexed);
    this.#tree.insert(indexed);
  }

  private removeModelEntry(id: string): void {
    const existing = this.#modelEntries.get(id);
    if (!existing) return;
    this.#tree.remove(existing);
    this.#modelEntries.delete(id);
  }
}

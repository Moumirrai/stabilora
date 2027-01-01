import { describe, expect, it } from 'vitest';
import type { Model } from '@stabilora/arcora';
import { HitIndex, HIT_LAYERS, excludeParts } from './HitIndex';
import { pointShape, rectShape, segmentShape } from './HitShapes';

const node = { id: 'n1', pos: { x: 0, z: 0 } };
const node2 = { id: 'n2', pos: { x: 10, z: 0 } };
const element = { id: 'e1', nodeIDs: ['n1', 'n2'] as const };
const model = {
  nodes: new Map([
    [node.id, node],
    [node2.id, node2],
  ]),
  elements: new Map([[element.id, element]]),
} as unknown as Model;

function modelIndex(): HitIndex {
  const index = new HitIndex();
  index.rebuildModel(model);
  return index;
}

describe('HitIndex pick', () => {
  it('prioritizes nodes over elements regardless of distance', () => {
    const index = modelIndex();
    expect(index.pick({ point: { x: 0, z: 0 }, tolerance: 10 })?.entity).toBe(
      node
    );
  });

  it('applies filters before returning the lowest layer hit', () => {
    const index = modelIndex();
    expect(
      index.pick({
        point: { x: 0, z: 0 },
        tolerance: 10,
        filter: (entry) => entry.entity === element,
      })?.entity
    ).toBe(element);
  });

  it('updates connected elements when a node moves', () => {
    const index = new HitIndex();
    index.rebuildModel(model);
    const movedNode = { ...node, pos: { x: 0, z: 5 } };
    const movedModel = {
      nodes: new Map([
        [node.id, movedNode],
        [node2.id, node2],
      ]),
      elements: model.elements,
    } as unknown as Model;
    index.syncModel(
      {
        added: new Map(),
        changed: new Map([[node.id, { kind: 'node', id: node.id }]]),
        removed: new Map(),
      } as never,
      movedModel
    );
    expect(
      index.pick({ point: { x: 5, z: 2.5 }, tolerance: 0.1 })?.entity
    ).toBe(element);
  });

  it('uses layers and tie order for overlay shapes', () => {
    const index = new HitIndex();
    const entityA = { id: 'a' } as never;
    const entityB = { id: 'b' } as never;
    index.setVisualEntries([
      {
        shape: pointShape({ x: 0, z: 0 }),
        entity: entityA,
        kind: 'load',
        part: 'outline',
        layer: HIT_LAYERS.outline,
      },
      {
        shape: pointShape({ x: 0, z: 0 }),
        entity: entityA,
        kind: 'load',
        part: 'outline',
        layer: HIT_LAYERS.outline,
      },
      {
        shape: pointShape({ x: 0, z: 0 }),
        entity: entityB,
        kind: 'load',
        part: 'outline',
        layer: HIT_LAYERS.outline,
      },
    ]);
    expect(index.pick({ point: { x: 0, z: 0 }, tolerance: 1 })?.entity).toBe(
      entityB
    );
    expect(
      index.pick({
        point: { x: 0, z: 0 },
        tolerance: 1,
        filter: excludeParts('outline'),
      })
    ).toBeUndefined();
  });
});

describe('HitIndex box selection', () => {
  const box = { minX: 0, minZ: 0, maxX: 2, maxZ: 2 };
  const icon = { id: 'icon' } as never;
  const label = { id: 'label' } as never;

  function overlayIndex(): HitIndex {
    const index = new HitIndex();
    index.setVisualEntries([
      {
        shape: rectShape({ minX: 1, minZ: 1, maxX: 1.5, maxZ: 1.5 }),
        entity: label,
        kind: 'load',
        part: 'label',
        layer: HIT_LAYERS.label,
      },
      {
        shape: segmentShape({ x: 0, z: 0 }, { x: 3, z: 0 }),
        entity: icon,
        kind: 'load',
        part: 'outline',
        layer: HIT_LAYERS.outline,
        selectOnIntersect: true,
      },
    ]);
    return index;
  }

  it('lets callers exclude labels from box selection', () => {
    const index = overlayIndex();
    expect(index.boxSelect({ box, mode: 'touch' })).toEqual([label, icon]);
    expect(
      index.boxSelect({ box, mode: 'touch', filter: excludeParts('label') })
    ).toEqual([icon]);
  });

  it('honors intersect-only entries in inside mode', () => {
    const index = overlayIndex();
    expect(
      index.boxSelect({ box, mode: 'inside', filter: excludeParts('label') })
    ).toEqual([icon]);
  });
});

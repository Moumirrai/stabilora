import { describe, expect, it } from 'vitest';
import { HitIndex, HIT_LAYERS } from '../spatial/HitIndex';
import { rectShape } from '../spatial/HitShapes';
import type { Scene } from './Scene';
import {
  entitiesInSelectionBox,
  selectionBoxFromWorld,
  selectionBoxMode,
} from './boxSelection';

function createScene() {
  const nodes = new Map([
    ['n-in', { id: 'n-in', pos: { x: 1, z: 1 } }],
    ['n-in2', { id: 'n-in2', pos: { x: 2, z: 2 } }],
    ['n-out', { id: 'n-out', pos: { x: 3, z: 3 } }],
    ['n-a', { id: 'n-a', pos: { x: -1, z: 1 } }],
    ['n-b', { id: 'n-b', pos: { x: 3, z: 1 } }],
    ['n-c', { id: 'n-c', pos: { x: -1, z: 6 } }],
    ['n-d', { id: 'n-d', pos: { x: 6, z: -1 } }],
  ]);
  const elements = new Map([
    ['e-in', { id: 'e-in', nodeIDs: ['n-in', 'n-in2'] }],
    ['e-cross', { id: 'e-cross', nodeIDs: ['n-a', 'n-b'] }],
    ['e-miss', { id: 'e-miss', nodeIDs: ['n-c', 'n-d'] }],
  ]);
  const model = { nodes, elements };
  const hitIndex = new HitIndex();
  hitIndex.rebuildModel(model as never);
  return { hitIndex, model: model as unknown as Scene['model'] };
}

describe('box selection', () => {
  it('uses touch left-to-right and inside right-to-left', () => {
    expect(selectionBoxMode(10, 20)).toBe('touch');
    expect(selectionBoxMode(20, 10)).toBe('inside');
  });

  it('normalizes the world box', () => {
    expect(selectionBoxFromWorld({ x: 2, z: 5 }, { x: -1, z: 3 })).toEqual({
      minX: -1,
      maxX: 2,
      minZ: 3,
      maxZ: 5,
    });
  });

  it('selects contained entities in inside mode', () => {
    const { hitIndex, model } = createScene();
    const scene = { hitIndex, model } as unknown as Scene;
    const box = { minX: 0, minZ: 0, maxX: 2, maxZ: 2 };

    const ids = entitiesInSelectionBox(scene, box, 'inside').map(
      (entity) => entity.id
    );
    expect(new Set(ids)).toEqual(new Set(['n-in', 'n-in2', 'e-in']));
  });

  it('selects intersecting entities in touch mode with exact segment tests', () => {
    const { hitIndex, model } = createScene();
    const scene = { hitIndex, model } as unknown as Scene;
    const box = { minX: 0, minZ: 0, maxX: 2, maxZ: 2 };

    const ids = entitiesInSelectionBox(scene, box, 'touch').map(
      (entity) => entity.id
    );
    expect(new Set(ids)).toEqual(new Set(['n-in', 'n-in2', 'e-in', 'e-cross']));
  });

  it('ignores labels by default and allows opting them back in', () => {
    const { hitIndex, model } = createScene();
    const load = { id: 'load-a' } as never;
    hitIndex.setVisualEntries([
      {
        shape: rectShape({ minX: 1, minZ: 1, maxX: 1.5, maxZ: 1.5 }),
        entity: load,
        kind: 'load',
        part: 'label',
        layer: HIT_LAYERS.label,
      },
    ]);
    const scene = { hitIndex, model } as unknown as Scene;
    const box = { minX: 0, minZ: 0, maxX: 2, maxZ: 2 };

    const defaultIds = entitiesInSelectionBox(scene, box, 'touch').map(
      (entity) => entity.id
    );
    expect(defaultIds).not.toContain('load-a');

    const withLabels = entitiesInSelectionBox(
      scene,
      box,
      'touch',
      (entry) => entry.part === 'label'
    ).map((entity) => entity.id);
    expect(withLabels).toEqual(['load-a']);
  });
});

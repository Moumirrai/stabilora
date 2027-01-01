import type { Node } from '@stabilora/arcora';
import { describe, expect, it } from 'vitest';
import { HIT_LAYERS, HitIndex } from '../spatial/HitIndex';
import { collectLabelHitEntries } from './labelHitEntries';

describe('collectLabelHitEntries', () => {
  it('maps label rectangles to entity hit entries', () => {
    const node = { id: 'n1' } as unknown as Node;
    const entries = collectLabelHitEntries(
      [
        {
          entityId: node.id,
          bounds: { minX: 1, maxX: 2, minZ: 3, maxZ: 4 },
        },
        {
          entityId: 'missing',
          bounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1 },
        },
      ],
      new Map([[node.id, node]]),
      'node'
    );

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      entity: node,
      kind: 'node',
      part: 'label',
      layer: HIT_LAYERS.label,
    });

    const index = new HitIndex();
    index.setVisualEntries(entries);
    expect(
      index.pick({ point: { x: 1.5, z: 3.5 }, tolerance: 0 })?.entity
    ).toBe(node);
  });
});

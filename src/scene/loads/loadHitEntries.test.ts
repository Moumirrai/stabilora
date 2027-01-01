import { describe, expect, it } from 'vitest';
import type { Load } from '@stabilora/arcora';
import { HitIndex, excludeParts } from '../../spatial/HitIndex';
import type { LoadDisplay } from './collectLoadDisplay';
import { collectLoadHitEntries } from './loadHitEntries';

const style = {
  glyphSizePx: 22,
  glyphStrokePx: 2,
  envelopeThickness: 0,
};

function display(overrides: Partial<LoadDisplay>): LoadDisplay {
  return {
    envelopes: [],
    glyphs: [],
    labels: [],
    widthScale: 1,
    ...overrides,
  };
}

function load(id: string): Load {
  return { id } as unknown as Load;
}

function indexFor(
  displayValue: LoadDisplay,
  loadIds: string[],
  scale = 1
): HitIndex {
  const index = new HitIndex();
  const loads = new Map(loadIds.map((id) => [id, load(id)]));
  index.setVisualEntries(
    collectLoadHitEntries(displayValue, loads, [], scale, style)
  );
  return index;
}

describe('load glyph hits', () => {
  it('hits the stroke of the actual load glyph path', () => {
    const index = indexFor(
      display({
        glyphs: [
          { x: 0, z: 0, angle: 0, glyph: 'loadArrow', loadId: 'load-a' },
        ],
      }),
      ['load-a']
    );

    // loadArrow runs from 0.9 to 1.9 glyph units along +z.
    expect(
      index.pick({ point: { x: 0, z: 30 }, tolerance: 2 })?.entity.id
    ).toBe('load-a');
    expect(index.pick({ point: { x: 0, z: 0 }, tolerance: 2 })).toBeUndefined();
    expect(
      index.pick({ point: { x: 40, z: 30 }, tolerance: 2 })
    ).toBeUndefined();
  });

  it('accounts for rotation and screen-pixel size', () => {
    const index = indexFor(
      display({
        glyphs: [
          {
            x: 0,
            z: 0,
            angle: Math.PI / 2,
            glyph: 'loadArrow',
            loadId: 'load-a',
          },
        ],
      }),
      ['load-a']
    );

    expect(
      index.pick({ point: { x: -30, z: 0 }, tolerance: 2 })?.entity.id
    ).toBe('load-a');
    expect(
      index.pick({ point: { x: 0, z: 30 }, tolerance: 2 })
    ).toBeUndefined();
  });

  it('requires a load glyph to be contained in inside mode', () => {
    const index = indexFor(
      display({
        glyphs: [
          { x: 0, z: 0, angle: 0, glyph: 'loadArrow', loadId: 'load-a' },
        ],
      }),
      ['load-a']
    );

    const touchingTip = { minX: -5, minZ: 35, maxX: 5, maxZ: 45 };
    expect(index.boxSelect({ box: touchingTip, mode: 'inside' })).toEqual([]);

    const containing = { minX: -5, minZ: 18, maxX: 5, maxZ: 43 };
    expect(
      index
        .boxSelect({ box: containing, mode: 'inside' })
        .map((entity) => entity.id)
    ).toEqual(['load-a']);
  });
});

describe('load envelope hits', () => {
  const envelope = {
    start: [0, 0] as const,
    end: [10, 0] as const,
    widthStart: 2,
    widthEnd: 2,
    sStart: 0,
    sEnd: 10,
    loadId: 'load-a',
  };

  it('hits the baseline, offset edge and caps analytically', () => {
    const index = indexFor(display({ envelopes: [envelope] }), ['load-a']);
    const outlineOnly = excludeParts('infill');

    expect(
      index.pick({
        point: { x: 5, z: 0 },
        tolerance: 0.1,
        filter: outlineOnly,
      })?.entity.id
    ).toBe('load-a');
    expect(
      index.pick({
        point: { x: 5, z: 2 },
        tolerance: 0.1,
        filter: outlineOnly,
      })?.entity.id
    ).toBe('load-a');
    expect(
      index.pick({
        point: { x: 0, z: 1 },
        tolerance: 0.1,
        filter: outlineOnly,
      })?.entity.id
    ).toBe('load-a');
    expect(
      index.pick({
        point: { x: 5, z: 1 },
        tolerance: 0.1,
        filter: outlineOnly,
      })
    ).toBeUndefined();
  });

  it('hits the envelope interior without counting outside space', () => {
    const index = indexFor(display({ envelopes: [envelope] }), ['load-a']);

    expect(
      index.pick({ point: { x: 5, z: 1 }, tolerance: 0.1 })?.entity.id
    ).toBe('load-a');
    expect(
      index.pick({ point: { x: 5, z: 3 }, tolerance: 0.1 })
    ).toBeUndefined();
    expect(
      index.pick({ point: { x: 11, z: 1 }, tolerance: 0.1 })
    ).toBeUndefined();
  });

  it('uses the latest envelope for overlapping tie hits', () => {
    const index = indexFor(
      display({ envelopes: [envelope, { ...envelope, loadId: 'load-b' }] }),
      ['load-a', 'load-b']
    );

    expect(
      index.pick({ point: { x: 5, z: 0 }, tolerance: 0.1 })?.entity.id
    ).toBe('load-b');
    expect(
      index.pick({ point: { x: 5, z: 1 }, tolerance: 0.1 })?.entity.id
    ).toBe('load-b');
  });
});

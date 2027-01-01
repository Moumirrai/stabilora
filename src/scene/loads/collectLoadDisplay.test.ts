import { describe, expect, it } from 'vitest';
import { bodyAngleToward } from '../supports/supportOrientation';
import {
  collectLoadDisplay,
  type LoadDisplayModel,
} from './collectLoadDisplay';

function makeModel(options: {
  nodes: Record<string, [number, number]>;
  elements: Record<string, [string, string]>;
  loads: Record<string, Record<string, unknown> | undefined>[];
}): LoadDisplayModel {
  return {
    nodes: new Map(
      Object.entries(options.nodes).map(([id, [x, z]]) => [
        id,
        { pos: { x, z } },
      ])
    ),
    elements: new Map(
      Object.entries(options.elements).map(([id, nodeIDs]) => [
        id,
        { nodeIDs: nodeIDs as readonly [string, string] },
      ])
    ),
    loads: new Map(
      options.loads.flatMap((group) =>
        Object.entries(group)
          .filter(
            (entry): entry is [string, Record<string, unknown>] =>
              entry[1] !== undefined
          )
          .map(([id, load]) => [id, load] as const)
      )
    ),
  };
}

const baseNodes: Record<string, [number, number]> = {
  n1: [0, 0],
  n2: [10, 0],
  n3: [0, 10],
};

const baseElements: Record<string, [string, string]> = {
  e1: ['n1', 'n2'],
  e2: ['n1', 'n3'],
};

describe('collectLoadDisplay', () => {
  it('returns nothing without an active load case', () => {
    const model = makeModel({
      nodes: baseNodes,
      elements: baseElements,
      loads: [],
    });
    expect(collectLoadDisplay(model, null)).toEqual({
      envelopes: [],
      glyphs: [],
      labels: [],
      widthScale: 1,
    });
  });

  it('renders only loads from the active load case and skips missing targets', () => {
    const model = makeModel({
      nodes: baseNodes,
      elements: baseElements,
      loads: [
        {
          q: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            qx: 0,
            qz: 2,
          },
          inactive: {
            loadCaseID: 'LC2',
            elementID: 'e1',
            qx: 0,
            qz: 9,
          },
          missingElement: {
            loadCaseID: 'LC1',
            elementID: 'missing',
            qx: 0,
            qz: 3,
          },
          thermal: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            deltaTtop: 10,
            deltaTbottom: 0,
          },
        },
      ],
    });

    const result = collectLoadDisplay(model, 'LC1', { widthScale: 1 });
    expect(result.envelopes).toHaveLength(1);
    expect(result.envelopes[0]).toMatchObject({
      start: [0, 0],
      end: [10, 0],
      widthStart: 2,
      widthEnd: 2,
      pattern: 'arrows',
    });
    expect(result.glyphs).toHaveLength(0);
  });

  it('maps uniform qx onto local +z with direction from its sign', () => {
    const positive = collectLoadDisplay(
      makeModel({
        nodes: baseNodes,
        elements: baseElements,
        loads: [
          {
            a: {
              loadCaseID: 'LC1',
              elementID: 'e1',
              qx: 3,
              qz: 0,
            },
          },
        ],
      }),
      'LC1',
      { widthScale: 1 }
    );
    expect(positive.envelopes).toHaveLength(1);
    expect(positive.envelopes[0]).toMatchObject({
      widthStart: 3,
      widthEnd: 3,
      pattern: 'axialArrowsForward',
    });

    const negative = collectLoadDisplay(
      makeModel({
        nodes: baseNodes,
        elements: baseElements,
        loads: [
          {
            a: {
              loadCaseID: 'LC1',
              elementID: 'e1',
              qx: -3,
              qz: 0,
            },
          },
        ],
      }),
      'LC1',
      { widthScale: 1 }
    );
    expect(negative.envelopes).toHaveLength(1);
    expect(negative.envelopes[0]).toMatchObject({
      widthStart: 3,
      widthEnd: 3,
      pattern: 'axialArrowsBackward',
    });
  });

  it('splits a trapezoidal qx crossing into opposite arrow directions on +z', () => {
    const model = makeModel({
      nodes: baseNodes,
      elements: baseElements,
      loads: [
        {
          a: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            q1x: -2,
            q1z: 0,
            q2x: 4,
            q2z: 0,
          },
        },
      ],
    });

    const result = collectLoadDisplay(model, 'LC1', { widthScale: 1 });
    expect(result.envelopes).toHaveLength(2);

    const [backward, forward] = result.envelopes;
    expect(backward.pattern).toBe('axialArrowsBackward');
    expect(backward.widthStart).toBeCloseTo(2);
    expect(backward.widthEnd).toBe(0);
    expect(backward.end[0]).toBeCloseTo(10 / 3);
    expect(backward.sEnd).toBeCloseTo(10 / 3);
    expect(forward.pattern).toBe('axialArrowsForward');
    expect(forward.widthStart).toBe(0);
    expect(forward.widthEnd).toBeCloseTo(4);
    expect(forward.start[0]).toBeCloseTo(10 / 3);
    expect(forward.sStart).toBeCloseTo(10 / 3);

    for (const envelope of result.envelopes) {
      expect(envelope.widthStart).toBeGreaterThanOrEqual(0);
      expect(envelope.widthEnd).toBeGreaterThanOrEqual(0);
      expect(envelope.patternStart).toBe(0);
      expect(envelope.patternEnd).toBe(10);
    }
  });

  it('splits a trapezoidal qz crossing onto opposite sides of the element', () => {
    const model = makeModel({
      nodes: baseNodes,
      elements: baseElements,
      loads: [
        {
          a: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            q1x: 0,
            q1z: -2,
            q2x: 0,
            q2z: 2,
          },
        },
      ],
    });

    const result = collectLoadDisplay(model, 'LC1', { widthScale: 1 });
    expect(result.envelopes).toHaveLength(2);
    expect(result.envelopes[0]).toMatchObject({
      widthStart: -2,
      widthEnd: 0,
      pattern: 'arrows',
    });
    expect(result.envelopes[1]).toMatchObject({
      widthStart: 0,
      widthEnd: 2,
      pattern: 'arrows',
    });
  });

  it('converts point-on-span local forces to global directions and positions', () => {
    const model = makeModel({
      nodes: baseNodes,
      elements: baseElements,
      loads: [
        {
          p: {
            loadCaseID: 'LC1',
            elementID: 'e2',
            position: 0.25,
            Fx: 5,
            Fz: 2,
            My: 0,
          },
        },
      ],
    });

    const result = collectLoadDisplay(model, 'LC1', { widthScale: 1 });
    expect(result.envelopes).toHaveLength(0);
    expect(result.glyphs).toHaveLength(1);
    const glyph = result.glyphs[0];
    expect(glyph.x).toBeCloseTo(0);
    expect(glyph.z).toBeCloseTo(2.5);
    // local +z of a vertical member points global -x
    expect(glyph.glyph).toBe('loadArrow');
    expect(glyph.angle).toBeCloseTo(bodyAngleToward(2, -5));
  });

  it('emits force and moment glyphs for nodal and point loads', () => {
    const model = makeModel({
      nodes: baseNodes,
      elements: baseElements,
      loads: [
        {
          force: {
            loadCaseID: 'LC1',
            nodeID: 'n1',
            Fx: 3,
            Fz: -4,
            My: 0,
          },
          moment: {
            loadCaseID: 'LC1',
            nodeID: 'n2',
            Fx: 0,
            Fz: 0,
            My: 100,
          },
          zero: {
            loadCaseID: 'LC1',
            nodeID: 'n1',
            Fx: 0,
            Fz: 0,
            My: 0,
          },
          pointMoment: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            position: 0.5,
            Fx: 0,
            Fz: 0,
            My: -50,
          },
        },
      ],
    });

    const result = collectLoadDisplay(model, 'LC1', { widthScale: 1 });
    expect(result.glyphs).toHaveLength(3);

    const force = result.glyphs.find((glyph) => glyph.glyph === 'loadArrow');
    expect(force).toMatchObject({ x: 0, z: 0 });
    expect(force?.angle).toBeCloseTo(bodyAngleToward(-3, 4));

    const nodeMoment = result.glyphs.find(
      (glyph) => glyph.glyph === 'loadMomentCcw'
    );
    expect(nodeMoment).toMatchObject({ x: 10, z: 0, angle: 0 });

    const pointMoment = result.glyphs.find(
      (glyph) => glyph.glyph === 'loadMomentCw'
    );
    expect(pointMoment).toMatchObject({ x: 5, z: 0, angle: 0 });
  });

  it('derives one width scale from the largest load', () => {
    const model = makeModel({
      nodes: baseNodes,
      elements: baseElements,
      loads: [
        {
          a: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            qx: 0,
            qz: 4,
          },
        },
      ],
    });

    const result = collectLoadDisplay(model, 'LC1', { targetHeight: 2 });
    expect(result.widthScale).toBeCloseTo(0.5);
    expect(result.envelopes[0].widthStart).toBeCloseTo(2);
    expect(result.envelopes[0].widthEnd).toBeCloseTo(2);
  });

  it('keeps envelope height independent of loaded element length', () => {
    const shortModel = makeModel({
      nodes: { ...baseNodes, n2: [5, 0] },
      elements: baseElements,
      loads: [
        {
          a: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            qx: 0,
            qz: 4,
          },
        },
      ],
    });
    const longModel = makeModel({
      nodes: { ...baseNodes, n2: [20, 0] },
      elements: baseElements,
      loads: [
        {
          a: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            qx: 0,
            qz: 4,
          },
        },
      ],
    });

    const short = collectLoadDisplay(shortModel, 'LC1');
    const long = collectLoadDisplay(longModel, 'LC1');
    expect(short.widthScale).toBeCloseTo(long.widthScale);
    expect(short.envelopes[0].widthStart).toBeCloseTo(
      long.envelopes[0].widthStart
    );
    expect(short.envelopes[0].widthEnd).toBeCloseTo(long.envelopes[0].widthEnd);
  });

  it('stacks overlapping qx and qz envelopes on the same element', () => {
    const model = makeModel({
      nodes: baseNodes,
      elements: baseElements,
      loads: [
        {
          both: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            qx: 2,
            qz: 3,
          },
        },
      ],
    });

    const result = collectLoadDisplay(model, 'LC1', { widthScale: 1 });
    expect(result.envelopes).toHaveLength(2);
    expect(result.envelopes.map((envelope) => envelope.pattern)).toEqual([
      'axialArrowsForward',
      'arrows',
    ]);
  });

  it('emits value labels for nodal and point force and moment loads', () => {
    const model = makeModel({
      nodes: baseNodes,
      elements: baseElements,
      loads: [
        {
          force: {
            loadCaseID: 'LC1',
            nodeID: 'n1',
            Fx: 3,
            Fz: -4,
            My: 0,
          },
          moment: {
            loadCaseID: 'LC1',
            nodeID: 'n2',
            Fx: 0,
            Fz: 0,
            My: -100,
          },
          point: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            position: 0.5,
            Fx: 2,
            Fz: 0,
            My: 50,
          },
        },
      ],
    });

    const result = collectLoadDisplay(model, 'LC1', { widthScale: 1 });
    expect(result.labels).toHaveLength(4);
    expect(result.labels).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'force',
          value: 5,
          x: 0,
          z: 0,
        }),
        expect.objectContaining({
          kind: 'moment',
          value: 100,
          x: 10,
          z: 0,
          glyph: 'loadMomentCw',
        }),
        expect.objectContaining({
          kind: 'force',
          value: 2,
          x: 5,
          z: 0,
        }),
        expect.objectContaining({
          kind: 'moment',
          value: 50,
          x: 5,
          z: 0,
          glyph: 'loadMomentCcw',
        }),
      ])
    );
  });

  it('positions distributed labels on the outer envelope edge', () => {
    const model = makeModel({
      nodes: baseNodes,
      elements: baseElements,
      loads: [
        {
          uniformQz: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            qx: 0,
            qz: 4,
          },
          uniformQx: {
            loadCaseID: 'LC1',
            elementID: 'e2',
            qx: -2,
            qz: 0,
          },
          trapezoid: {
            loadCaseID: 'LC1',
            elementID: 'e1',
            q1x: 0,
            q1z: -3,
            q2x: 0,
            q2z: 6,
          },
        },
      ],
    });

    const result = collectLoadDisplay(model, 'LC1', { widthScale: 0.5 });
    const distributed = result.labels.filter(
      (label) => label.kind === 'distributed'
    );
    expect(distributed).toHaveLength(4);

    expect(distributed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          value: 4,
          x: 5,
          z: 2,
          outX: 0,
          outZ: 1,
        }),
        expect.objectContaining({
          value: 2,
          x: -1,
          z: 5,
          outX: -1,
          outZ: 0,
        }),
        expect.objectContaining({
          value: 3,
          x: 0,
          z: -1.5,
          outX: 0,
          outZ: -1,
        }),
        expect.objectContaining({
          value: 6,
          x: 10,
          z: 3,
          outX: 0,
          outZ: 1,
        }),
      ])
    );
  });
});

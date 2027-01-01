import { describe, expect, it } from 'vitest';
import {
  buildEnvelopeFromSamples,
  buildLinearEnvelope,
  buildSampledEnvelope,
} from './envelopeGeometry';

describe('envelopeGeometry', () => {
  it('builds a single linear envelope with a shared pattern domain', () => {
    const envelopes = buildLinearEnvelope({
      start: [0, 0],
      end: [10, 0],
      widthStart: -2,
      widthEnd: -1,
      color: [1, 0, 0],
      pattern: 'arrows',
    });

    expect(envelopes).toHaveLength(1);
    expect(envelopes[0]).toMatchObject({
      start: [0, 0],
      end: [10, 0],
      widthStart: -2,
      widthEnd: -1,
      sStart: 0,
      sEnd: 10,
      patternStart: 0,
      patternEnd: 10,
      pattern: 'arrows',
      capStart: true,
      capEnd: true,
    });
  });

  it('splits an interior zero crossing into consistent-sign envelopes', () => {
    const envelopes = buildEnvelopeFromSamples({
      start: [0, 0],
      end: [10, 0],
      samples: [
        { t: 0, width: -2 },
        { t: 1, width: 3 },
      ],
      color: [0, 0, 1],
    });

    expect(envelopes).toHaveLength(2);
    expect(envelopes[0].widthEnd).toBe(0);
    expect(envelopes[1].widthStart).toBe(0);
    expect(envelopes[0].end[0]).toBeCloseTo(4);
    expect(envelopes[0].sEnd).toBeCloseTo(4);
    expect(envelopes[1].start[0]).toBeCloseTo(4);
    expect(envelopes[0].capStart).toBe(true);
    expect(envelopes[0].capEnd).toBe(false);
    expect(envelopes[1].capStart).toBe(false);
    expect(envelopes[1].capEnd).toBe(true);
  });

  it('snaps a crossing near an endpoint so envelopes keep one sign', () => {
    const envelopes = buildEnvelopeFromSamples({
      start: [0, 0],
      end: [10, 0],
      samples: [
        { t: 0, width: -1e-10 },
        { t: 1, width: 1 },
      ],
      color: [0, 0, 1],
    });

    expect(envelopes).toHaveLength(1);
    expect(envelopes[0].widthStart).toBe(0);
    expect(envelopes[0].widthEnd).toBe(1);
  });

  it('merges exact breakpoints into the sampled positions', () => {
    const envelopes = buildSampledEnvelope({
      start: [0, 0],
      end: [10, 0],
      width: (t) => t,
      segments: 2,
      breakpoints: [0.3],
      color: [0, 0, 1],
    });

    expect(envelopes.map((envelope) => envelope.end[0])).toEqual([3, 5, 10]);
    expect(envelopes[0].widthEnd).toBeCloseTo(0.3);
    expect(envelopes[1].start[0]).toBeCloseTo(3);
  });

  it('keeps sampled envelopes continuous with a shared domain', () => {
    const envelopes = buildSampledEnvelope({
      start: [0, 0],
      end: [10, 0],
      width: (t) => 2 * t - 1,
      segments: 4,
      color: [0, 0, 1],
      pattern: 'hatch',
    });

    expect(envelopes.length).toBeGreaterThanOrEqual(4);
    for (const envelope of envelopes) {
      expect(envelope.widthStart * envelope.widthEnd).toBeGreaterThanOrEqual(0);
      expect(envelope.patternStart).toBe(0);
      expect(envelope.patternEnd).toBe(10);
    }
    expect(envelopes[0].capStart).toBe(true);
    expect(envelopes[envelopes.length - 1].capEnd).toBe(true);
    for (let i = 1; i < envelopes.length; i++) {
      expect(envelopes[i].start).toEqual(envelopes[i - 1].end);
      expect(envelopes[i].sStart).toBeCloseTo(envelopes[i - 1].sEnd);
      expect(envelopes[i].capStart).toBe(false);
      expect(envelopes[i - 1].capEnd).toBe(false);
    }
  });
});

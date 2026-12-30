import { describe, expect, it } from 'vitest';
import {
  buildEnvelopeFromSamples,
  buildLinearEnvelope,
  buildSampledEnvelope,
} from './envelopeGeometry';

describe('envelopeGeometry', () => {
  it('builds a single linear strip with a shared pattern domain', () => {
    const strips = buildLinearEnvelope({
      start: [0, 0],
      end: [10, 0],
      widthStart: -2,
      widthEnd: -1,
      color: [1, 0, 0],
      pattern: 'arrows',
    });

    expect(strips).toHaveLength(1);
    expect(strips[0]).toMatchObject({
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

  it('splits an interior zero crossing into consistent-sign strips', () => {
    const strips = buildEnvelopeFromSamples({
      start: [0, 0],
      end: [10, 0],
      samples: [
        { t: 0, width: -2 },
        { t: 1, width: 3 },
      ],
      color: [0, 0, 1],
    });

    expect(strips).toHaveLength(2);
    expect(strips[0].widthEnd).toBe(0);
    expect(strips[1].widthStart).toBe(0);
    expect(strips[0].end[0]).toBeCloseTo(4);
    expect(strips[0].sEnd).toBeCloseTo(4);
    expect(strips[1].start[0]).toBeCloseTo(4);
    expect(strips[0].capStart).toBe(true);
    expect(strips[0].capEnd).toBe(false);
    expect(strips[1].capStart).toBe(false);
    expect(strips[1].capEnd).toBe(true);
  });

  it('snaps a crossing near an endpoint so strips keep one sign', () => {
    const strips = buildEnvelopeFromSamples({
      start: [0, 0],
      end: [10, 0],
      samples: [
        { t: 0, width: -1e-10 },
        { t: 1, width: 1 },
      ],
      color: [0, 0, 1],
    });

    expect(strips).toHaveLength(1);
    expect(strips[0].widthStart).toBe(0);
    expect(strips[0].widthEnd).toBe(1);
  });

  it('merges exact breakpoints into the sampled positions', () => {
    const strips = buildSampledEnvelope({
      start: [0, 0],
      end: [10, 0],
      width: (t) => t,
      segments: 2,
      breakpoints: [0.3],
      color: [0, 0, 1],
    });

    expect(strips.map((strip) => strip.end[0])).toEqual([3, 5, 10]);
    expect(strips[0].widthEnd).toBeCloseTo(0.3);
    expect(strips[1].start[0]).toBeCloseTo(3);
  });

  it('keeps sampled strips continuous with a shared domain', () => {
    const strips = buildSampledEnvelope({
      start: [0, 0],
      end: [10, 0],
      width: (t) => 2 * t - 1,
      segments: 4,
      color: [0, 0, 1],
      pattern: 'hatch',
    });

    expect(strips.length).toBeGreaterThanOrEqual(4);
    for (const strip of strips) {
      expect(strip.widthStart * strip.widthEnd).toBeGreaterThanOrEqual(0);
      expect(strip.patternStart).toBe(0);
      expect(strip.patternEnd).toBe(10);
    }
    expect(strips[0].capStart).toBe(true);
    expect(strips[strips.length - 1].capEnd).toBe(true);
    for (let i = 1; i < strips.length; i++) {
      expect(strips[i].start).toEqual(strips[i - 1].end);
      expect(strips[i].sStart).toBeCloseTo(strips[i - 1].sEnd);
      expect(strips[i].capStart).toBe(false);
      expect(strips[i - 1].capEnd).toBe(false);
    }
  });
});

export type EnvelopePattern =
  | 'hatch'
  | 'arrows'
  | 'axialArrowsForward'
  | 'axialArrowsBackward'
  | 'none';
export type EnvelopePoint = readonly [number, number];
export type EnvelopeColor = readonly [number, number, number];

export interface Envelope {
  start: EnvelopePoint;
  end: EnvelopePoint;
  widthStart: number;
  widthEnd: number;
  sStart: number;
  sEnd: number;
  color?: EnvelopeColor;
  alpha?: number;
  pattern?: EnvelopePattern;
  capStart?: boolean;
  capEnd?: boolean;
  patternStart?: number;
  patternEnd?: number;
}

export interface EnvelopeAppearance {
  color?: EnvelopeColor;
  alpha?: number;
  pattern?: EnvelopePattern;
}

export interface EnvelopeSample {
  t: number;
  width: number;
}

export interface SampledEnvelopeOptions extends EnvelopeAppearance {
  start: EnvelopePoint;
  end: EnvelopePoint;
  samples: readonly EnvelopeSample[];
}

export interface LinearEnvelopeOptions extends EnvelopeAppearance {
  start: EnvelopePoint;
  end: EnvelopePoint;
  widthStart: number;
  widthEnd: number;
}

export interface EnvelopeFunctionOptions extends EnvelopeAppearance {
  start: EnvelopePoint;
  end: EnvelopePoint;
  width: (t: number) => number;
  segments?: number;
  breakpoints?: readonly number[];
}

export function buildEnvelopeFromSamples(
  options: SampledEnvelopeOptions
): Envelope[] {
  const { start, end, samples, color, alpha, pattern } = options;
  if (samples.length < 2) return [];

  const dx = end[0] - start[0];
  const dz = end[1] - start[1];
  const length = Math.hypot(dx, dz);
  if (length <= 1e-9) return [];

  const segments: { t0: number; w0: number; t1: number; w1: number }[] = [];
  const addSegment = (t0: number, w0: number, t1: number, w1: number) => {
    if (t1 - t0 <= 1e-9) return;
    if (Math.abs(w0) <= 1e-12) w0 = 0;
    if (Math.abs(w1) <= 1e-12) w1 = 0;
    if (w0 === 0 && w1 === 0) return;

    if (w0 * w1 < 0) {
      const tc =
        t0 + ((t1 - t0) * Math.abs(w0)) / (Math.abs(w0) + Math.abs(w1));
      if (tc > t0 + 1e-9 && tc < t1 - 1e-9) {
        addSegment(t0, w0, tc, 0);
        addSegment(tc, 0, t1, w1);
        return;
      }
      // The crossing is effectively at an endpoint; snap it so the envelope
      // keeps a consistent sign, as the vertex shader assumes.
      if (tc <= t0 + 1e-9) w0 = 0;
      else w1 = 0;
    }
    segments.push({ t0, w0, t1, w1 });
  };

  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    addSegment(a.t, a.width, b.t, b.width);
  }
  if (segments.length === 0) return [];

  return segments.map((segment, index) => {
    const { t0, w0, t1, w1 } = segment;
    return {
      start: [start[0] + dx * t0, start[1] + dz * t0] as const,
      end: [start[0] + dx * t1, start[1] + dz * t1] as const,
      widthStart: w0,
      widthEnd: w1,
      sStart: t0 * length,
      sEnd: t1 * length,
      color,
      alpha,
      pattern,
      capStart: index === 0,
      capEnd: index === segments.length - 1,
      patternStart: 0,
      patternEnd: length,
    };
  });
}

export function buildLinearEnvelope(
  options: LinearEnvelopeOptions
): Envelope[] {
  return buildEnvelopeFromSamples({
    ...options,
    samples: [
      { t: 0, width: options.widthStart },
      { t: 1, width: options.widthEnd },
    ],
  });
}

export function buildSampledEnvelope(
  options: EnvelopeFunctionOptions
): Envelope[] {
  const segments = Math.max(1, Math.floor(options.segments ?? 32));
  const ts = new Set<number>([0, 1]);
  for (let i = 0; i <= segments; i++) ts.add(i / segments);
  for (const t of options.breakpoints ?? []) {
    if (t > 0 && t < 1) ts.add(t);
  }
  const sorted = [...ts].sort((a, b) => a - b);
  const unique = sorted.filter((t, i) => i === 0 || t - sorted[i - 1] > 1e-9);
  return buildEnvelopeFromSamples({
    ...options,
    samples: unique.map((t) => ({ t, width: options.width(t) })),
  });
}

export interface EnvelopeOutlineSegment {
  start: EnvelopePoint;
  end: EnvelopePoint;
}

export function envelopeOutlineSegments(
  envelope: Envelope,
  widthScale = 1
): EnvelopeOutlineSegment[] {
  const [sx, sz] = envelope.start;
  const [ex, ez] = envelope.end;
  const dx = ex - sx;
  const dz = ez - sz;
  const len = Math.hypot(dx, dz);
  if (len <= 1e-9) return [];

  const nx = -dz / len;
  const nz = dx / len;
  const w0 = envelope.widthStart * widthScale;
  const w1 = envelope.widthEnd * widthScale;
  const e0x = sx + nx * w0;
  const e0z = sz + nz * w0;
  const e1x = ex + nx * w1;
  const e1z = ez + nz * w1;

  const segments: EnvelopeOutlineSegment[] = [
    { start: [sx, sz], end: [ex, ez] },
  ];
  if (Math.abs(w0) > 1e-9 || Math.abs(w1) > 1e-9) {
    segments.push({ start: [e0x, e0z], end: [e1x, e1z] });
  }
  if (envelope.capStart !== false && Math.abs(w0) > 1e-9) {
    segments.push({ start: [e0x, e0z], end: [sx, sz] });
  }
  if (envelope.capEnd !== false && Math.abs(w1) > 1e-9) {
    segments.push({ start: [e1x, e1z], end: [ex, ez] });
  }
  return segments;
}

export interface EnvelopeBounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export function envelopeBounds(
  envelope: Envelope,
  widthScale = 1
): EnvelopeBounds {
  const [sx, sz] = envelope.start;
  const [ex, ez] = envelope.end;
  const dx = ex - sx;
  const dz = ez - sz;
  const len = Math.hypot(dx, dz);
  const nx = len > 1e-9 ? -dz / len : 0;
  const nz = len > 1e-9 ? dx / len : 1;
  const w0 = envelope.widthStart * widthScale;
  const w1 = envelope.widthEnd * widthScale;
  const x0 = sx + nx * w0;
  const z0 = sz + nz * w0;
  const x1 = ex + nx * w1;
  const z1 = ez + nz * w1;
  return {
    minX: Math.min(sx, ex, x0, x1),
    minZ: Math.min(sz, ez, z0, z1),
    maxX: Math.max(sx, ex, x0, x1),
    maxZ: Math.max(sz, ez, z0, z1),
  };
}

export function pointInEnvelope(
  px: number,
  pz: number,
  envelope: Envelope
): boolean {
  const [sx, sz] = envelope.start;
  const [ex, ez] = envelope.end;
  const dx = ex - sx;
  const dz = ez - sz;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-18) return false;
  const len = Math.sqrt(lenSq);
  const t = ((px - sx) * dx + (pz - sz) * dz) / lenSq;
  if (t < 0 || t > 1) return false;
  const nx = -dz / len;
  const nz = dx / len;
  const lateral = (px - sx) * nx + (pz - sz) * nz;
  const width =
    envelope.widthStart + (envelope.widthEnd - envelope.widthStart) * t;
  return (
    lateral >= Math.min(0, width) - 1e-9 && lateral <= Math.max(0, width) + 1e-9
  );
}

import {
  distancePoint,
  distancePointSegment,
  segmentIntersectsBox,
  type Box2,
  type Vec2,
} from './geometry';
import {
  envelopeOutlineSegments,
  envelopeStripBounds,
  pointInEnvelopeStrip,
  type EnvelopeStrip,
} from '../viewport/rendering/primitives/envelopeGeometry';

export interface HitShape {
  readonly bounds: Box2;
  /** Shortest distance from the pointer to the visible shape; 0 when inside. */
  distance(point: Vec2): number;
  intersectsBox(box: Box2): boolean;
  containedBy(box: Box2): boolean;
}

export interface PolylineSegment {
  start: Vec2;
  end: Vec2;
}

function boxContains(outer: Box2, inner: Box2): boolean {
  return (
    inner.minX >= outer.minX &&
    inner.maxX <= outer.maxX &&
    inner.minZ >= outer.minZ &&
    inner.maxZ <= outer.maxZ
  );
}

function boxIntersects(a: Box2, b: Box2): boolean {
  return (
    a.minX <= b.maxX && a.maxX >= b.minX && a.minZ <= b.maxZ && a.maxZ >= b.minZ
  );
}

function pointInBox(point: Vec2, box: Box2): boolean {
  return (
    point.x >= box.minX &&
    point.x <= box.maxX &&
    point.z >= box.minZ &&
    point.z <= box.maxZ
  );
}

function expandBox(box: Box2, pad: number): Box2 {
  if (pad === 0) return box;
  return {
    minX: box.minX - pad,
    maxX: box.maxX + pad,
    minZ: box.minZ - pad,
    maxZ: box.maxZ + pad,
  };
}

export function pointShape(point: Vec2): HitShape {
  const bounds: Box2 = {
    minX: point.x,
    maxX: point.x,
    minZ: point.z,
    maxZ: point.z,
  };
  return {
    bounds,
    distance: (p) => distancePoint(p, point),
    intersectsBox: (box) => pointInBox(point, box),
    containedBy: (box) => pointInBox(point, box),
  };
}

export function segmentShape(a: Vec2, b: Vec2): HitShape {
  const bounds: Box2 = {
    minX: Math.min(a.x, b.x),
    maxX: Math.max(a.x, b.x),
    minZ: Math.min(a.z, b.z),
    maxZ: Math.max(a.z, b.z),
  };
  return {
    bounds,
    distance: (p) => distancePointSegment(p, a, b),
    intersectsBox: (box) => segmentIntersectsBox(a, b, box),
    containedBy: (box) => pointInBox(a, box) && pointInBox(b, box),
  };
}

export function polylineShape(
  segments: readonly PolylineSegment[],
  halfWidth = 0
): HitShape {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const segment of segments) {
    minX = Math.min(minX, segment.start.x, segment.end.x);
    minZ = Math.min(minZ, segment.start.z, segment.end.z);
    maxX = Math.max(maxX, segment.start.x, segment.end.x);
    maxZ = Math.max(maxZ, segment.start.z, segment.end.z);
  }
  const bounds: Box2 =
    segments.length > 0
      ? {
          minX: minX - halfWidth,
          maxX: maxX + halfWidth,
          minZ: minZ - halfWidth,
          maxZ: maxZ + halfWidth,
        }
      : { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };

  return {
    bounds,
    distance: (point) => {
      let best = Infinity;
      for (const segment of segments) {
        best = Math.min(
          best,
          distancePointSegment(point, segment.start, segment.end)
        );
      }
      return Math.max(0, best - halfWidth);
    },
    intersectsBox: (box) => {
      const expanded = expandBox(box, halfWidth);
      return segments.some((segment) =>
        segmentIntersectsBox(segment.start, segment.end, expanded)
      );
    },
    containedBy: (box) => boxContains(box, bounds),
  };
}

export function rectShape(rect: Box2): HitShape {
  const bounds: Box2 = {
    minX: rect.minX,
    maxX: rect.maxX,
    minZ: rect.minZ,
    maxZ: rect.maxZ,
  };
  return {
    bounds,
    distance: (point) => {
      const dx = Math.max(bounds.minX - point.x, 0, point.x - bounds.maxX);
      const dz = Math.max(bounds.minZ - point.z, 0, point.z - bounds.maxZ);
      return Math.hypot(dx, dz);
    },
    intersectsBox: (box) => boxIntersects(bounds, box),
    containedBy: (box) => boxContains(box, bounds),
  };
}

/** Filled area of an envelope strip, excluding its outline stroke. */
export function stripInfillShape(strip: EnvelopeStrip): HitShape {
  const b = envelopeStripBounds(strip);
  const bounds: Box2 = {
    minX: b.minX,
    maxX: b.maxX,
    minZ: b.minZ,
    maxZ: b.maxZ,
  };
  return {
    bounds,
    distance: (point) =>
      pointInEnvelopeStrip(point.x, point.z, strip) ? 0 : Infinity,
    intersectsBox: (box) => {
      for (const segment of envelopeOutlineSegments(strip)) {
        if (
          segmentIntersectsBox(
            { x: segment.start[0], z: segment.start[1] },
            { x: segment.end[0], z: segment.end[1] },
            box
          )
        ) {
          return true;
        }
      }
      const corners: readonly [number, number][] = [
        [box.minX, box.minZ],
        [box.maxX, box.minZ],
        [box.maxX, box.maxZ],
        [box.minX, box.maxZ],
      ];
      return corners.some(([x, z]) => pointInEnvelopeStrip(x, z, strip));
    },
    containedBy: (box) => boxContains(box, bounds),
  };
}

export function stripOutlineShape(
  strip: EnvelopeStrip,
  halfWidth = 0
): HitShape {
  return polylineShape(
    envelopeOutlineSegments(strip).map((segment) => ({
      start: { x: segment.start[0], z: segment.start[1] },
      end: { x: segment.end[0], z: segment.end[1] },
    })),
    halfWidth
  );
}

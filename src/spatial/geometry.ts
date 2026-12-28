export interface Vec2 {
  x: number;
  z: number;
}

export function distancePoint(p: Vec2, q: Vec2): number {
  const dx = p.x - q.x;
  const dz = p.z - q.z;
  return Math.hypot(dx, dz);
}

export function testPoint(p: Vec2, target: Vec2, tolerance: number): boolean {
  return distancePoint(p, target) <= tolerance;
}

export function distancePointSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lenSq = dx * dx + dz * dz;
  if (lenSq === 0) return distancePoint(p, a);
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lenSq)
  );
  return distancePoint(p, { x: a.x + t * dx, z: a.z + t * dz });
}

export function testLineSegment(
  p: Vec2,
  a: Vec2,
  b: Vec2,
  tolerance: number
): boolean {
  return distancePointSegment(p, a, b) <= tolerance;
}

export interface Box2 {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export function segmentIntersectsBox(a: Vec2, b: Vec2, box: Box2): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const p = [-dx, dx, -dz, dz];
  const q = [a.x - box.minX, box.maxX - a.x, a.z - box.minZ, box.maxZ - a.z];

  for (let i = 0; i < 4; i++) {
    const pi = p[i]!;
    const qi = q[i]!;
    if (pi === 0) {
      if (qi < 0) return false;
      continue;
    }
    const r = qi / pi;
    if (pi < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
  }
  return true;
}

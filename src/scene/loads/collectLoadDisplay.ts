import {
  buildLinearEnvelope,
  type Envelope,
} from '../../viewport/rendering/primitives/envelopeGeometry';
import type { GlyphInstance } from '../../viewport/rendering/glyphs/instance';
import type { LoadGlyphName } from '../../viewport/rendering/glyphs/loadGlyphs';
import { bodyAngleToward } from '../supports/supportOrientation';

const EPSILON = 1e-9;
const DEFAULT_TARGET_HEIGHT = 1;

export interface LoadDisplayPoint {
  x: number;
  z: number;
}

export interface LoadDisplayNode {
  pos: LoadDisplayPoint;
}

export interface LoadDisplayElement {
  nodeIDs: readonly [string, string];
}

export interface LoadDisplayModel {
  nodes: ReadonlyMap<string, LoadDisplayNode>;
  elements: ReadonlyMap<string, LoadDisplayElement>;
  loads: ReadonlyMap<string, unknown>;
}

export interface LoadDisplayOptions {
  widthScale?: number;
  targetHeight?: number;
}

export interface LoadForceLabel {
  loadId: string;
  kind: 'force';
  value: number;
  x: number;
  z: number;
  angle: number;
}

export interface LoadMomentLabel {
  loadId: string;
  kind: 'moment';
  value: number;
  x: number;
  z: number;
  glyph: 'loadMomentCcw' | 'loadMomentCw';
}

export interface LoadDistributedLabel {
  loadId: string;
  kind: 'distributed';
  value: number;
  x: number;
  z: number;
  outX: number;
  outZ: number;
}

export type LoadLabelDatum =
  | LoadForceLabel
  | LoadMomentLabel
  | LoadDistributedLabel;

export type LoadDisplayEnvelope = Envelope & { loadId: string };
export type LoadDisplayGlyph = GlyphInstance<LoadGlyphName> & {
  loadId: string;
};

export interface LoadDisplay {
  envelopes: LoadDisplayEnvelope[];
  glyphs: LoadDisplayGlyph[];
  labels: LoadLabelDatum[];
  widthScale: number;
}

interface ElementGeometry {
  start: [number, number];
  end: [number, number];
  dirX: number;
  dirZ: number;
}

interface DistributedLoad {
  q1x: number;
  q1z: number;
  q2x: number;
  q2z: number;
  uniform: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readNumbers(
  load: Record<string, unknown>,
  keys: readonly string[]
): number[] | null {
  const values = keys.map((key) => load[key]);
  return values.every((value): value is number => Number.isFinite(value))
    ? values
    : null;
}

function readDistributed(
  load: Record<string, unknown>
): DistributedLoad | null {
  const uniform = readNumbers(load, ['qx', 'qz']);
  if (uniform) {
    const [qx, qz] = uniform;
    return { q1x: qx, q1z: qz, q2x: qx, q2z: qz, uniform: true };
  }
  const linear = readNumbers(load, ['q1x', 'q1z', 'q2x', 'q2z']);
  if (!linear) return null;
  const [q1x, q1z, q2x, q2z] = linear;
  return { q1x, q1z, q2x, q2z, uniform: false };
}

function getElementGeometry(
  model: LoadDisplayModel,
  elementID: string
): ElementGeometry | null {
  const element = model.elements.get(elementID);
  if (!element) return null;
  const a = model.nodes.get(element.nodeIDs[0]);
  const b = model.nodes.get(element.nodeIDs[1]);
  if (!a || !b) return null;
  const dx = b.pos.x - a.pos.x;
  const dz = b.pos.z - a.pos.z;
  const length = Math.hypot(dx, dz);
  if (!(length > EPSILON)) return null;
  return {
    start: [a.pos.x, a.pos.z],
    end: [b.pos.x, b.pos.z],
    dirX: dx / length,
    dirZ: dz / length,
  };
}

function pointAt({ start, end }: ElementGeometry, t: number): [number, number] {
  return [start[0] * (1 - t) + end[0] * t, start[1] * (1 - t) + end[1] * t];
}

function appendDistributedLabels(
  loadId: string,
  labels: LoadLabelDatum[],
  geometry: ElementGeometry,
  q1: number,
  q2: number,
  uniform: boolean,
  widthScale: number,
  axis: 'axial' | 'transverse'
): void {
  const samples: [number, number][] = uniform
    ? [[0.5, q1]]
    : [
        [0, q1],
        [1, q2],
      ];
  for (const [t, q] of samples) {
    if (Math.abs(q) <= EPSILON) continue;
    const side = axis === 'axial' ? 1 : Math.sign(q);
    const outX = -geometry.dirZ * side;
    const outZ = geometry.dirX * side;
    const h = Math.abs(q) * widthScale;
    const [x, z] = pointAt(geometry, t);
    labels.push({
      loadId,
      kind: 'distributed',
      value: Math.abs(q),
      x: x + outX * h,
      z: z + outZ * h,
      outX: outX + 0,
      outZ: outZ + 0,
    });
  }
}

function appendForce(
  loadId: string,
  out: LoadDisplayGlyph[],
  labels: LoadLabelDatum[],
  x: number,
  z: number,
  gx: number,
  gz: number
): void {
  if (!Number.isFinite(gx) || !Number.isFinite(gz)) return;
  const magnitude = Math.hypot(gx, gz);
  if (magnitude <= EPSILON) return;
  const angle = bodyAngleToward(-gx, -gz);
  out.push({ x, z, angle, glyph: 'loadArrow', loadId });
  labels.push({ loadId, kind: 'force', value: magnitude, x, z, angle });
}

function appendMoment(
  loadId: string,
  out: LoadDisplayGlyph[],
  labels: LoadLabelDatum[],
  x: number,
  z: number,
  my: number
): void {
  if (!Number.isFinite(my) || Math.abs(my) <= EPSILON) return;
  const glyph = my >= 0 ? 'loadMomentCcw' : 'loadMomentCw';
  out.push({ x, z, angle: 0, glyph, loadId });
  labels.push({ loadId, kind: 'moment', value: Math.abs(my), x, z, glyph });
}

function appendTransverseEnvelope(
  loadId: string,
  out: LoadDisplayEnvelope[],
  geometry: ElementGeometry,
  qStart: number,
  qEnd: number,
  widthScale: number
): void {
  if (Math.abs(qStart) <= EPSILON && Math.abs(qEnd) <= EPSILON) {
    return;
  }
  for (const envelope of buildLinearEnvelope({
    start: geometry.start,
    end: geometry.end,
    widthStart: qStart * widthScale,
    widthEnd: qEnd * widthScale,
    pattern: 'arrows',
  })) {
    out.push({ ...envelope, loadId });
  }
}

function appendAxialEnvelope(
  loadId: string,
  out: LoadDisplayEnvelope[],
  geometry: ElementGeometry,
  qStart: number,
  qEnd: number,
  widthScale: number
): void {
  if (Math.abs(qStart) <= EPSILON && Math.abs(qEnd) <= EPSILON) {
    return;
  }
  // Split on the signed values first, then fold every envelope onto local +z.
  const signed = buildLinearEnvelope({
    start: geometry.start,
    end: geometry.end,
    widthStart: qStart * widthScale,
    widthEnd: qEnd * widthScale,
  });
  for (const envelope of signed) {
    const positive = envelope.widthStart + envelope.widthEnd >= 0;
    out.push({
      ...envelope,
      loadId,
      widthStart: Math.abs(envelope.widthStart),
      widthEnd: Math.abs(envelope.widthEnd),
      pattern: positive ? 'axialArrowsForward' : 'axialArrowsBackward',
    });
  }
}

export function collectLoadDisplay(
  model: LoadDisplayModel,
  loadCaseId: string | null,
  options: LoadDisplayOptions = {}
): LoadDisplay {
  if (!loadCaseId)
    return { envelopes: [], glyphs: [], labels: [], widthScale: 1 };

  const activeLoads: [string, Record<string, unknown>][] = [];
  for (const [loadId, value] of model.loads) {
    if (!isRecord(value)) continue;
    if (value.loadCaseID !== loadCaseId) continue;
    activeLoads.push([loadId, value]);
  }

  let maxMagnitude = 0;
  const trackScale = (magnitude: number) => {
    maxMagnitude = Math.max(maxMagnitude, Math.abs(magnitude));
  };
  for (const [, load] of activeLoads) {
    if (typeof load.nodeID === 'string' || typeof load.elementID !== 'string') {
      continue;
    }
    const d = readDistributed(load);
    if (d) [d.q1x, d.q1z, d.q2x, d.q2z].forEach(trackScale);
  }

  const targetHeight = options.targetHeight ?? DEFAULT_TARGET_HEIGHT;
  const widthScale =
    options.widthScale ??
    (maxMagnitude > EPSILON ? targetHeight / maxMagnitude : 1);

  const envelopes: LoadDisplayEnvelope[] = [];
  const glyphs: LoadDisplayGlyph[] = [];
  const labels: LoadLabelDatum[] = [];

  for (const [loadId, load] of activeLoads) {
    if (typeof load.nodeID === 'string') {
      const force = readNumbers(load, ['Fx', 'Fz']);
      if (!force) continue;
      const node = model.nodes.get(load.nodeID);
      if (!node) continue;
      const [fx, fz] = force;
      appendForce(loadId, glyphs, labels, node.pos.x, node.pos.z, fx, fz);
      const my = typeof load.My === 'number' ? load.My : 0;
      appendMoment(loadId, glyphs, labels, node.pos.x, node.pos.z, my);
      continue;
    }

    if (typeof load.elementID !== 'string') continue;
    const geometry = getElementGeometry(model, load.elementID);
    if (!geometry) continue;

    const point = readNumbers(load, ['position', 'Fx', 'Fz']);
    if (point) {
      const [position, fx, fz] = point;
      if (position < 0 || position > 1) continue;
      const [x, z] = pointAt(geometry, position);
      const gx = fx * geometry.dirX + fz * -geometry.dirZ;
      const gz = fx * geometry.dirZ + fz * geometry.dirX;
      appendForce(loadId, glyphs, labels, x, z, gx, gz);
      const my = typeof load.My === 'number' ? load.My : 0;
      appendMoment(loadId, glyphs, labels, x, z, my);
      continue;
    }

    const d = readDistributed(load);
    if (!d) continue;
    appendAxialEnvelope(loadId, envelopes, geometry, d.q1x, d.q2x, widthScale);
    appendTransverseEnvelope(
      loadId,
      envelopes,
      geometry,
      d.q1z,
      d.q2z,
      widthScale
    );
    appendDistributedLabels(
      loadId,
      labels,
      geometry,
      d.q1x,
      d.q2x,
      d.uniform,
      widthScale,
      'axial'
    );
    appendDistributedLabels(
      loadId,
      labels,
      geometry,
      d.q1z,
      d.q2z,
      d.uniform,
      widthScale,
      'transverse'
    );
  }

  return { envelopes, glyphs, labels, widthScale };
}

import {
  excludeParts,
  type BoxSelectionMode,
  type HitFilter,
  type PickEntity,
} from '../spatial/HitIndex';
import type { Box2, Vec2 } from '../spatial/geometry';
import type { Scene } from './Scene';

export type { BoxSelectionMode };

export function selectionBoxMode(
  originScreenX: number,
  currentScreenX: number
): BoxSelectionMode {
  return currentScreenX >= originScreenX ? 'touch' : 'inside';
}

export function selectionBoxFromWorld(a: Vec2, b: Vec2): Box2 {
  return {
    minX: Math.min(a.x, b.x),
    maxX: Math.max(a.x, b.x),
    minZ: Math.min(a.z, b.z),
    maxZ: Math.max(a.z, b.z),
  };
}

const DEFAULT_BOX_FILTER = excludeParts('label');

export function entitiesInSelectionBox(
  scene: Scene,
  box: Box2,
  mode: BoxSelectionMode,
  filter: HitFilter = DEFAULT_BOX_FILTER
): PickEntity[] {
  return scene.hitIndex.boxSelect({ box, mode, filter });
}

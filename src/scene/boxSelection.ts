import { SpatialItemType } from '../spatial/ISpatialItem';
import type { PickEntity } from '../spatial/hitTest';
import {
  segmentIntersectsBox,
  type Box2,
  type Vec2,
} from '../spatial/geometry';
import type { Scene } from './Scene';

export type BoxSelectionMode = 'touch' | 'inside';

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

export function entitiesInSelectionBox(
  scene: Scene,
  box: Box2,
  mode: BoxSelectionMode
): PickEntity[] {
  const query = {
    minX: box.minX,
    minY: box.minZ,
    maxX: box.maxX,
    maxY: box.maxZ,
  };
  const items =
    mode === 'inside'
      ? scene.spatialIndex.searchContained(query)
      : scene.spatialIndex.search(query);
  const entities: PickEntity[] = [];

  for (const item of items) {
    if (item.type === SpatialItemType.Node) {
      const node = scene.model.nodes.get(item.id);
      if (node) entities.push(node);
      continue;
    }

    const element = scene.model.elements.get(item.id);
    if (!element) continue;
    if (mode === 'inside') {
      entities.push(element);
      continue;
    }
    const a = scene.model.nodes.get(element.nodeIDs[0]);
    const b = scene.model.nodes.get(element.nodeIDs[1]);
    if (a && b && segmentIntersectsBox(a.pos, b.pos, box)) {
      entities.push(element);
    }
  }
  return entities;
}

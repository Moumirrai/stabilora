import {
  HIT_LAYERS,
  type HitEntry,
  type HitKind,
  type PickEntity,
} from '../spatial/HitIndex';
import { rectShape } from '../spatial/HitShapes';
import type { LabelHitRect } from './StaticLabelBinding';

export function collectLabelHitEntries<T extends PickEntity>(
  labelRects: readonly LabelHitRect[],
  entities: ReadonlyMap<string, T>,
  kind: HitKind
): HitEntry[] {
  const entries: HitEntry[] = [];
  for (const rect of labelRects) {
    const entity = entities.get(rect.entityId);
    if (!entity) continue;
    entries.push({
      shape: rectShape(rect.bounds),
      entity,
      kind,
      part: 'label',
      layer: HIT_LAYERS.label,
    });
  }
  return entries;
}

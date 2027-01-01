import type { Box2 } from '../spatial/geometry';
import type { LabelLayer } from '../viewport/rendering/labels/LabelLayer';
import type { LabelOptions } from '../viewport/rendering/labels/labelSystem';

export interface LabelHitRect {
  entityId: string;
  bounds: Box2;
}

type StaticLabelOptions = Omit<LabelOptions, 'id' | 'state'>;

/** Tracks static labels belonging to an entity kind for state and hit queries. */
export class StaticLabelBinding {
  private readonly labels: LabelLayer;
  private readonly entityByLabel = new Map<string, string>();
  private stateOf: (entityId: string) => number = () => 0;

  constructor(labels: LabelLayer) {
    this.labels = labels;
  }

  upsert(labelId: string, entityId: string, options: StaticLabelOptions): void {
    this.entityByLabel.set(labelId, entityId);
    this.labels.system.addStatic({
      ...options,
      id: labelId,
      state: this.stateOf(entityId),
    });
  }

  remove(labelId: string): void {
    if (!this.entityByLabel.delete(labelId)) return;
    this.labels.system.removeStatic(labelId);
  }

  clear(): boolean {
    if (this.entityByLabel.size === 0) return false;
    for (const labelId of this.entityByLabel.keys()) {
      this.labels.system.removeStatic(labelId);
    }
    this.entityByLabel.clear();
    return true;
  }

  setStateOf(stateOf: (entityId: string) => number): void {
    this.stateOf = stateOf;
  }

  updateStates(stateOf: (entityId: string) => number): void {
    this.setStateOf(stateOf);
    const system = this.labels.system;
    for (const [labelId, entityId] of this.entityByLabel) {
      system.setStaticState(labelId, stateOf(entityId));
    }
    this.labels.requestRender();
  }

  getHitRects(scale: number): LabelHitRect[] {
    const bounds = this.labels.system.staticLabelBounds(scale, (id) =>
      this.entityByLabel.has(id)
    );
    const rects: LabelHitRect[] = [];
    for (const item of bounds) {
      const entityId = this.entityByLabel.get(item.id);
      if (entityId) rects.push({ entityId, bounds: item.bounds });
    }
    return rects;
  }
}

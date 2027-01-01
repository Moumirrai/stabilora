import type { ViewportEngine } from '../viewport/ViewportEngine';
import type { LabelLayer } from '../viewport/rendering/labels/LabelLayer';
import {
  MOMENT_OUTER,
  REACTION_TIP,
} from '../viewport/rendering/glyphs/reactionGlyphs';
import {
  DEFAULT_LOAD_COLOR,
  DEFAULT_LOAD_GLYPH_SIZE,
} from '../viewport/rendering/primitives/loadStyle';
import type { Box2 } from '../spatial/geometry';
import type { LoadLabelDatum } from './loads/collectLoadDisplay';
import { units } from '../units/conversion.svelte';

export const LOAD_LABEL_CHANNEL = 3;

export interface LoadLabelHitRect {
  loadId: string;
  bounds: Box2;
}

const SQRT1_2 = Math.SQRT1_2;
const LABEL_MARGIN_PX = 10;

function formatLoad(value: number, kind: LoadLabelDatum['kind']): string {
  let display: number;
  let unit: string;
  switch (kind) {
    case 'force':
      display = units.force.toDisplay(value);
      unit = units.force.unit;
      break;
    case 'moment':
      display = units.moment.toDisplay(value);
      unit = units.moment.unit;
      break;
    case 'distributed':
      display = units.translationalStiffness.toDisplay(value);
      unit = units.translationalStiffness.unit;
      break;
  }
  return `${Math.abs(display).toFixed(units.precision)} ${unit}`;
}

export class LoadLabels {
  readonly #labels: LabelLayer;
  readonly #viewport: ViewportEngine;
  readonly #unsubscribe: () => void;
  #data: readonly LoadLabelDatum[] = [];
  readonly #sizePx = DEFAULT_LOAD_GLYPH_SIZE;
  readonly #color: [number, number, number, number] = [
    DEFAULT_LOAD_COLOR[0],
    DEFAULT_LOAD_COLOR[1],
    DEFAULT_LOAD_COLOR[2],
    1,
  ];
  #activeIds: string[] = [];
  readonly #loadIdByLabel = new Map<string, string>();
  #stateOf: (loadId: string) => number = () => 0;
  #disposed = false;
  #dirty = true;
  #lastScale = -1;
  #lastUnitsKey = '';

  constructor(labels: LabelLayer, viewport: ViewportEngine) {
    this.#labels = labels;
    this.#viewport = viewport;
    this.#unsubscribe = viewport.onBeforeRender.subscribe(
      this.#handleBeforeRender
    );
  }

  update(
    data: readonly LoadLabelDatum[],
    stateOf?: (loadId: string) => number
  ): void {
    if (this.#disposed) return;
    if (stateOf) this.#stateOf = stateOf;
    if (data.length === 0) {
      this.clear();
      return;
    }
    this.#data = data;
    this.#dirty = true;
    this.#labels.requestRender();
  }

  updateStates(stateOf: (loadId: string) => number): void {
    if (this.#disposed) return;
    this.#stateOf = stateOf;
    const system = this.#labels.system;
    for (const [labelId, loadId] of this.#loadIdByLabel) {
      system.setStaticState(labelId, stateOf(loadId));
    }
    this.#labels.requestRender();
  }

  clear(): void {
    if (this.#disposed) return;
    this.#data = [];
    this.#dirty = true;
    this.#flushEmpty();
    this.#labels.requestRender();
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#unsubscribe();
    this.#data = [];
    this.#flushEmpty();
    this.#labels.requestRender();
  }

  readonly #handleBeforeRender = () => {
    this.#push();
  };

  #push(): void {
    if (this.#disposed) return;
    const scale = this.#viewport.camera.getState().scale || 1;
    const unitsKey = `${units.force.unit}:${units.moment.unit}:${units.translationalStiffness.unit}:${units.precision}`;
    if (
      !this.#dirty &&
      scale === this.#lastScale &&
      unitsKey === this.#lastUnitsKey
    ) {
      return;
    }
    if (this.#data.length === 0) {
      this.#flushEmpty();
      this.#lastScale = scale;
      this.#lastUnitsKey = unitsKey;
      return;
    }
    const marginWorld = LABEL_MARGIN_PX / scale;
    const system = this.#labels.system;
    this.#clearStaticLabels();
    for (let i = 0; i < this.#data.length; i++) {
      const datum = this.#data[i];
      const id = `load-label-${i}`;
      this.#loadIdByLabel.set(id, datum.loadId);
      if (datum.kind === 'force') {
        const bx = -Math.sin(datum.angle);
        const bz = Math.cos(datum.angle);
        const t = (REACTION_TIP * this.#sizePx) / scale + marginWorld;
        const horizontal = Math.abs(bx) >= Math.abs(bz);
        system.addStatic({
          id,
          text: formatLoad(datum.value, datum.kind),
          anchor: { x: datum.x + bx * t, y: datum.z + bz * t },
          color: this.#color,
          rotation: 0,
          channel: LOAD_LABEL_CHANNEL,
          state: this.#stateOf(datum.loadId),
          alignX: horizontal ? (bx >= 0 ? 'left' : 'right') : 'center',
          alignY: horizontal ? 'middle' : bz >= 0 ? 'top' : 'bottom',
        });
      } else if (datum.kind === 'moment') {
        const m = (MOMENT_OUTER * this.#sizePx) / scale + marginWorld;
        const east = datum.glyph === 'loadMomentCcw';
        const sx = east ? 1 : -1;
        system.addStatic({
          id,
          text: formatLoad(datum.value, datum.kind),
          anchor: {
            x: datum.x + sx * m * SQRT1_2,
            y: datum.z - m * SQRT1_2,
          },
          color: this.#color,
          rotation: 0,
          channel: LOAD_LABEL_CHANNEL,
          state: this.#stateOf(datum.loadId),
          alignX: east ? 'left' : 'right',
          alignY: 'middle',
        });
      } else {
        const horizontal = Math.abs(datum.outX) >= Math.abs(datum.outZ);
        system.addStatic({
          id,
          text: formatLoad(datum.value, datum.kind),
          anchor: {
            x: datum.x + datum.outX * marginWorld,
            y: datum.z + datum.outZ * marginWorld,
          },
          color: this.#color,
          rotation: 0,
          channel: LOAD_LABEL_CHANNEL,
          state: this.#stateOf(datum.loadId),
          alignX: horizontal ? (datum.outX >= 0 ? 'left' : 'right') : 'center',
          alignY: horizontal ? 'middle' : datum.outZ >= 0 ? 'top' : 'bottom',
        });
      }
      this.#activeIds.push(id);
    }
    system.prepareRender();
    this.#dirty = false;
    this.#lastScale = scale;
    this.#lastUnitsKey = unitsKey;
  }

  getHitRects(): LoadLabelHitRect[] {
    if (this.#disposed) return [];
    this.#push();
    const scale = this.#viewport.camera.getState().scale || 1;
    const bounds = this.#labels.system.staticLabelBounds(scale, (id) =>
      this.#loadIdByLabel.has(id)
    );
    const rects: LoadLabelHitRect[] = [];
    for (const item of bounds) {
      const loadId = this.#loadIdByLabel.get(item.id);
      if (loadId) rects.push({ loadId, bounds: item.bounds });
    }
    return rects;
  }

  #clearStaticLabels(): void {
    if (this.#activeIds.length === 0) return;
    const system = this.#labels.system;
    for (const id of this.#activeIds) system.removeStatic(id);
    this.#activeIds = [];
    this.#loadIdByLabel.clear();
  }

  #flushEmpty(): void {
    if (this.#activeIds.length === 0) return;
    this.#clearStaticLabels();
    this.#labels.system.prepareRender();
  }
}

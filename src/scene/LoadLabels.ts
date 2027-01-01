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
import type { LoadLabelDatum } from './loads/collectLoadDisplay';
import { units } from '../units/conversion.svelte';
import { StaticLabelBinding, type LabelHitRect } from './StaticLabelBinding';

export const LOAD_LABEL_CHANNEL = 3;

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
  readonly #binding: StaticLabelBinding;
  #disposed = false;
  #dirty = true;
  #lastScale = -1;
  #lastUnitsKey = '';

  constructor(labels: LabelLayer, viewport: ViewportEngine) {
    this.#labels = labels;
    this.#viewport = viewport;
    this.#binding = new StaticLabelBinding(labels);
    this.#unsubscribe = viewport.onBeforeRender.subscribe(
      this.#handleBeforeRender
    );
  }

  update(
    data: readonly LoadLabelDatum[],
    stateOf?: (loadId: string) => number
  ): void {
    if (this.#disposed) return;
    if (stateOf) this.#binding.setStateOf(stateOf);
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
    this.#binding.updateStates(stateOf);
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
    this.#binding.clear();
    for (let i = 0; i < this.#data.length; i++) {
      const datum = this.#data[i];
      const id = `load-label-${i}`;
      if (datum.kind === 'force') {
        const bx = -Math.sin(datum.angle);
        const bz = Math.cos(datum.angle);
        const t = (REACTION_TIP * this.#sizePx) / scale + marginWorld;
        const horizontal = Math.abs(bx) >= Math.abs(bz);
        this.#binding.upsert(id, datum.loadId, {
          text: formatLoad(datum.value, datum.kind),
          anchor: { x: datum.x + bx * t, y: datum.z + bz * t },
          color: this.#color,
          rotation: 0,
          channel: LOAD_LABEL_CHANNEL,
          alignX: horizontal ? (bx >= 0 ? 'left' : 'right') : 'center',
          alignY: horizontal ? 'middle' : bz >= 0 ? 'top' : 'bottom',
        });
      } else if (datum.kind === 'moment') {
        const m = (MOMENT_OUTER * this.#sizePx) / scale + marginWorld;
        const east = datum.glyph === 'loadMomentCcw';
        const sx = east ? 1 : -1;
        this.#binding.upsert(id, datum.loadId, {
          text: formatLoad(datum.value, datum.kind),
          anchor: {
            x: datum.x + sx * m * SQRT1_2,
            y: datum.z - m * SQRT1_2,
          },
          color: this.#color,
          rotation: 0,
          channel: LOAD_LABEL_CHANNEL,
          alignX: east ? 'left' : 'right',
          alignY: 'middle',
        });
      } else {
        const horizontal = Math.abs(datum.outX) >= Math.abs(datum.outZ);
        this.#binding.upsert(id, datum.loadId, {
          text: formatLoad(datum.value, datum.kind),
          anchor: {
            x: datum.x + datum.outX * marginWorld,
            y: datum.z + datum.outZ * marginWorld,
          },
          color: this.#color,
          rotation: 0,
          channel: LOAD_LABEL_CHANNEL,
          alignX: horizontal ? (datum.outX >= 0 ? 'left' : 'right') : 'center',
          alignY: horizontal ? 'middle' : datum.outZ >= 0 ? 'top' : 'bottom',
        });
      }
    }
    system.prepareRender();
    this.#dirty = false;
    this.#lastScale = scale;
    this.#lastUnitsKey = unitsKey;
  }

  getHitRects(): LabelHitRect[] {
    if (this.#disposed) return [];
    this.#push();
    const scale = this.#viewport.camera.getState().scale || 1;
    return this.#binding.getHitRects(scale);
  }

  #flushEmpty(): void {
    if (!this.#binding.clear()) return;
    this.#labels.system.prepareRender();
  }
}

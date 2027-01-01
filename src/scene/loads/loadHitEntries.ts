import type { Load } from '@stabilora/arcora';
import { HIT_LAYERS, type HitEntry } from '../../spatial/HitIndex';
import {
  polylineShape,
  rectShape,
  stripInfillShape,
  stripOutlineShape,
} from '../../spatial/HitShapes';
import { LOAD_GLYPH_DEFS } from '../../viewport/rendering/glyphs/loadGlyphs';
import {
  DEFAULT_LOAD_GLYPH_SIZE,
  DEFAULT_LOAD_GLYPH_STROKE,
} from '../../viewport/rendering/primitives/loadStyle';
import { LOAD_ENVELOPE_STYLE } from '../../viewport/rendering/primitives/envelopeStyle';
import type { LoadLabelHitRect } from '../LoadLabels';
import type { LoadDisplay, LoadDisplayGlyph } from './collectLoadDisplay';

export interface LoadHitStyle {
  glyphSizePx: number;
  glyphStrokePx: number;
  envelopeThickness: number;
}

function glyphEntry(
  glyph: LoadDisplayGlyph,
  load: Load,
  scale: number,
  style: LoadHitStyle
): HitEntry {
  const size = style.glyphSizePx;
  const cos = Math.cos(glyph.angle);
  const sin = Math.sin(glyph.angle);
  const toWorld = (x: number, y: number) => {
    const lx = x * size;
    const ly = y * size;
    return {
      x: glyph.x + (lx * cos - ly * sin) / scale,
      z: glyph.z + (lx * sin + ly * cos) / scale,
    };
  };
  const segments = LOAD_GLYPH_DEFS[glyph.glyph].map(([x0, y0, x1, y1]) => ({
    start: toWorld(x0, y0),
    end: toWorld(x1, y1),
  }));
  return {
    shape: polylineShape(segments, style.glyphStrokePx / (2 * scale)),
    entity: load,
    kind: 'load',
    part: 'glyph',
    layer: HIT_LAYERS.glyph,
    selectOnIntersect: true,
  };
}

export function collectLoadHitEntries(
  display: LoadDisplay,
  loads: ReadonlyMap<string, Load>,
  labelRects: readonly LoadLabelHitRect[],
  scale: number,
  style: Partial<LoadHitStyle> = {}
): HitEntry[] {
  const resolvedStyle: LoadHitStyle = {
    glyphSizePx: style.glyphSizePx ?? DEFAULT_LOAD_GLYPH_SIZE,
    glyphStrokePx: style.glyphStrokePx ?? DEFAULT_LOAD_GLYPH_STROKE,
    envelopeThickness:
      style.envelopeThickness ?? LOAD_ENVELOPE_STYLE.thickness,
  };
  const entries: HitEntry[] = [];
  const outlineHalfWidth = resolvedStyle.envelopeThickness / (2 * scale);

  for (const rect of labelRects) {
    const load = loads.get(rect.loadId);
    if (!load) continue;
    entries.push({
      shape: rectShape(rect.bounds),
      entity: load,
      kind: 'load',
      part: 'label',
      layer: HIT_LAYERS.label,
    });
  }

  for (const glyph of display.glyphs) {
    const load = loads.get(glyph.loadId);
    if (!load) continue;
    entries.push(glyphEntry(glyph, load, scale, resolvedStyle));
  }

  for (const strip of display.strips) {
    const load = loads.get(strip.loadId);
    if (!load) continue;
    entries.push({
      shape: stripOutlineShape(strip, outlineHalfWidth),
      entity: load,
      kind: 'load',
      part: 'outline',
      layer: HIT_LAYERS.outline,
      selectOnIntersect: true,
    });
    entries.push({
      shape: stripInfillShape(strip),
      entity: load,
      kind: 'load',
      part: 'infill',
      layer: HIT_LAYERS.infill,
      selectOnIntersect: true,
    });
  }

  return entries;
}

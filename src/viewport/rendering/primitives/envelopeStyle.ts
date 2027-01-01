import type { EnvelopeColor } from './envelopeGeometry';

export interface EnvelopeStyle {
  patternSpacing: number;
  snapRatio: number;
  thickness: number;
  arrowHeadLength: number;
  arrowHeadWidth: number;
  patternSize: number;
  widthScale: number;
  fillOpacity: number;
  fillColor: EnvelopeColor | null;
}

export const LOAD_ENVELOPE_STYLE: EnvelopeStyle = {
  patternSpacing: 28,
  snapRatio: 2,
  thickness: 1.25,
  arrowHeadLength: 6,
  arrowHeadWidth: 5.5,
  patternSize: 1.5,
  widthScale: 1,
  fillOpacity: 0.05,
  fillColor: null,
};

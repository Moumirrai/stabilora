import { REACTION_GLYPH_DEFS } from './reactionGlyphs';

export const LOAD_GLYPH_DEFS = {
  loadArrow: REACTION_GLYPH_DEFS.reactionArrow,
  loadMomentCcw: REACTION_GLYPH_DEFS.reactionMomentCcw,
  loadMomentCw: REACTION_GLYPH_DEFS.reactionMomentCw,
} as const;

export type LoadGlyphName = keyof typeof LOAD_GLYPH_DEFS;

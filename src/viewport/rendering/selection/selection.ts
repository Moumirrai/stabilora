import { UniformGroup } from 'pixi.js';
import { SelState } from './SelState';

export const SELECTION_STYLE = {
  selectColor: [1.0, 0.8, 0.0],
  highlightColor: [1.0, 0.85, 0.0],
  highlightMix: 0.35,
  glowIntensity: 0.35,
  glowRadiusPx: 3,
  ghostAlpha: 0.35,
} as const;

export const SELECTION_UNIFORMS = new UniformGroup({
  uSelectColor: {
    value: [...SELECTION_STYLE.selectColor],
    type: 'vec3<f32>',
  },
  uHighlightColor: {
    value: [...SELECTION_STYLE.highlightColor],
    type: 'vec3<f32>',
  },
  uHighlightMix: { value: SELECTION_STYLE.highlightMix, type: 'f32' },
  uGlowIntensity: { value: SELECTION_STYLE.glowIntensity, type: 'f32' },
  uGlowRadiusPx: { value: SELECTION_STYLE.glowRadiusPx, type: 'f32' },
  uGhostAlpha: { value: SELECTION_STYLE.ghostAlpha, type: 'f32' },
});

const FRAGMENT_PRECISION = 'precision highp float;';

const SELECTION_FRAGMENT_GLSL = `
uniform vec3 uSelectColor;
uniform vec3 uHighlightColor;
uniform float uHighlightMix;
uniform float uGlowIntensity;
uniform float uGlowRadiusPx;
uniform float uGhostAlpha;

bool stateSelected(float state) {
    return (int(state + 0.5) & ${SelState.Selected}) != 0;
}

bool stateHighlighted(float state) {
    return (int(state + 0.5) & ${SelState.Highlighted}) != 0;
}

bool stateGhost(float state) {
    return (int(state + 0.5) & ${SelState.Ghost}) != 0;
}

vec3 applyStateColor(vec3 baseColor, float state) {
    vec3 color = stateSelected(state) ? uSelectColor : baseColor;
    if (stateHighlighted(state)) {
        color = mix(color, uHighlightColor, uHighlightMix);
    }
    return color;
}

float stateGlow(float edgeDistancePx, float state) {
    if (!stateHighlighted(state)) return 0.0;
    return uGlowIntensity *
        exp(-max(edgeDistancePx, 0.0) / max(uGlowRadiusPx, 0.01));
}

// Takes a state-resolved color, item coverage and glow coverage.
// Returns premultiplied RGBA with ghost state applied last.
vec4 composeStateOutput(
    vec3 color,
    float coverage,
    float glow,
    float state
) {
    float alpha = coverage + glow * (1.0 - coverage);
    vec3 premultiplied = color * coverage +
        uHighlightColor * glow * (1.0 - coverage);
    vec4 outColor = vec4(premultiplied, alpha);
    if (stateGhost(state)) outColor *= uGhostAlpha;
    return outColor;
}
`;

export function injectSelectionFragment(source: string): string {
  if (!source.includes(FRAGMENT_PRECISION)) {
    throw new Error('Fragment shader is missing highp float precision');
  }
  return source.replace(
    FRAGMENT_PRECISION,
    `${FRAGMENT_PRECISION}\n${SELECTION_FRAGMENT_GLSL}`
  );
}

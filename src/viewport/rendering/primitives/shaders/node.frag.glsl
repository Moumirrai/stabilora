#version 300 es
precision highp float;

in float vState;
out vec4 fragColor;

uniform float uPointSize;
uniform vec3 uNodeColor;

#define FILL_RADIUS 0.5
#define GLOW_PADDING 24.0

void main() {
    vec2 coord = gl_PointCoord * 2.0 - 1.0;
    float dist = length(coord);

    float spritePx = (uPointSize + GLOW_PADDING) / 2.0;
    float fillPx = FILL_RADIUS * uPointSize / 2.0;
    float fillRadius = fillPx / spritePx;

    float aa = 1.0 / spritePx;
    float fillAlpha = 1.0 - smoothstep(fillRadius - aa, fillRadius, dist);

    float distPx = dist * spritePx;
    float glowAlpha = stateGlow(distPx - fillPx, vState);
    glowAlpha *= 1.0 - smoothstep(0.8, 1.0, dist);

    vec3 nodeColor = applyStateColor(uNodeColor, vState);
    vec4 outColor = composeStateOutput(
        nodeColor,
        fillAlpha,
        glowAlpha,
        vState
    );
    if (outColor.a <= 0.0) discard;

    fragColor = outColor;
}

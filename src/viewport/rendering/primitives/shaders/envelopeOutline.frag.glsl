#version 300 es
precision highp float;

in vec2 vWorld;
flat in vec2 vStart;
flat in vec2 vEnd;
flat in vec4 vColor;
in float vState;

out vec4 fragColor;

uniform float uCameraScale;
uniform float uOutlineThickness;

void main() {
    vec2 pa = vWorld - vStart;
    vec2 ba = vEnd - vStart;
    float baLenSq = max(dot(ba, ba), 1e-12);
    float t = clamp(dot(pa, ba) / baLenSq, 0.0, 1.0);
    float dist = length(pa - ba * t) * uCameraScale;

    float halfStroke = uOutlineThickness * 0.5;
    float cov = clamp(halfStroke + 0.5 - dist, 0.0, 1.0);
    float ink = cov * vColor.a;
    float glow = stateGlow(dist - halfStroke, vState);
    vec3 color = applyStateColor(vColor.rgb, vState);
    vec4 outColor = composeStateOutput(color, ink, glow, vState);
    if (outColor.a <= 0.001) discard;

    fragColor = outColor;
}

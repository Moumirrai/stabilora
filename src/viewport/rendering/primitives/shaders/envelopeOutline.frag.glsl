#version 300 es
precision highp float;

in vec2 vWorld;
flat in vec2 vStart;
flat in vec2 vEnd;
flat in vec4 vColor;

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
    float alpha = cov * vColor.a;
    if (alpha <= 0.001) discard;

    fragColor = vec4(vColor.rgb * alpha, alpha);
}

#version 300 es
precision highp float;

in vec2 aExtrude;
in vec2 aStart;
in vec2 aEnd;
in vec2 aWidth;
in vec2 aS;
in vec4 aColor;
in float aPattern;
in vec2 aPatternDomain;
in float aState;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform float uCameraScale;
uniform float uEnvelopeWidthScale;

out vec2 vWorld;
flat out vec2 vStart;
flat out vec2 vEnd;
flat out vec2 vWidths;
flat out vec2 vS;
flat out vec4 vColor;
flat out float vPattern;
flat out vec2 vPatternDomain;
out float vState;

void main() {
    float u = aExtrude.x * 0.5 + 0.5;
    float v = aExtrude.y * 0.5 + 0.5;

    vec2 ba = aEnd - aStart;
    float len = length(ba);
    vec2 dir = len > 1e-9 ? ba / len : vec2(1.0, 0.0);
    vec2 normal = vec2(-dir.y, dir.x);

    float width = mix(aWidth.x, aWidth.y, u) * uEnvelopeWidthScale;
    float side = (aWidth.x + aWidth.y) >= 0.0 ? 1.0 : -1.0;
    float scale = max(uCameraScale, 1e-6);
    float pad = 2.5 / scale;

    float baseLat = -side * pad;
    float edgeLat = width + side * pad;
    float lateral = mix(baseLat, edgeLat, v);

    vec2 finalPos = mix(aStart, aEnd, u) + normal * lateral;

    vWorld = finalPos;
    vStart = aStart;
    vEnd = aEnd;
    vWidths = aWidth;
    vS = aS;
    vColor = aColor;
    vPattern = aPattern;
    vPatternDomain = aPatternDomain;
    vState = aState;

    mat3 worldMatrix = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
    gl_Position = vec4((worldMatrix * vec3(finalPos, 1.0)).xy, 0.0, 1.0);
}

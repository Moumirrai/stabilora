#version 300 es
precision highp float;

in vec2 aExtrude;
in vec2 aStart;
in vec2 aEnd;
in vec4 aColor;
in float aState;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform float uCameraScale;
uniform float uOutlineThickness;

out vec2 vWorld;
flat out vec2 vStart;
flat out vec2 vEnd;
flat out vec4 vColor;
out float vState;

void main() {
    vec2 ba = aEnd - aStart;
    float len = length(ba);
    vec2 dir = len > 1e-9 ? ba / len : vec2(1.0, 0.0);
    vec2 normal = vec2(-dir.y, dir.x);

    float scale = max(uCameraScale, 1e-6);
    float radiusWorld = (uOutlineThickness * 0.5 + 12.0) / scale;
    float u = aExtrude.x * 0.5 + 0.5;
    vec2 base = mix(aStart, aEnd, u);
    vec2 finalPos =
        base + normal * aExtrude.y * radiusWorld + dir * aExtrude.x * radiusWorld;

    vWorld = finalPos;
    vStart = aStart;
    vEnd = aEnd;
    vColor = aColor;
    vState = aState;

    mat3 worldMatrix = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
    gl_Position = vec4((worldMatrix * vec3(finalPos, 1.0)).xy, 0.0, 1.0);
}

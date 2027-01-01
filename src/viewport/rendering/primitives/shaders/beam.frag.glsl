#version 300 es
precision highp float;

in vec2 vPos;
in vec2 vStart;
in vec2 vEnd;
in float vState;

out vec4 fragColor;

uniform float uCameraScale;
uniform float uBeamThickness;
uniform float uBeamDashLength;
uniform float uBeamGapLength;
uniform float uBeamOffset;

float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
}

void main() {
    vec2 pa = vPos - vStart;
    vec2 ba = vEnd - vStart;
    float baLenSq = dot(ba, ba);

    // Unclamped t: lets fragments in the extruded cap region (past the real
    // endpoints) keep advancing the dash phase instead of freezing at 0/1.
    float t = dot(pa, ba) / baLenSq;
    float tClamped = clamp(t, 0.0, 1.0);

    vec2 d = pa - ba * tClamped;
    float distMain = length(d);
    float screenDistMain = distMain * uCameraScale;

    float lenBa = length(ba);
    vec2 normDir = lenBa > 0.0 ? ba / lenBa : vec2(1.0, 0.0);
    vec2 normal = vec2(-normDir.y, normDir.x);

    vec2 offsetVec = normal * (uBeamOffset / uCameraScale);
    vec2 dOffset = (pa - offsetVec) - ba * clamp(dot(pa - offsetVec, ba) / baLenSq, 0.0, 1.0);
    float screenDistOffset = length(dOffset) * uCameraScale;

    // Unclamped, signed distance along the line — continues smoothly past
    // both endpoints so the terminal dash gets a proper symmetric cap.
    float screenLineDist = t * lenBa * uCameraScale;

    float dashPeriod = uBeamDashLength + uBeamGapLength;
    float finalDistOffset = screenDistOffset;
    if (dashPeriod > 0.0) {
      float dashCenter = uBeamDashLength / 2.0;
      // Centered mod: wraps around the dash's own center, so both the leading
      // and trailing edges see a small, symmetric distance — not just the
      // trailing one.
      float phase = mod(screenLineDist - dashCenter + dashPeriod * 0.5, dashPeriod) - dashPeriod * 0.5;
      float dashSDF = abs(phase) - dashCenter;
      finalDistOffset = length(vec2(max(0.0, dashSDF), screenDistOffset));
    }

    float aa = 1.0;
    float halfThick = uBeamThickness / 2.0;

    float combinedDist = smin(screenDistMain, finalDistOffset, aa * 2.0);
    float mainAlpha = 1.0 - smoothstep(
      halfThick - aa,
      halfThick,
      screenDistMain
    );
    float fibreAlpha =
      0.5 * (1.0 - smoothstep(halfThick - aa, halfThick, finalDistOffset));
    float beamAlpha = mainAlpha + fibreAlpha * (1.0 - mainAlpha);

    float glowAlpha = stateGlow(combinedDist - halfThick, vState);
    vec3 beamColor = applyStateColor(vec3(1.0), vState);
    vec4 outColor = composeStateOutput(
        beamColor,
        beamAlpha,
        glowAlpha,
        vState
    );
    if (outColor.a <= 0.0) discard;

    fragColor = outColor;
}

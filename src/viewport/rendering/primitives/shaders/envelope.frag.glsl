#version 300 es
precision highp float;

in vec2 vWorld;
flat in vec2 vStart;
flat in vec2 vEnd;
flat in vec2 vWidths;
flat in vec2 vS;
flat in vec4 vColor;
flat in float vPattern;
flat in vec2 vPatternDomain;
in float vState;

out vec4 fragColor;

uniform float uCameraScale;
uniform float uEnvelopePatternSpacing;
uniform float uEnvelopeSnapRatio;
uniform float uEnvelopePatternSize;
uniform float uEnvelopeWidthScale;
uniform float uEnvelopeThickness;
uniform float uEnvelopeArrowHeadLength;
uniform float uEnvelopeArrowHeadWidth;
uniform float uEnvelopeFillOpacity;
uniform vec3 uEnvelopeFillColor;
uniform float uEnvelopeFillColorMix;

void main() {
    vec2 ba = vEnd - vStart;
    float len = length(ba);
    vec2 dir = len > 1e-9 ? ba / len : vec2(1.0, 0.0);
    vec2 normal = vec2(-dir.y, dir.x);

    vec2 rel = vWorld - vStart;
    float along = dot(rel, dir);
    float lateral = dot(rel, normal);

    float u = along / max(len, 1e-9);
    float s = mix(vS.x, vS.y, u);
    float width = mix(vWidths.x, vWidths.y, u) * uEnvelopeWidthScale;

    float latPx = lateral * uCameraScale;
    float widthPx = width * uCameraScale;

    float lo = min(0.0, widthPx);
    float hi = max(0.0, widthPx);
    float sdLat = max(lo - latPx, latPx - hi);

    float inside = 1.0 - smoothstep(-0.5, 0.5, sdLat);

    float patternScale = max(uEnvelopePatternSize, 0.01);
    float halfStroke = max(uEnvelopeThickness, 0.01) * 0.5;

    float domainLen = max(vPatternDomain.y - vPatternDomain.x, 1e-6);
    float targetSpacingPx = max(uEnvelopePatternSpacing, 4.0);
    float rawCount = max(domainLen * uCameraScale / targetSpacingPx, 1e-4);
    float snapRatio = max(uEnvelopeSnapRatio, 1.01);
    float exponent = floor(log(rawCount) / log(snapRatio) + 0.5);
    float count = max(1.0, floor(pow(snapRatio, exponent) + 0.5));
    float spacingWorld = domainLen / count;
    float cell = (s - vPatternDomain.x) / spacingWorld;
    float tickDist = abs(fract(cell) - 0.5) * spacingWorld * uCameraScale;

    float pattern = 0.0;
    if (vPattern < 0.5) {
        pattern = clamp(halfStroke + 0.5 - tickDist, 0.0, 1.0) * inside;
    } else if (vPattern < 1.5) {
        float body = clamp(halfStroke + 0.5 - tickDist, 0.0, 1.0);
        float headLen = min(
            uEnvelopeArrowHeadLength * patternScale,
            abs(widthPx)
        );
        float tipDist = abs(latPx);
        float head = 0.0;
        if (headLen > 0.0 && tipDist <= headLen) {
            float halfWidth =
                uEnvelopeArrowHeadWidth * patternScale * 0.5 * (tipDist / headLen);
            head = clamp(halfWidth - tickDist + 0.5, 0.0, 1.0);
        }
        pattern = max(body, head) * inside;
    } else if (vPattern < 2.5) {
        pattern = 0.0;
    } else {
        // Axial distributed loads keep the envelope on local +z. The regular
        // perpendicular ticks stop short of the member axis, turn 90 degrees
        // and become an arrow along the member axis: forward for positive qx,
        // backward for negative qx.
        float forward = vPattern < 3.5 ? 1.0 : -1.0;
        float spacingPx = spacingWorld * uCameraScale;
        float cellPx = (fract(cell) - 0.5) * spacingPx;
        float widthAbs = abs(widthPx);
        float latAbs = widthPx >= 0.0 ? latPx : -latPx;

        float baseHeadHalf = uEnvelopeArrowHeadWidth * patternScale * 0.5;
        float headHalf = min(baseHeadHalf, widthAbs * 0.28);
        float centerLat = min(
            max(baseHeadHalf * 1.35, 2.5),
            widthAbs * 0.55
        );
        float arrowLen = spacingPx * 0.38;
        float headLen = min(
            uEnvelopeArrowHeadLength * patternScale,
            arrowLen * 0.7
        );
        float baseFlow = arrowLen - headLen;

        // Perpendicular tick from the outer envelope edge toward the axis.
        float tickLatDx = max(centerLat - latAbs, 0.0);
        float tickDist = length(vec2(cellPx, tickLatDx));
        float tick = clamp(halfStroke + 0.5 - tickDist, 0.0, 1.0);

        // Horizontal leg turning at the end of the tick toward the chosen
        // axial direction.
        float flow = forward * cellPx;
        float ay = latAbs - centerLat;
        float shaftDx = max(-flow, flow - baseFlow);
        float shaftDist = length(vec2(max(shaftDx, 0.0), ay));
        float shaft = clamp(halfStroke + 0.5 - shaftDist, 0.0, 1.0);

        float triHalf =
            headHalf * clamp((arrowLen - flow) / max(headLen, 1e-4), 0.0, 1.0);
        float sdHead = max(
            max(abs(ay) - triHalf, baseFlow - flow),
            flow - arrowLen
        );
        float head = clamp(0.5 - sdHead, 0.0, 1.0);

        pattern = max(max(tick, shaft), head) * inside;
    }

    vec3 baseColor = applyStateColor(vColor.rgb, vState);

    float fill = inside * uEnvelopeFillOpacity;
    float combined = (pattern + fill * (1.0 - pattern)) * vColor.a;
    if (combined <= 0.001) discard;

    vec3 fillColor = mix(baseColor, uEnvelopeFillColor, uEnvelopeFillColorMix);
    vec3 color = (
        baseColor * pattern + fillColor * fill * (1.0 - pattern)
    ) / max(pattern + fill * (1.0 - pattern), 1e-6);

    fragColor = composeStateOutput(color, combined, 0.0, vState);
}

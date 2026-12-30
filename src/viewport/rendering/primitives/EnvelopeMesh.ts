import {
  Container,
  Mesh,
  Geometry,
  Shader,
  GlProgram,
  UniformGroup,
} from 'pixi.js';
import type { CameraUniforms } from './CameraUniforms';
import type { EnvelopeColor, EnvelopeStrip } from './envelopeGeometry';
import envelopeVertexShader from './shaders/envelope.vert.glsl?raw';
import envelopeFragmentShader from './shaders/envelope.frag.glsl?raw';
import outlineVertexShader from './shaders/envelopeOutline.vert.glsl?raw';
import outlineFragmentShader from './shaders/envelopeOutline.frag.glsl?raw';

export type {
  EnvelopeColor,
  EnvelopePattern,
  EnvelopePoint,
  EnvelopeStrip,
} from './envelopeGeometry';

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

export const DEFAULT_ENVELOPE_STYLE: EnvelopeStyle = {
  patternSpacing: 28,
  snapRatio: 2,
  thickness: 1.25,
  arrowHeadLength: 6,
  arrowHeadWidth: 5.5,
  patternSize: 1,
  widthScale: 1,
  fillOpacity: 0.05,
  fillColor: null,
};

export const ENVELOPE_STYLE: Partial<EnvelopeStyle> = {
  patternSize: 1.5,
};

interface OutlineSegment {
  start: readonly [number, number];
  end: readonly [number, number];
  color: EnvelopeColor;
  alpha: number;
}

function encodeEnvelopePattern(pattern: EnvelopeStrip['pattern']): number {
  switch (pattern) {
    case 'arrows':
      return 1;
    case 'none':
      return 2;
    case 'axialArrowsForward':
      return 3;
    case 'axialArrowsBackward':
      return 4;
    default:
      return 0;
  }
}

function buildOutlineSegments(
  strips: readonly EnvelopeStrip[],
  widthScale: number
): OutlineSegment[] {
  const out: OutlineSegment[] = [];
  for (const strip of strips) {
    const [sx, sz] = strip.start;
    const [ex, ez] = strip.end;
    const dx = ex - sx;
    const dz = ez - sz;
    const len = Math.hypot(dx, dz);
    if (len <= 1e-9) continue;

    const nx = -dz / len;
    const nz = dx / len;
    const w0 = strip.widthStart * widthScale;
    const w1 = strip.widthEnd * widthScale;
    const e0x = sx + nx * w0;
    const e0z = sz + nz * w0;
    const e1x = ex + nx * w1;
    const e1z = ez + nz * w1;
    const color: EnvelopeColor = strip.color ?? [1, 1, 1];
    const alpha = strip.alpha ?? 1;

    out.push({ start: [sx, sz], end: [ex, ez], color, alpha });
    if (Math.abs(w0) > 1e-9 || Math.abs(w1) > 1e-9) {
      out.push({ start: [e0x, e0z], end: [e1x, e1z], color, alpha });
    }
    if (strip.capStart !== false && Math.abs(w0) > 1e-9) {
      out.push({ start: [e0x, e0z], end: [sx, sz], color, alpha });
    }
    if (strip.capEnd !== false && Math.abs(w1) > 1e-9) {
      out.push({ start: [e1x, e1z], end: [ex, ez], color, alpha });
    }
  }
  return out;
}

class EnvelopeFillMesh extends Mesh<Geometry, Shader> {
  private startData = new Float32Array(0);
  private endData = new Float32Array(0);
  private widthData = new Float32Array(0);
  private sData = new Float32Array(0);
  private colorData = new Float32Array(0);
  private patternData = new Float32Array(0);
  private domainData = new Float32Array(0);
  private capacity = 0;
  private readonly fillUniforms: UniformGroup;

  constructor(cameraUniforms: CameraUniforms, style: EnvelopeStyle) {
    const geometry = new Geometry();
    geometry.addAttribute('aExtrude', [-1, -1, -1, 1, 1, -1, 1, 1]);
    geometry.addIndex([0, 1, 2, 1, 3, 2]);
    geometry.addAttribute('aStart', {
      buffer: new Float32Array(0),
      instance: true,
      size: 2,
    });
    geometry.addAttribute('aEnd', {
      buffer: new Float32Array(0),
      instance: true,
      size: 2,
    });
    geometry.addAttribute('aWidth', {
      buffer: new Float32Array(0),
      instance: true,
      size: 2,
    });
    geometry.addAttribute('aS', {
      buffer: new Float32Array(0),
      instance: true,
      size: 2,
    });
    geometry.addAttribute('aColor', {
      buffer: new Float32Array(0),
      instance: true,
      size: 4,
    });
    geometry.addAttribute('aPattern', {
      buffer: new Float32Array(0),
      instance: true,
      size: 1,
    });
    geometry.addAttribute('aPatternDomain', {
      buffer: new Float32Array(0),
      instance: true,
      size: 2,
    });
    geometry.instanceCount = 0;

    const fillUniforms = new UniformGroup({
      uEnvelopePatternSpacing: {
        value: style.patternSpacing,
        type: 'f32',
      },
      uEnvelopeSnapRatio: { value: style.snapRatio, type: 'f32' },
      uEnvelopePatternSize: { value: style.patternSize, type: 'f32' },
      uEnvelopeWidthScale: { value: style.widthScale, type: 'f32' },
      uEnvelopeThickness: { value: style.thickness, type: 'f32' },
      uEnvelopeArrowHeadLength: {
        value: style.arrowHeadLength,
        type: 'f32',
      },
      uEnvelopeArrowHeadWidth: { value: style.arrowHeadWidth, type: 'f32' },
      uEnvelopeFillOpacity: { value: style.fillOpacity, type: 'f32' },
      uEnvelopeFillColor: {
        value: style.fillColor ? [...style.fillColor] : [1, 1, 1],
        type: 'vec3<f32>',
      },
      uEnvelopeFillColorMix: {
        value: style.fillColor ? 1 : 0,
        type: 'f32',
      },
    });

    const glProgram = GlProgram.from({
      vertex: envelopeVertexShader,
      fragment: envelopeFragmentShader,
    });
    const shader = new Shader({
      glProgram,
      resources: { cameraUniforms, fillUniforms },
    });

    super({ geometry, shader });
    this.fillUniforms = fillUniforms;
  }

  setStyle(style: EnvelopeStyle): void {
    const uniforms = this.fillUniforms.uniforms;
    uniforms.uEnvelopePatternSpacing = style.patternSpacing;
    uniforms.uEnvelopeSnapRatio = style.snapRatio;
    uniforms.uEnvelopePatternSize = style.patternSize;
    uniforms.uEnvelopeWidthScale = style.widthScale;
    uniforms.uEnvelopeThickness = style.thickness;
    uniforms.uEnvelopeArrowHeadLength = style.arrowHeadLength;
    uniforms.uEnvelopeArrowHeadWidth = style.arrowHeadWidth;
    uniforms.uEnvelopeFillOpacity = style.fillOpacity;
    if (style.fillColor) {
      uniforms.uEnvelopeFillColor = [...style.fillColor];
      uniforms.uEnvelopeFillColorMix = 1;
    } else {
      uniforms.uEnvelopeFillColorMix = 0;
    }
  }

  update(strips: readonly EnvelopeStrip[]): void {
    const count = strips.length;
    this.prepare(count);

    for (let i = 0; i < count; i++) {
      const strip = strips[i];
      const o2 = i * 2;
      const o4 = i * 4;

      this.startData[o2] = strip.start[0];
      this.startData[o2 + 1] = strip.start[1];
      this.endData[o2] = strip.end[0];
      this.endData[o2 + 1] = strip.end[1];
      this.widthData[o2] = strip.widthStart;
      this.widthData[o2 + 1] = strip.widthEnd;
      this.sData[o2] = strip.sStart;
      this.sData[o2 + 1] = strip.sEnd;
      this.colorData[o4] = strip.color?.[0] ?? 1;
      this.colorData[o4 + 1] = strip.color?.[1] ?? 1;
      this.colorData[o4 + 2] = strip.color?.[2] ?? 1;
      this.colorData[o4 + 3] = strip.alpha ?? 1;
      this.patternData[i] = encodeEnvelopePattern(strip.pattern);
      this.domainData[o2] = strip.patternStart ?? strip.sStart;
      this.domainData[o2 + 1] = strip.patternEnd ?? strip.sEnd;
    }

    this.geometry.instanceCount = count;
    if (count === 0) return;
    this.geometry.getBuffer('aStart').update();
    this.geometry.getBuffer('aEnd').update();
    this.geometry.getBuffer('aWidth').update();
    this.geometry.getBuffer('aS').update();
    this.geometry.getBuffer('aColor').update();
    this.geometry.getBuffer('aPattern').update();
    this.geometry.getBuffer('aPatternDomain').update();
  }

  private prepare(count: number): void {
    if (count <= this.capacity) return;
    const capacity = Math.max(count, Math.max(16, this.capacity * 2));
    this.capacity = capacity;

    this.startData = new Float32Array(capacity * 2);
    this.endData = new Float32Array(capacity * 2);
    this.widthData = new Float32Array(capacity * 2);
    this.sData = new Float32Array(capacity * 2);
    this.colorData = new Float32Array(capacity * 4);
    this.patternData = new Float32Array(capacity);
    this.domainData = new Float32Array(capacity * 2);

    this.geometry.getBuffer('aStart').data = this.startData;
    this.geometry.getBuffer('aEnd').data = this.endData;
    this.geometry.getBuffer('aWidth').data = this.widthData;
    this.geometry.getBuffer('aS').data = this.sData;
    this.geometry.getBuffer('aColor').data = this.colorData;
    this.geometry.getBuffer('aPattern').data = this.patternData;
    this.geometry.getBuffer('aPatternDomain').data = this.domainData;
  }

  protected _calculateBounds() {
    this.bounds.addFrame(-1e6, -1e6, 1e6, 1e6);
  }
}

class EnvelopeOutlineMesh extends Mesh<Geometry, Shader> {
  private startData = new Float32Array(0);
  private endData = new Float32Array(0);
  private colorData = new Float32Array(0);
  private capacity = 0;
  private readonly outlineUniforms: UniformGroup;

  constructor(cameraUniforms: CameraUniforms, outlineThickness: number) {
    const geometry = new Geometry();
    geometry.addAttribute('aExtrude', [-1, -1, -1, 1, 1, -1, 1, 1]);
    geometry.addIndex([0, 1, 2, 1, 3, 2]);
    geometry.addAttribute('aStart', {
      buffer: new Float32Array(0),
      instance: true,
      size: 2,
    });
    geometry.addAttribute('aEnd', {
      buffer: new Float32Array(0),
      instance: true,
      size: 2,
    });
    geometry.addAttribute('aColor', {
      buffer: new Float32Array(0),
      instance: true,
      size: 4,
    });
    geometry.instanceCount = 0;

    const outlineUniforms = new UniformGroup({
      uOutlineThickness: { value: outlineThickness, type: 'f32' },
    });
    const glProgram = GlProgram.from({
      vertex: outlineVertexShader,
      fragment: outlineFragmentShader,
    });
    const shader = new Shader({
      glProgram,
      resources: { cameraUniforms, outlineUniforms },
    });

    super({ geometry, shader });
    this.outlineUniforms = outlineUniforms;
  }

  setThickness(px: number): void {
    this.outlineUniforms.uniforms.uOutlineThickness = px;
  }

  update(segments: readonly OutlineSegment[]): void {
    const count = segments.length;
    this.prepare(count);

    for (let i = 0; i < count; i++) {
      const segment = segments[i];
      const o2 = i * 2;
      const o4 = i * 4;
      this.startData[o2] = segment.start[0];
      this.startData[o2 + 1] = segment.start[1];
      this.endData[o2] = segment.end[0];
      this.endData[o2 + 1] = segment.end[1];
      this.colorData[o4] = segment.color[0];
      this.colorData[o4 + 1] = segment.color[1];
      this.colorData[o4 + 2] = segment.color[2];
      this.colorData[o4 + 3] = segment.alpha;
    }

    this.geometry.instanceCount = count;
    if (count === 0) return;
    this.geometry.getBuffer('aStart').update();
    this.geometry.getBuffer('aEnd').update();
    this.geometry.getBuffer('aColor').update();
  }

  private prepare(count: number): void {
    if (count <= this.capacity) return;
    const capacity = Math.max(count, Math.max(32, this.capacity * 2));
    this.capacity = capacity;

    this.startData = new Float32Array(capacity * 2);
    this.endData = new Float32Array(capacity * 2);
    this.colorData = new Float32Array(capacity * 4);

    this.geometry.getBuffer('aStart').data = this.startData;
    this.geometry.getBuffer('aEnd').data = this.endData;
    this.geometry.getBuffer('aColor').data = this.colorData;
  }

  protected _calculateBounds() {
    this.bounds.addFrame(-1e6, -1e6, 1e6, 1e6);
  }
}

export class EnvelopeMesh extends Container {
  private readonly fillMesh: EnvelopeFillMesh;
  private readonly outlineMesh: EnvelopeOutlineMesh;
  private strips: readonly EnvelopeStrip[] = [];
  private style: EnvelopeStyle;

  constructor(cameraUniforms: CameraUniforms, style?: Partial<EnvelopeStyle>) {
    super();
    this.style = { ...DEFAULT_ENVELOPE_STYLE, ...style };
    this.fillMesh = new EnvelopeFillMesh(cameraUniforms, this.style);
    this.outlineMesh = new EnvelopeOutlineMesh(
      cameraUniforms,
      this.style.thickness
    );
    this.addChild(this.fillMesh);
    this.addChild(this.outlineMesh);
    this.label = 'EnvelopeMesh';
  }

  setStyle(style: Partial<EnvelopeStyle>): void {
    const prevWidthScale = this.style.widthScale;
    this.style = { ...this.style, ...style };
    this.fillMesh.setStyle(this.style);
    this.outlineMesh.setThickness(this.style.thickness);
    if (this.style.widthScale !== prevWidthScale) this.rebuildOutline();
  }

  update(strips: readonly EnvelopeStrip[]): void {
    this.strips = strips;
    this.fillMesh.update(strips);
    this.rebuildOutline();
  }

  private rebuildOutline(): void {
    this.outlineMesh.update(
      buildOutlineSegments(this.strips, this.style.widthScale)
    );
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    this.fillMesh.destroy();
    this.outlineMesh.destroy();
    super.destroy(options);
  }
}

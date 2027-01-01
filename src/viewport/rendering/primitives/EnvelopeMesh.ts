import {
  Container,
  Mesh,
  Geometry,
  Shader,
  GlProgram,
  UniformGroup,
} from 'pixi.js';
import type { CameraUniforms } from './CameraUniforms';
import {
  envelopeOutlineSegments,
  type EnvelopeColor,
  type Envelope,
} from './envelopeGeometry';
import { LOAD_ENVELOPE_STYLE, type EnvelopeStyle } from './envelopeStyle';
import envelopeVertexShader from './shaders/envelope.vert.glsl?raw';
import envelopeFragmentSource from './shaders/envelope.frag.glsl?raw';
import outlineVertexShader from './shaders/envelopeOutline.vert.glsl?raw';
import outlineFragmentSource from './shaders/envelopeOutline.frag.glsl?raw';
import {
  injectSelectionFragment,
  SELECTION_UNIFORMS,
} from '../selection/selection';

const envelopeFragmentShader = injectSelectionFragment(envelopeFragmentSource);
const outlineFragmentShader = injectSelectionFragment(outlineFragmentSource);

export type {
  EnvelopeColor,
  EnvelopePattern,
  EnvelopePoint,
  Envelope,
} from './envelopeGeometry';

export type { EnvelopeStyle } from './envelopeStyle';

interface OutlineSegment {
  start: readonly [number, number];
  end: readonly [number, number];
  color: EnvelopeColor;
  alpha: number;
  state: number;
}

function encodeEnvelopePattern(pattern: Envelope['pattern']): number {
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
  envelopes: readonly Envelope[],
  widthScale: number,
  states: readonly number[]
): { segments: OutlineSegment[]; envelopeIndices: number[] } {
  const segments: OutlineSegment[] = [];
  const envelopeIndices: number[] = [];
  for (let i = 0; i < envelopes.length; i++) {
    const envelope = envelopes[i];
    const color: EnvelopeColor = envelope.color ?? [1, 1, 1];
    const alpha = envelope.alpha ?? 1;
    const state = states[i] ?? 0;
    for (const segment of envelopeOutlineSegments(envelope, widthScale)) {
      segments.push({ ...segment, color, alpha, state });
      envelopeIndices.push(i);
    }
  }
  return { segments, envelopeIndices };
}

class EnvelopeFillMesh extends Mesh<Geometry, Shader> {
  private startData = new Float32Array(0);
  private endData = new Float32Array(0);
  private widthData = new Float32Array(0);
  private sData = new Float32Array(0);
  private colorData = new Float32Array(0);
  private patternData = new Float32Array(0);
  private domainData = new Float32Array(0);
  private stateData = new Float32Array(0);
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
    geometry.addAttribute('aState', {
      buffer: new Float32Array(0),
      instance: true,
      size: 1,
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
      resources: {
        cameraUniforms,
        fillUniforms,
        selectionUniforms: SELECTION_UNIFORMS,
      },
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

  update(envelopes: readonly Envelope[], states: readonly number[]): void {
    const count = envelopes.length;
    this.prepare(count);

    for (let i = 0; i < count; i++) {
      const envelope = envelopes[i];
      const o2 = i * 2;
      const o4 = i * 4;

      this.startData[o2] = envelope.start[0];
      this.startData[o2 + 1] = envelope.start[1];
      this.endData[o2] = envelope.end[0];
      this.endData[o2 + 1] = envelope.end[1];
      this.widthData[o2] = envelope.widthStart;
      this.widthData[o2 + 1] = envelope.widthEnd;
      this.sData[o2] = envelope.sStart;
      this.sData[o2 + 1] = envelope.sEnd;
      this.colorData[o4] = envelope.color?.[0] ?? 1;
      this.colorData[o4 + 1] = envelope.color?.[1] ?? 1;
      this.colorData[o4 + 2] = envelope.color?.[2] ?? 1;
      this.colorData[o4 + 3] = envelope.alpha ?? 1;
      this.patternData[i] = encodeEnvelopePattern(envelope.pattern);
      this.domainData[o2] = envelope.patternStart ?? envelope.sStart;
      this.domainData[o2 + 1] = envelope.patternEnd ?? envelope.sEnd;
      this.stateData[i] = states[i] ?? 0;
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
    this.geometry.getBuffer('aState').update();
  }

  updateStates(states: readonly number[]): void {
    const count = Math.min(states.length, this.capacity);
    if (count === 0) return;
    for (let i = 0; i < count; i++) this.stateData[i] = states[i] ?? 0;
    this.geometry.getBuffer('aState').update();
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
    this.stateData = new Float32Array(capacity);

    this.geometry.getBuffer('aStart').data = this.startData;
    this.geometry.getBuffer('aEnd').data = this.endData;
    this.geometry.getBuffer('aWidth').data = this.widthData;
    this.geometry.getBuffer('aS').data = this.sData;
    this.geometry.getBuffer('aColor').data = this.colorData;
    this.geometry.getBuffer('aPattern').data = this.patternData;
    this.geometry.getBuffer('aPatternDomain').data = this.domainData;
    this.geometry.getBuffer('aState').data = this.stateData;
  }

  protected _calculateBounds() {
    this.bounds.addFrame(-1e6, -1e6, 1e6, 1e6);
  }
}

class EnvelopeOutlineMesh extends Mesh<Geometry, Shader> {
  private startData = new Float32Array(0);
  private endData = new Float32Array(0);
  private colorData = new Float32Array(0);
  private stateData = new Float32Array(0);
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
    geometry.addAttribute('aState', {
      buffer: new Float32Array(0),
      instance: true,
      size: 1,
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
      resources: {
        cameraUniforms,
        outlineUniforms,
        selectionUniforms: SELECTION_UNIFORMS,
      },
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
      this.stateData[i] = segment.state;
    }

    this.geometry.instanceCount = count;
    if (count === 0) return;
    this.geometry.getBuffer('aStart').update();
    this.geometry.getBuffer('aEnd').update();
    this.geometry.getBuffer('aColor').update();
    this.geometry.getBuffer('aState').update();
  }

  updateStates(
    states: readonly number[],
    envelopeIndices: readonly number[]
  ): void {
    const count = Math.min(envelopeIndices.length, this.stateData.length);
    if (count === 0) return;
    for (let i = 0; i < count; i++) {
      this.stateData[i] = states[envelopeIndices[i]] ?? 0;
    }
    this.geometry.getBuffer('aState').update();
  }

  private prepare(count: number): void {
    if (count <= this.capacity) return;
    const capacity = Math.max(count, Math.max(32, this.capacity * 2));
    this.capacity = capacity;

    this.startData = new Float32Array(capacity * 2);
    this.endData = new Float32Array(capacity * 2);
    this.colorData = new Float32Array(capacity * 4);
    this.stateData = new Float32Array(capacity);

    this.geometry.getBuffer('aStart').data = this.startData;
    this.geometry.getBuffer('aEnd').data = this.endData;
    this.geometry.getBuffer('aColor').data = this.colorData;
    this.geometry.getBuffer('aState').data = this.stateData;
  }

  protected _calculateBounds() {
    this.bounds.addFrame(-1e6, -1e6, 1e6, 1e6);
  }
}

export class EnvelopeMesh extends Container {
  private readonly fillMesh: EnvelopeFillMesh;
  private readonly outlineMesh: EnvelopeOutlineMesh;
  private envelopes: readonly Envelope[] = [];
  private states: readonly number[] = [];
  private outlineEnvelopeIndices: readonly number[] = [];
  private style: EnvelopeStyle;

  constructor(cameraUniforms: CameraUniforms, style?: Partial<EnvelopeStyle>) {
    super();
    this.style = { ...LOAD_ENVELOPE_STYLE, ...style };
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

  update(envelopes: readonly Envelope[], states: readonly number[] = []): void {
    this.envelopes = envelopes;
    this.states = states;
    this.fillMesh.update(envelopes, states);
    this.rebuildOutline();
  }

  updateStates(states: readonly number[]): void {
    if (states.length !== this.envelopes.length) return;
    this.states = states;
    this.fillMesh.updateStates(states);
    this.outlineMesh.updateStates(states, this.outlineEnvelopeIndices);
  }

  private rebuildOutline(): void {
    const { segments, envelopeIndices } = buildOutlineSegments(
      this.envelopes,
      this.style.widthScale,
      this.states
    );
    this.outlineEnvelopeIndices = envelopeIndices;
    this.outlineMesh.update(segments);
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    this.fillMesh.destroy();
    this.outlineMesh.destroy();
    super.destroy(options);
  }
}

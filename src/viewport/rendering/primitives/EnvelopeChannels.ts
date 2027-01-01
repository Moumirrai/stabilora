import { Container } from 'pixi.js';
import type { CameraUniforms } from './CameraUniforms';
import {
  EnvelopeMesh,
  type EnvelopeColor,
  type Envelope,
  type EnvelopeStyle,
} from './EnvelopeMesh';

export const DEFAULT_ENVELOPE_CHANNEL_COLOR: EnvelopeColor = [0.85, 0.85, 0.85];

export interface EnvelopeChannelOptions {
  style?: Partial<EnvelopeStyle>;
  color?: EnvelopeColor;
  visible?: boolean;
}

export class EnvelopeChannel {
  readonly mesh: EnvelopeMesh;
  color: EnvelopeColor;
  private envelopes: readonly Envelope[] = [];
  private states: readonly number[] = [];

  constructor(cameraUniforms: CameraUniforms, options: EnvelopeChannelOptions) {
    this.mesh = new EnvelopeMesh(cameraUniforms, options.style);
    this.color = options.color ?? DEFAULT_ENVELOPE_CHANNEL_COLOR;
    if (options.visible !== undefined) this.mesh.visible = options.visible;
  }

  setEnvelopes<I extends Envelope = Envelope>(
    envelopes: readonly I[],
    getState?: (envelope: I) => number
  ): void {
    this.envelopes = envelopes;
    this.states = getState ? envelopes.map(getState) : envelopes.map(() => 0);
    this.refresh();
  }

  updateStates(states: readonly number[]): void {
    this.states = states;
    this.mesh.updateStates(states);
  }

  setStyle(style: Partial<EnvelopeStyle>): void {
    this.mesh.setStyle(style);
  }

  setColor(color: EnvelopeColor): void {
    this.color = color;
    this.refresh();
  }

  setVisible(visible: boolean): void {
    this.mesh.visible = visible;
  }

  private refresh(): void {
    const envelopes = this.envelopes.map((envelope) =>
      envelope.color ? envelope : { ...envelope, color: this.color }
    );
    this.mesh.update(envelopes, this.states);
  }
}

export class EnvelopeChannels extends Container {
  private readonly channels = new Map<string, EnvelopeChannel>();

  constructor(private readonly cameraUniforms: CameraUniforms) {
    super();
    this.label = 'EnvelopeChannels';
  }

  ensureChannel(
    id: string,
    options: EnvelopeChannelOptions = {}
  ): EnvelopeChannel {
    let channel = this.channels.get(id);
    if (!channel) {
      channel = new EnvelopeChannel(this.cameraUniforms, options);
      this.channels.set(id, channel);
      this.addChild(channel.mesh);
      return channel;
    }
    if (options.style) channel.setStyle(options.style);
    if (options.color) channel.setColor(options.color);
    if (options.visible !== undefined) channel.setVisible(options.visible);
    return channel;
  }

  hasChannel(id: string): boolean {
    return this.channels.has(id);
  }

  setEnvelopes<I extends Envelope = Envelope>(
    id: string,
    envelopes: readonly I[],
    getState?: (envelope: I) => number
  ): void {
    this.ensureChannel(id).setEnvelopes(envelopes, getState);
  }

  updateStates(id: string, states: readonly number[]): void {
    this.channels.get(id)?.updateStates(states);
  }

  setStyle(id: string, style: Partial<EnvelopeStyle>): void {
    this.channels.get(id)?.setStyle(style);
  }

  setColor(id: string, color: EnvelopeColor): void {
    this.channels.get(id)?.setColor(color);
  }

  setVisible(id: string, visible: boolean): void {
    this.channels.get(id)?.setVisible(visible);
  }

  removeChannel(id: string): void {
    const channel = this.channels.get(id);
    if (!channel) return;
    this.channels.delete(id);
    this.removeChild(channel.mesh);
    channel.mesh.destroy();
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    for (const channel of this.channels.values()) {
      channel.mesh.destroy();
    }
    this.channels.clear();
    super.destroy(options);
  }
}

import type { Component } from 'svelte';
import type { HitResult } from '../spatial/HitIndex';
import type { Scene } from '../scene/Scene';
import type { ViewportPointerEvent } from '../viewport/ViewportEngine';
import type { CommandShortcut } from '../commands/shortcuts';
import type { CommandId } from '../commands/commandIds';

export enum ToolStatus {
  Idle = 'idle',
  Busy = 'busy',
}

export interface ToolContext {
  scene: Scene;
  /** Busy status blocks project and edit commands until idle. */
  setStatus(status: ToolStatus): void;
}

export interface ToolMetadata {
  id: string;
  commandId: CommandId;
  label: string;
  shortcut?: CommandShortcut;
  icon?: Component<{ class?: string }>;
}

export interface ToolPointerEvent {
  hit: HitResult | undefined;
  event: ViewportPointerEvent;
}

export interface ToolDragEvent {
  hit: HitResult | undefined;
  event: ViewportPointerEvent;
  button: number;
  origin: { screen: { x: number; y: number }; world: { x: number; y: number } };
}

export interface Tool extends ToolMetadata {
  enabled: boolean;
  updateEnabled(ctx: ToolContext): void;
  onActivate(ctx: ToolContext): void;
  onDeactivate(ctx: ToolContext): void;
  /** Cancel one interaction level; false falls back to the default tool. */
  onEscape(ctx: ToolContext): boolean;
  reset(ctx: ToolContext): void;
  onPointerMove(e: ToolPointerEvent, ctx: ToolContext): void;
  onPointerLeave(e: ViewportPointerEvent, ctx: ToolContext): void;
  onLeftDown(e: ToolPointerEvent, ctx: ToolContext): void;
  onLeftUp(e: ToolPointerEvent, ctx: ToolContext): void;
  onLeftClick(e: ToolPointerEvent, ctx: ToolContext): void;
  onRightDown(e: ToolPointerEvent, ctx: ToolContext): void;
  onRightUp(e: ToolPointerEvent, ctx: ToolContext): void;
  onRightClick(e: ToolPointerEvent, ctx: ToolContext): void;
  onDragStart(e: ToolDragEvent, ctx: ToolContext): void;
  onDragMove(e: ToolDragEvent, ctx: ToolContext): void;
  onDragEnd(e: ToolDragEvent, ctx: ToolContext): void;
  onPointerCancel(e: ViewportPointerEvent, ctx: ToolContext): void;
}

export class BaseTool implements Tool {
  readonly id: string;
  readonly commandId: CommandId;
  readonly label: string;
  readonly shortcut?: CommandShortcut;
  readonly icon?: Component<{ class?: string }>;
  enabled = true;

  constructor(metadata: ToolMetadata) {
    this.id = metadata.id;
    this.commandId = metadata.commandId;
    this.label = metadata.label;
    this.shortcut = metadata.shortcut;
    this.icon = metadata.icon;
  }

  updateEnabled(_ctx: ToolContext): void {}
  onActivate(_ctx: ToolContext): void {}
  onDeactivate(ctx: ToolContext): void {
    this.reset(ctx);
  }
  onEscape(_ctx: ToolContext): boolean {
    return false;
  }
  reset(ctx: ToolContext): void {
    ctx.setStatus(ToolStatus.Idle);
  }
  onPointerMove(_e: ToolPointerEvent, _ctx: ToolContext): void {}
  onPointerLeave(_e: ViewportPointerEvent, _ctx: ToolContext): void {}
  onLeftDown(_e: ToolPointerEvent, _ctx: ToolContext): void {}
  onLeftUp(_e: ToolPointerEvent, _ctx: ToolContext): void {}
  onLeftClick(_e: ToolPointerEvent, _ctx: ToolContext): void {}
  onRightDown(_e: ToolPointerEvent, _ctx: ToolContext): void {}
  onRightUp(_e: ToolPointerEvent, _ctx: ToolContext): void {}
  onRightClick(_e: ToolPointerEvent, _ctx: ToolContext): void {}
  onDragStart(_e: ToolDragEvent, _ctx: ToolContext): void {}
  onDragMove(_e: ToolDragEvent, _ctx: ToolContext): void {}
  onDragEnd(_e: ToolDragEvent, _ctx: ToolContext): void {}
  onPointerCancel(_e: ViewportPointerEvent, _ctx: ToolContext): void {}
}

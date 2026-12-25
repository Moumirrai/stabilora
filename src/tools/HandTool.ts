import { Hand } from '@lucide/svelte';
import { CommandId } from '../commands/commandIds';
import type { ViewportPointerEvent } from '../viewport/ViewportEngine';
import { BaseTool, type ToolContext, type ToolDragEvent } from './Tool';

export class HandTool extends BaseTool {
  static readonly ID = 'hand';

  private last: { x: number; y: number } | null = null;

  constructor() {
    super({
      id: HandTool.ID,
      commandId: CommandId.ToolHand,
      label: 'Hand',
      shortcut: 'H',
      icon: Hand,
    });
  }

  onActivate(ctx: ToolContext): void {
    this.reset(ctx);
  }

  onDragStart({ button, event: e }: ToolDragEvent, ctx: ToolContext): void {
    if (button !== 0 || this.modified(e)) return;
    this.last = { ...e.screen };
    ctx.scene.viewport.setCursor('grabbing');
  }

  onDragMove({ event: e }: ToolDragEvent, ctx: ToolContext): void {
    if (!this.last) return;
    ctx.scene.viewport.camera.panBy(
      e.screen.x - this.last.x,
      e.screen.y - this.last.y,
      true
    );
    this.last = { ...e.screen };
  }

  onDragEnd(_e: ToolDragEvent, ctx: ToolContext): void {
    this.reset(ctx);
  }

  onPointerCancel(_e: ViewportPointerEvent, ctx: ToolContext): void {
    this.reset(ctx);
  }

  onEscape(ctx: ToolContext): boolean {
    if (!this.last) return false;
    this.reset(ctx);
    return true;
  }

  reset(ctx: ToolContext): void {
    this.last = null;
    ctx.scene.viewport.setCursor('grab');
    super.reset(ctx);
  }

  private modified(e: ViewportPointerEvent): boolean {
    return e.ctrlKey || e.shiftKey || e.metaKey;
  }
}

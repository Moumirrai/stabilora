import { Node, Transaction, UpdateNodeOperation } from '@stabilora/arcora';
import { MousePointer } from '@lucide/svelte';
import { CommandId } from '../commands/commandIds';
import type { HitResult } from '../spatial/HitIndex';
import type { Scene } from '../scene/Scene';
import type { ViewportPointerEvent } from '../viewport/ViewportEngine';
import {
  BaseTool,
  ToolStatus,
  type ToolContext,
  type ToolDragEvent,
  type ToolPointerEvent,
} from './Tool';

type Drag = {
  nodeId: string;
  startPos: { x: number; z: number };
  position: { x: number; z: number } | null;
};

export class SelectMoveTool extends BaseTool {
  static readonly ID = 'select-move';

  private drag: Drag | null = null;

  constructor() {
    super({
      id: SelectMoveTool.ID,
      commandId: CommandId.ToolSelectMove,
      label: 'Select / Move',
      shortcut: 'V',
      icon: MousePointer,
    });
  }

  onActivate(ctx: ToolContext): void {
    this.reset(ctx);
  }

  onPointerMove({ hit }: ToolPointerEvent, ctx: ToolContext): void {
    if (ctx.scene.isBoxSelecting) return;
    const pick = ctx.scene.activePick;
    if (pick) {
      ctx.scene.selection.setHovered(
        ctx.scene.acceptsPick(hit) ? hit.entity : null
      );
      if (pick.cursor) ctx.scene.viewport.setCursor(pick.cursor);
      return;
    }
    if (this.drag) return; // keep 'grabbing' for the whole drag
    ctx.scene.selection.setHovered(hit?.entity ?? null);
    ctx.scene.viewport.setCursor(hit?.entity instanceof Node ? 'move' : '');
  }

  onPointerLeave(_e: ViewportPointerEvent, ctx: ToolContext): void {
    if (!this.drag && !ctx.scene.isBoxSelecting) {
      ctx.scene.selection.setHovered(null);
    }
  }

  onLeftClick({ hit, event: e }: ToolPointerEvent, ctx: ToolContext): void {
    if (ctx.scene.activePick) {
      if (ctx.scene.acceptsPick(hit)) ctx.scene.completePick(hit);
      return;
    }
    ctx.scene.selection.applySelection(hit ? [hit.entity] : [], e);
  }

  onDragStart(
    { hit, event: e, button, origin }: ToolDragEvent,
    ctx: ToolContext
  ): void {
    if (button !== 0) return;
    const { scene } = ctx;
    const pick = scene.activePick;
    if (pick) {
      if (!pick.multiple) return;
      this.startBoxSelect(ctx, origin, e);
      return;
    }
    if (!this.modified(e) && hit?.entity instanceof Node) {
      const node = hit.entity;
      if (!scene.selection.isSelected(node.id)) {
        scene.selection.selectOnly(node);
      }
      this.drag = {
        nodeId: node.id,
        startPos: { x: node.pos.x, z: node.pos.z },
        position: null,
      };
      ctx.setStatus(ToolStatus.Busy);
      scene.viewport.setCursor('grabbing');
      this.move(scene, origin, e);
      return;
    }
    this.startBoxSelect(ctx, origin, e);
  }

  onDragMove({ origin, event: e }: ToolDragEvent, ctx: ToolContext): void {
    if (ctx.scene.isBoxSelecting) {
      ctx.scene.updateBoxSelection(e.screen, e.world, e.shiftKey);
      return;
    }
    if (!this.drag) return;
    this.move(ctx.scene, origin, e);
  }

  onDragEnd({ hit, event: e }: ToolDragEvent, ctx: ToolContext): void {
    const { scene } = ctx;
    if (scene.isBoxSelecting) {
      scene.finishBoxSelection(e);
      ctx.setStatus(ToolStatus.Idle);
      return;
    }
    const drag = this.drag;
    this.drag = null;
    if (!drag?.position) {
      ctx.setStatus(ToolStatus.Idle);
      this.syncCursor(scene, hit);
      return;
    }
    this.applyMove(scene, drag.nodeId, drag.startPos); // restore so commit snapshots the true original
    this.commitMove(scene, drag.nodeId, drag.position);
    ctx.setStatus(ToolStatus.Idle);
    this.syncCursor(scene, hit);
  }

  onPointerCancel(_e: ViewportPointerEvent, ctx: ToolContext): void {
    this.reset(ctx);
  }

  onEscape(ctx: ToolContext): boolean {
    if (ctx.scene.isBoxSelecting) {
      ctx.scene.cancelBoxSelection();
      ctx.setStatus(ToolStatus.Idle);
      return true;
    }
    if (!this.drag) return false;
    this.reset(ctx);
    return true;
  }

  reset(ctx: ToolContext): void {
    ctx.scene.cancelBoxSelection();
    const drag = this.drag;
    this.drag = null;
    if (drag?.position) {
      this.applyMove(ctx.scene, drag.nodeId, drag.startPos); // undo history untouched
    }
    this.syncCursor(ctx.scene, undefined);
    super.reset(ctx);
  }

  private startBoxSelect(
    ctx: ToolContext,
    origin: {
      screen: { x: number; y: number };
      world: { x: number; y: number };
    },
    e: ViewportPointerEvent
  ): void {
    ctx.scene.startBoxSelection(
      origin,
      {
        screen: e.screen,
        world: e.world,
      },
      e.shiftKey
    );
    ctx.setStatus(ToolStatus.Busy);
  }

  private syncCursor(scene: Scene, hit: HitResult | undefined): void {
    const pick = scene.activePick;
    if (pick) {
      scene.viewport.setCursor(pick.cursor ?? '');
      return;
    }
    scene.viewport.setCursor(hit?.entity instanceof Node ? 'move' : '');
  }

  private move(
    scene: Scene,
    origin: { world: { x: number; y: number } },
    e: ViewportPointerEvent
  ): void {
    if (!this.drag) return;
    this.drag.position = {
      x: this.drag.startPos.x + (e.world.x - origin.world.x),
      z: this.drag.startPos.z + (e.world.y - origin.world.y),
    };
    this.applyMove(scene, this.drag.nodeId, this.drag.position);
  }

  private applyMove(
    scene: Scene,
    id: string,
    pos: { x: number; z: number }
  ): void {
    const txn = this.moveTransaction(scene, id, pos);
    if (txn) scene.repository.apply(txn); // live, no undo entry
  }

  private commitMove(
    scene: Scene,
    id: string,
    pos: { x: number; z: number }
  ): void {
    const txn = this.moveTransaction(scene, id, pos);
    if (txn) scene.repository.commit(txn);
  }

  private moveTransaction(
    scene: Scene,
    id: string,
    pos: { x: number; z: number }
  ): Transaction | null {
    const node = scene.model.nodes.get(id);
    if (!node) return null;
    const data = node.toData();
    data.coords = { x: pos.x, z: pos.z }; // full data, partial would wipe name/prescribedDisplacement
    const txn = new Transaction('Move node');
    txn.addCommand(new UpdateNodeOperation(data));
    return txn;
  }

  private modified(e: ViewportPointerEvent): boolean {
    return e.ctrlKey || e.shiftKey || e.metaKey;
  }
}

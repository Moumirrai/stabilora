import { describe, expect, it } from 'vitest';
import type { InteractionController } from '../scene/InteractionController';
import type { Scene } from '../scene/Scene';
import type { ViewportEngine } from '../viewport/ViewportEngine';
import { EventEmitter } from '../utils/EventEmitter';
import { CommandId } from '../commands/commandIds';
import { BaseTool, ToolStatus, type ToolContext } from './Tool';
import { ToolManager } from './ToolManager.svelte';

class StagedTool extends BaseTool {
  private stages = 0;

  constructor() {
    super({
      id: 'staged',
      commandId: CommandId.ToolSelectMove,
      label: 'Staged',
    });
  }

  get remaining(): number {
    return this.stages;
  }

  onActivate(ctx: ToolContext): void {
    this.stages = 2;
    ctx.setStatus(ToolStatus.Busy);
  }

  onEscape(ctx: ToolContext): boolean {
    if (this.stages === 0) return false;
    this.stages--;
    if (this.stages === 0) ctx.setStatus(ToolStatus.Idle);
    return true;
  }

  reset(ctx: ToolContext): void {
    this.stages = 0;
    super.reset(ctx);
  }
}

function createManager() {
  const viewport = {
    setCursor: () => {},
  } as unknown as ViewportEngine;

  const scene = {
    selection: { onChange: () => () => {} },
    repository: { onChange: () => () => {} },
    viewport,
  } as unknown as Scene;

  const controller = {
    onPointerMove: new EventEmitter(),
    onPointerLeave: new EventEmitter(),
    onLeftDown: new EventEmitter(),
    onLeftUp: new EventEmitter(),
    onLeftClick: new EventEmitter(),
    onRightDown: new EventEmitter(),
    onRightUp: new EventEmitter(),
    onRightClick: new EventEmitter(),
    onDragStart: new EventEmitter(),
    onDragMove: new EventEmitter(),
    onDragEnd: new EventEmitter(),
    onPointerCancel: new EventEmitter(),
  } as unknown as InteractionController;

  const manager = new ToolManager(scene, viewport, controller, 'select-move');
  const defaultTool = new BaseTool({
    id: 'select-move',
    commandId: CommandId.ToolSelectMove,
    label: 'Select',
  });
  const staged = new StagedTool();
  manager.register(defaultTool);
  manager.register(staged);
  return { manager, defaultTool, staged, controller };
}

describe('ToolManager', () => {
  it('activates the default tool on registration', () => {
    const { manager, defaultTool } = createManager();
    expect(manager.activeToolId).toBe(defaultTool.id);
  });

  it('cancels one stage at a time and keeps the tool active', () => {
    const { manager, staged } = createManager();
    manager.setActive(staged.id);

    expect(manager.activeToolId).toBe(staged.id);
    expect(manager.busy).toBe(true);

    expect(manager.escape()).toBe(true);
    expect(staged.remaining).toBe(1);
    expect(manager.activeToolId).toBe(staged.id);
    expect(manager.busy).toBe(true);

    expect(manager.escape()).toBe(true);
    expect(staged.remaining).toBe(0);
    expect(manager.activeToolId).toBe(staged.id);
    expect(manager.busy).toBe(false);

    expect(manager.escape()).toBe(true);
    expect(manager.activeToolId).toBe('select-move');
    expect(manager.busy).toBe(false);

    expect(manager.escape()).toBe(false);
  });

  it('resets pending state when switching tools', () => {
    const { manager, staged } = createManager();
    manager.setActive(staged.id);
    expect(manager.busy).toBe(true);

    manager.setActive('select-move');
    expect(staged.remaining).toBe(0);
    expect(manager.busy).toBe(false);
  });
});

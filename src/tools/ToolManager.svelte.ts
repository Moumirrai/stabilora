import type { Scene } from '../scene/Scene';
import type { ViewportEngine } from '../viewport/ViewportEngine';
import type { InteractionController } from '../scene/InteractionController';
import { ToolStatus, type Tool, type ToolContext } from './Tool';

export class ToolManager {
  private ctx: ToolContext;
  private tools = new Map<string, Tool>();
  private unsubs: Array<() => void> = [];
  private revision = $state(0);

  activeToolId = $state<string | null>(null);
  status = $state<ToolStatus>(ToolStatus.Idle);

  constructor(
    scene: Scene,
    private readonly viewport: ViewportEngine,
    controller: InteractionController,
    private readonly defaultToolId: string
  ) {
    this.ctx = {
      scene,
      setStatus: (status) => {
        this.status = status;
      },
    };

    this.unsubs.push(
      controller.onPointerMove.subscribe((e) =>
        this.active?.onPointerMove(e, this.ctx)
      ),
      controller.onPointerLeave.subscribe((e) =>
        this.active?.onPointerLeave(e, this.ctx)
      ),
      controller.onLeftDown.subscribe((e) =>
        this.active?.onLeftDown(e, this.ctx)
      ),
      controller.onLeftUp.subscribe((e) => this.active?.onLeftUp(e, this.ctx)),
      controller.onLeftClick.subscribe((e) =>
        this.active?.onLeftClick(e, this.ctx)
      ),
      controller.onRightDown.subscribe((e) =>
        this.active?.onRightDown(e, this.ctx)
      ),
      controller.onRightUp.subscribe((e) =>
        this.active?.onRightUp(e, this.ctx)
      ),
      controller.onRightClick.subscribe((e) =>
        this.active?.onRightClick(e, this.ctx)
      ),
      controller.onDragStart.subscribe((e) =>
        this.active?.onDragStart(e, this.ctx)
      ),
      controller.onDragMove.subscribe((e) =>
        this.active?.onDragMove(e, this.ctx)
      ),
      controller.onDragEnd.subscribe((e) =>
        this.active?.onDragEnd(e, this.ctx)
      ),
      controller.onPointerCancel.subscribe((e) =>
        this.active?.onPointerCancel(e, this.ctx)
      ),
      scene.selection.onChange(() => this.refresh()),
      scene.repository.onChange(() => this.refresh())
    );
  }

  get busy(): boolean {
    return this.status !== ToolStatus.Idle;
  }

  get active(): Tool | undefined {
    const tool =
      this.activeToolId !== null
        ? this.tools.get(this.activeToolId)
        : undefined;
    if (tool && tool.enabled) return tool;
    const fallback = this.tools.get(this.defaultToolId);
    return fallback && fallback.enabled ? fallback : undefined;
  }

  get all(): Tool[] {
    this.revision;
    return [...this.tools.values()];
  }

  isToolEnabled(id: string): boolean {
    this.revision;
    const tool = this.tools.get(id);
    return Boolean(tool?.enabled);
  }

  register(tool: Tool): void {
    this.tools.set(tool.id, tool);
    tool.updateEnabled(this.ctx);
    if (
      this.activeToolId === null &&
      tool.id === this.defaultToolId &&
      tool.enabled
    ) {
      this.activeToolId = tool.id;
      this.active?.onActivate(this.ctx);
    }
    this.revision++;
  }

  setActive(id: string): boolean {
    const tool = this.tools.get(id);
    if (!tool || !tool.enabled) return false;
    if (this.activeToolId !== id) {
      this.active?.onDeactivate(this.ctx);
      this.activeToolId = id;
      this.active?.onActivate(this.ctx);
      this.revision++;
    }
    return true;
  }

  /** Cancel one pending interaction step; when idle return to the default tool. */
  escape(): boolean {
    if (this.active?.onEscape(this.ctx)) return true;
    if (this.activeToolId === this.defaultToolId) return false;
    return this.setActive(this.defaultToolId);
  }

  setEnabled(id: string, enabled: boolean): void {
    const tool = this.tools.get(id);
    if (!tool || tool.enabled === enabled) return;
    tool.enabled = enabled;
    this.revision++;
  }

  refresh(): void {
    const before = this.stateKey();
    for (const tool of this.tools.values()) tool.updateEnabled(this.ctx);
    if (this.stateKey() !== before) this.revision++;
  }

  destroy(): void {
    for (const unsub of this.unsubs) unsub();
    this.unsubs = [];
    this.active?.onDeactivate(this.ctx);
    this.tools.clear();
    this.activeToolId = null;
    this.status = ToolStatus.Idle;
    this.viewport.setCursor('');
  }

  private stateKey(): string {
    return `${this.activeToolId}|${[...this.tools.values()].map((t) => (t.enabled ? 1 : 0)).join('')}`;
  }
}

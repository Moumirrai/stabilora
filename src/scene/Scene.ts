import {
  Model,
  ModelRepository,
  Solver,
  type SolveResult,
} from '@stabilora/arcora';
import { SpatialIndex } from '../spatial/SpatialIndex';
import {
  hitTestPrecise,
  type HitResult,
  type PickEntity,
} from '../spatial/hitTest';
import { NodeMesh } from '../viewport/rendering/primitives/NodeMesh';
import { InstancedBeamLineGroup } from '../viewport/rendering/primitives/InstancedBeamLineGroup';
import { SupportMesh } from '../viewport/rendering/primitives/SupportMesh';
import { ReactionMesh } from '../viewport/rendering/primitives/ReactionMesh';
import type {
  ViewportCaptureOptions,
  ViewportEngine,
} from '../viewport/ViewportEngine';
import {
  LabelLayer,
  type LabelLayerOptions,
} from '../viewport/rendering/labels/LabelLayer';
import { NodeLabels } from './NodeLabels';
import { REACTION_LABEL_CHANNEL, ReactionLabels } from './ReactionLabels';
import { SelectionController } from './SelectionController';
import { InteractionController } from './InteractionController';
import { ToolManager } from '../tools/ToolManager.svelte';
import { SelectMoveTool } from '../tools/SelectMoveTool';
import { HandTool } from '../tools/HandTool';
import { collectSupportInstances } from './supports/collectSupports';
import {
  collectReactionInstances,
  type ReactionDatum,
} from './supports/collectReactions';
import { SceneState } from './SceneState.svelte';

const EMPTY_VIEW_EXTENT = 20;
const EMPTY_VIEW_BOUNDS = {
  minX: -EMPTY_VIEW_EXTENT,
  minY: -EMPTY_VIEW_EXTENT,
  maxX: EMPTY_VIEW_EXTENT,
  maxY: EMPTY_VIEW_EXTENT,
};

export interface SceneOptions {
  labels?: LabelLayerOptions;
}

export type PickEntityClass<T extends PickEntity = PickEntity> = abstract new (
  ...args: never[]
) => T;

export interface PickRequest<T extends PickEntity = PickEntity> {
  accept: readonly PickEntityClass<T>[];
  onPick(entity: T): void;
  onCancel?(): void;
  cursor?: string;
  hint?: string;
}

export class Scene {
  readonly model: Model;
  readonly solver: Solver;
  readonly repository: ModelRepository;
  readonly spatialIndex: SpatialIndex;

  readonly nodeMesh: NodeMesh;
  readonly beamGroup: InstancedBeamLineGroup;
  private readonly supportMesh: SupportMesh;
  private readonly reactionMesh: ReactionMesh;
  readonly selection = new SelectionController();

  readonly labels: LabelLayer;
  readonly nodeLabels: NodeLabels;
  readonly reactionLabels: ReactionLabels;

  private reactionData: ReactionDatum[] = [];
  private reactionsVisible = true;

  readonly viewport: ViewportEngine;
  private unsubOnChange: () => void;
  private unsubSolve: () => void;
  private unsubSelection: () => void;
  readonly interaction: InteractionController;
  readonly tools: ToolManager;
  readonly state = new SceneState();

  lastSolveMs = 0;
  private solveScheduled = false;
  private solveFrame = 0;
  private pickRequest: PickRequest | null = null;

  // font load is cached; scene owns its label batch like the batches below
  static async create(
    viewport: ViewportEngine,
    options: SceneOptions = {}
  ): Promise<Scene> {
    const labels = await LabelLayer.create(viewport, options.labels);
    return new Scene(viewport, labels);
  }

  private constructor(viewport: ViewportEngine, labels: LabelLayer) {
    this.viewport = viewport;
    this.labels = labels;
    this.model = new Model();
    this.solver = new Solver(this.model);
    this.repository = new ModelRepository(this.model);
    this.spatialIndex = new SpatialIndex();

    this.nodeMesh = new NodeMesh(viewport.viewportUniforms);
    this.beamGroup = new InstancedBeamLineGroup(
      viewport.camera.cameraUniforms,
      {
        thickness: 3.0,
        dashLength: 8.0,
        gapLength: 8.0,
        offset: 6.0,
      }
    );
    this.supportMesh = new SupportMesh(viewport.camera.cameraUniforms);
    this.reactionMesh = new ReactionMesh(viewport.camera.cameraUniforms);
    this.reactionMesh.visible = false;

    viewport.worldContainer.addChild(this.beamGroup);
    viewport.worldContainer.addChild(this.supportMesh);
    viewport.worldContainer.addChild(this.reactionMesh);
    viewport.worldContainer.addChild(this.nodeMesh);

    this.nodeLabels = new NodeLabels(this.model, this.labels);
    this.reactionLabels = new ReactionLabels(this.labels, viewport);
    this.unsubOnChange = this.repository.onChange((event) => {
      if (event.type === 'reset') {
        this.onModelRestored();
        return;
      }
      this.selection.prune(
        (entity) =>
          this.model.nodes.get(entity.id) === entity ||
          this.model.elements.get(entity.id) === entity
      );
      const changes = event.changes;
      this.spatialIndex.sync(changes, this.model);
      this.nodeLabels.sync(changes);
      this.renderSync();
      // solve last so a solver failure can never block the visual update
      this.scheduleSolve();
    });
    this.nodeLabels.syncAll();

    this.unsubSolve = this.solver.onSolve((result) => {
      if (result) this.renderReactions(result);
      else this.clearReactions();
    });

    this.unsubSelection = this.selection.onChange(() => this.renderSelection());

    this.interaction = new InteractionController(this, viewport);
    this.tools = new ToolManager(
      this,
      viewport,
      this.interaction,
      SelectMoveTool.ID
    );
    this.tools.register(new SelectMoveTool());
    this.tools.register(new HandTool());
    this.interaction.onMiddleDoubleClick.subscribe(() => this.fitInView());
  }

  private onModelRestored(): void {
    this.selection.clearSelection();
    this.selection.setHovered(null);
    this.solver.clear();
    this.spatialIndex.rebuild(this.model);
    this.nodeLabels.syncAll();
    this.renderSync();
    this.scheduleSolve();
  }

  renderSync(): void {
    this.renderSceneGeometry();
    this.renderSupports();
    this.viewport.requestRender();
  }

  // Supports are not selection-aware. If that changes, this path must rebuild them.
  renderSelection(): void {
    this.renderSceneGeometry();
    this.viewport.requestRender();
  }

  private renderSceneGeometry(): void {
    const model = this.model;

    this.nodeMesh.update([...model.nodes.values()], (id) =>
      this.selection.getState(id)
    );

    const elemArr = [...model.elements.values()];
    this.beamGroup.prepare(elemArr.length);
    let i = 0;
    for (const element of elemArr) {
      const nodeA = model.nodes.get(element.nodeIDs[0]);
      const nodeB = model.nodes.get(element.nodeIDs[1]);
      if (!nodeA || !nodeB) continue;
      this.beamGroup.setBeam(
        i,
        nodeA.pos.x,
        nodeA.pos.z,
        nodeB.pos.x,
        nodeB.pos.z
      );
      this.beamGroup.setBeamState(i, this.selection.getState(element.id));
      i++;
    }

    this.beamGroup.submit(i);
  }

  private renderSupports(): void {
    const instances = collectSupportInstances(this.model);
    this.supportMesh.update(instances);
    this.supportMesh.visible = instances.length > 0;
  }

  private renderReactions(res: SolveResult): void {
    this.reactionData = collectReactionInstances(
      this.model,
      this.solver.dofIndex,
      res.reactions
    );
    this.reactionMesh.update(this.reactionData);
    this.reactionMesh.visible =
      this.reactionsVisible && this.reactionData.length > 0;
    this.reactionLabels.update(this.reactionData);
    this.viewport.requestRender();
  }

  private clearReactions(): void {
    this.reactionData = [];
    this.reactionMesh.update([]);
    this.reactionMesh.visible = false;
    this.reactionLabels.clear();
    this.viewport.requestRender();
  }

  get reactions(): readonly ReactionDatum[] {
    return this.reactionData;
  }

  setSupportSize(size: number): void {
    this.supportMesh.setSize(size);
    this.viewport.requestRender();
  }

  setReactionSize(size: number): void {
    this.reactionMesh.setSize(size);
    this.reactionLabels.setReactionSizePx(size);
  }

  setReactionsVisible(visible: boolean): void {
    this.reactionsVisible = visible;
    this.reactionMesh.visible = visible && this.reactionData.length > 0;
    this.setChannelVisible(REACTION_LABEL_CHANNEL, visible);
    this.reactionLabels.update(this.reactionData);
  }

  requestRender(): void {
    this.viewport.requestRender();
  }

  /** Set the font size for a label channel (default 0). */
  setLabelSize(px: number, channel = 0): void {
    this.labels.setChannelFontSizePx(channel, px);
  }

  setChannelVisible(channel: number, visible: boolean): void {
    this.labels.setChannelVisible(channel, visible);
  }

  captureCanvas(options?: ViewportCaptureOptions): HTMLCanvasElement {
    const bounds = this.viewBounds() ?? EMPTY_VIEW_BOUNDS;
    return this.viewport.captureCanvas(bounds, {
      ...options,
      hidden: [...(options?.hidden ?? []), this.reactionMesh],
    });
  }

  fitInView(instant?: boolean): void {
    const bounds = this.viewBounds();
    if (!bounds) {
      this.viewport.camera.zoomToRect(EMPTY_VIEW_BOUNDS, { instant });
      return;
    }
    this.viewport.camera.zoomToRect(bounds, { marginPercent: 0.08, instant });
  }

  private viewBounds() {
    const bbox = this.spatialIndex.boundingBox();
    return bbox &&
      isFinite(bbox.maxX - bbox.minX) &&
      isFinite(bbox.maxY - bbox.minY)
      ? bbox
      : null;
  }

  hitTest(
    worldX: number,
    worldZ: number,
    tolerance: number
  ): HitResult | undefined {
    const candidates = this.spatialIndex.searchNearest(
      worldX,
      worldZ,
      tolerance
    );
    return hitTestPrecise(
      this.model,
      candidates,
      { x: worldX, z: worldZ },
      tolerance
    );
  }

  get activePick(): PickRequest | null {
    return this.pickRequest;
  }

  /**
   * Request a one-shot entity pick from the viewport. The accepted entity
   * classes determine both filtering and the `onPick` callback type.
   */
  startPick<T extends PickEntity>(request: PickRequest<T>): void {
    if (this.pickRequest) this.cancelPick();
    this.tools.setActive(SelectMoveTool.ID);
    this.pickRequest = request;
    if (request.cursor) this.viewport.setCursor(request.cursor);
    this.state.pickHint = request.hint ?? null;
  }

  acceptsPick(hit: HitResult | undefined): hit is HitResult {
    const request = this.pickRequest;
    if (!request || !hit) return false;
    return request.accept.some(
      (EntityClass) => hit.entity instanceof EntityClass
    );
  }

  completePick(hit: HitResult): void {
    const request = this.pickRequest;
    if (!request || !this.acceptsPick(hit)) return;
    this.clearPick();
    request.onPick(hit.entity);
  }

  cancelPick(): void {
    const request = this.pickRequest;
    if (!request) return;
    this.clearPick();
    request.onCancel?.();
  }

  cancelInteraction(): void {
    if (this.pickRequest) {
      this.cancelPick();
      return;
    }
    if (this.tools.escape()) return;
    this.selection.clearSelection();
  }

  private clearPick(): void {
    this.pickRequest = null;
    this.viewport.setCursor('');
    this.state.pickHint = null;
  }

  undo(): void {
    this.repository.undo();
  }

  redo(): void {
    this.repository.redo();
  }

  // rate limit solves to one per frame
  scheduleSolve(): void {
    if (this.solveScheduled) return;
    this.solveScheduled = true;
    this.solveFrame = requestAnimationFrame(() => {
      this.solveScheduled = false;
      this.solveFrame = 0;
      this.solve();
    });
  }

  // debug solve first load case only
  solve(): SolveResult | null {
    const loadCaseId = this.model.loadCases.keys().next().value;
    if (!loadCaseId) {
      this.solver.clear();
      return null;
    }
    try {
      const startTime = performance.now();
      const res = this.solver.solve(loadCaseId);
      this.lastSolveMs = performance.now() - startTime;
      console.log(`Solve took ${this.lastSolveMs.toFixed(2)} ms`);
      return res;
    } catch (err) {
      console.error('Solve failed', err);
      this.solver.clear();
      return null;
    }
  }

  destroy(): void {
    if (this.solveScheduled) cancelAnimationFrame(this.solveFrame);
    this.solveScheduled = false;
    this.cancelPick();
    this.tools.destroy();
    this.interaction.destroy();
    this.unsubSolve();
    this.unsubSelection();
    this.unsubOnChange();
    this.nodeLabels.dispose();
    this.reactionLabels.dispose();
    this.labels.dispose();
    this.nodeMesh.destroy();
    this.beamGroup.destroy();
    this.supportMesh.destroy();
    this.reactionMesh.destroy();
    this.solver.destroy();
  }
}

import {
  Model,
  ModelRepository,
  Solver,
  type SolveResult,
} from '@stabilora/arcora';
import {
  HitIndex,
  type HitEntry,
  type HitResult,
  type PickEntity,
} from '../spatial/HitIndex';
import { NodeMesh } from '../viewport/rendering/primitives/NodeMesh';
import { InstancedBeamLineGroup } from '../viewport/rendering/primitives/InstancedBeamLineGroup';
import { SupportMesh } from '../viewport/rendering/primitives/SupportMesh';
import { ReactionMesh } from '../viewport/rendering/primitives/ReactionMesh';
import { EnvelopeChannels } from '../viewport/rendering/primitives/EnvelopeChannels';
import { GlyphMesh } from '../viewport/rendering/primitives/GlyphMesh';
import { LOAD_ENVELOPE_STYLE } from '../viewport/rendering/primitives/envelopeStyle';
import {
  DEFAULT_LOAD_COLOR,
  DEFAULT_LOAD_GLYPH_SIZE,
  DEFAULT_LOAD_GLYPH_STROKE,
  LOAD_ENVELOPE_CHANNEL,
} from '../viewport/rendering/primitives/loadStyle';
import {
  LOAD_GLYPH_DEFS,
  type LoadGlyphName,
} from '../viewport/rendering/glyphs/loadGlyphs';
import {
  collectLoadDisplay,
  type LoadDisplay,
} from './loads/collectLoadDisplay';
import { collectLoadHitEntries } from './loads/loadHitEntries';
import { collectLabelHitEntries } from './labelHitEntries';
import type {
  ViewportCaptureOptions,
  ViewportEngine,
  ViewportPointerEvent,
} from '../viewport/ViewportEngine';
import {
  LabelLayer,
  type LabelLayerOptions,
} from '../viewport/rendering/labels/LabelLayer';
import { LoadLabels } from './LoadLabels';
import { NodeLabels } from './NodeLabels';
import { REACTION_LABEL_CHANNEL, ReactionLabels } from './ReactionLabels';
import { SelectionController, type Selectable } from './SelectionController';
import {
  entitiesInSelectionBox,
  selectionBoxFromWorld,
  selectionBoxMode,
} from './boxSelection';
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
import { resolveActiveLoadCaseId } from './activeLoadCase';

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

interface PickRequestOptions<T extends PickEntity> {
  accept: readonly PickEntityClass<T>[];
  onCancel?(): void;
  cursor?: string;
  hint?: string;
}

export interface SinglePickRequest<
  T extends PickEntity = PickEntity,
> extends PickRequestOptions<T> {
  multiple?: false;
  onPick(entity: T): void;
}

export interface MultiplePickRequest<
  T extends PickEntity = PickEntity,
> extends PickRequestOptions<T> {
  multiple: true;
  onPick(entities: T[]): void;
}

export type PickRequest<T extends PickEntity = PickEntity> =
  | SinglePickRequest<T>
  | MultiplePickRequest<T>;

type BoxSelection = {
  origin: { screen: { x: number; y: number }; world: { x: number; y: number } };
  current: {
    screen: { x: number; y: number };
    world: { x: number; y: number };
  };
  matches: PickEntity[];
};

export class Scene {
  readonly model: Model;
  readonly solver: Solver;
  readonly repository: ModelRepository;
  readonly hitIndex: HitIndex;

  readonly nodeMesh: NodeMesh;
  readonly beamGroup: InstancedBeamLineGroup;
  private readonly supportMesh: SupportMesh;
  private readonly reactionMesh: ReactionMesh;
  private readonly loadEnvelopes: EnvelopeChannels;
  private readonly loadGlyphs: GlyphMesh<LoadGlyphName>;
  private loadDisplay: LoadDisplay = {
    envelopes: [],
    glyphs: [],
    labels: [],
    widthScale: 1,
  };
  readonly selection = new SelectionController();

  readonly labels: LabelLayer;
  readonly nodeLabels: NodeLabels;
  readonly reactionLabels: ReactionLabels;
  readonly loadLabels: LoadLabels;

  private reactionData: ReactionDatum[] = [];
  private reactionsVisible = true;

  readonly viewport: ViewportEngine;
  private unsubOnChange: () => void;
  private unsubCamera: () => void;
  private unsubSolve: () => void;
  private unsubSelection: () => void;
  readonly interaction: InteractionController;
  readonly tools: ToolManager;
  readonly state = new SceneState();
  private readonly activeLoadCaseListeners = new Set<() => void>();

  lastSolveMs = 0;
  private solveScheduled = false;
  private solveFrame = 0;
  private pickRequest: PickRequest | null = null;
  private hitOverlayScale = -1;
  private boxSelection: BoxSelection | null = null;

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
    this.hitIndex = new HitIndex();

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
    this.loadEnvelopes = new EnvelopeChannels(viewport.camera.cameraUniforms);
    this.loadEnvelopes.ensureChannel(LOAD_ENVELOPE_CHANNEL, {
      style: LOAD_ENVELOPE_STYLE,
      color: DEFAULT_LOAD_COLOR,
      visible: false,
    });
    this.loadGlyphs = new GlyphMesh(viewport.camera.cameraUniforms, {
      defs: LOAD_GLYPH_DEFS,
      size: DEFAULT_LOAD_GLYPH_SIZE,
      stroke: DEFAULT_LOAD_GLYPH_STROKE,
      color: DEFAULT_LOAD_COLOR,
      label: 'LoadMesh',
    });
    this.loadGlyphs.visible = false;

    viewport.worldContainer.addChild(this.loadEnvelopes);
    viewport.worldContainer.addChild(this.loadGlyphs);
    viewport.worldContainer.addChild(this.beamGroup);
    viewport.worldContainer.addChild(this.supportMesh);
    viewport.worldContainer.addChild(this.reactionMesh);
    viewport.worldContainer.addChild(this.nodeMesh);

    this.nodeLabels = new NodeLabels(this.model, this.labels);
    this.reactionLabels = new ReactionLabels(this.labels, viewport);
    this.loadLabels = new LoadLabels(this.labels, viewport);
    this.unsubCamera = viewport.camera.onUpdate.subscribe((camera) => {
      if (camera.scale !== this.hitOverlayScale) this.refreshHitOverlay();
    });
    this.unsubOnChange = this.repository.onChange((event) => {
      if (event.type === 'reset') {
        this.onModelRestored();
        return;
      }
      this.selection.prune((entity) => this.isSelectableEntity(entity));
      const changes = event.changes;
      this.hitIndex.syncModel(changes, this.model);
      this.nodeLabels.sync(changes);
      this.reconcileActiveLoadCase();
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
    this.hitIndex.rebuildModel(this.model);
    this.nodeLabels.syncAll();
    this.setActiveLoadCaseState(
      resolveActiveLoadCaseId([...this.model.loadCases.keys()], null)
    );
    this.renderSync();
    this.scheduleSolve();
  }

  renderSync(): void {
    this.renderSceneGeometry();
    this.renderLoads();
    this.renderSupports();
    this.viewport.requestRender();
  }

  // Supports are not selection-aware. If that changes, this path must rebuild them.
  renderSelection(): void {
    const model = this.model;
    this.nodeMesh.updateStates(
      [...model.nodes.values()].map((node) => this.selection.getState(node.id))
    );

    const elementStates: number[] = [];
    for (const element of model.elements.values()) {
      const nodeA = model.nodes.get(element.nodeIDs[0]);
      const nodeB = model.nodes.get(element.nodeIDs[1]);
      if (!nodeA || !nodeB) continue;
      elementStates.push(this.selection.getState(element.id));
    }
    this.beamGroup.updateStates(elementStates);

    this.loadEnvelopes.updateStates(
      LOAD_ENVELOPE_CHANNEL,
      this.loadDisplay.envelopes.map((envelope) =>
        this.selection.getState(envelope.loadId)
      )
    );
    this.loadGlyphs.updateStates(
      this.loadDisplay.glyphs.map((glyph) =>
        this.selection.getState(glyph.loadId)
      )
    );
    this.nodeLabels.updateStates((nodeId) => this.selection.getState(nodeId));
    this.loadLabels.updateStates((loadId) => this.selection.getState(loadId));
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

  private renderLoads(): void {
    const display = collectLoadDisplay(this.model, this.activeLoadCaseId);
    this.loadDisplay = display;
    this.loadEnvelopes.setEnvelopes(
      LOAD_ENVELOPE_CHANNEL,
      display.envelopes,
      (envelope) => this.selection.getState(envelope.loadId)
    );
    this.loadEnvelopes.setVisible(
      LOAD_ENVELOPE_CHANNEL,
      display.envelopes.length > 0
    );
    this.loadGlyphs.update(display.glyphs, (glyph) =>
      this.selection.getState(glyph.loadId)
    );
    this.loadGlyphs.visible = display.glyphs.length > 0;
    this.loadLabels.update(display.labels, (loadId) =>
      this.selection.getState(loadId)
    );
    this.refreshHitOverlay();
  }

  private refreshHitOverlay(): void {
    const scale = this.viewport.camera.getState().scale || 1;
    this.hitOverlayScale = scale;
    this.hitIndex.setVisualEntries([
      ...collectLabelHitEntries(
        this.nodeLabels.getHitRects(scale),
        this.model.nodes,
        'node'
      ),
      ...collectLabelHitEntries(
        this.loadLabels.getHitRects(),
        this.model.loads,
        'load'
      ),
      ...collectLoadHitEntries(this.loadDisplay, this.model.loads, scale),
    ]);
  }

  private renderSupports(): void {
    const instances = collectSupportInstances(this.model);
    this.supportMesh.update(instances);
    this.supportMesh.visible = instances.length > 0;
  }

  /** The load case currently displayed and solved; falls back to the first one. */
  get activeLoadCaseId(): string | null {
    return resolveActiveLoadCaseId(
      [...this.model.loadCases.keys()],
      this.state.activeLoadCaseId
    );
  }

  onActiveLoadCaseChange(listener: () => void): () => void {
    this.activeLoadCaseListeners.add(listener);
    return () => this.activeLoadCaseListeners.delete(listener);
  }

  setActiveLoadCase(id: string | null): void {
    if (id !== null && !this.model.loadCases.has(id)) return;
    const next = resolveActiveLoadCaseId([...this.model.loadCases.keys()], id);
    if (!this.setActiveLoadCaseState(next)) return;
    this.selection.prune((entity) => this.isSelectableEntity(entity));
    this.renderLoads();
    this.scheduleSolve();
    this.viewport.requestRender();
  }

  private reconcileActiveLoadCase(): void {
    this.setActiveLoadCaseState(this.activeLoadCaseId);
  }

  private setActiveLoadCaseState(id: string | null): boolean {
    if (id === this.state.activeLoadCaseId) return false;
    this.state.activeLoadCaseId = id;
    for (const listener of this.activeLoadCaseListeners) listener();
    return true;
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
    this.refreshHitOverlay();
  }

  setChannelVisible(channel: number, visible: boolean): void {
    this.labels.setChannelVisible(channel, visible);
    this.refreshHitOverlay();
  }

  captureCanvas(options?: ViewportCaptureOptions): HTMLCanvasElement {
    const bounds = this.viewBounds() ?? EMPTY_VIEW_BOUNDS;
    return this.viewport.captureCanvas(bounds, {
      ...options,
      hidden: [
        ...(options?.hidden ?? []),
        this.reactionMesh,
        this.loadEnvelopes,
        this.loadGlyphs,
      ],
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
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (const node of this.model.nodes.values()) {
      minX = Math.min(minX, node.pos.x);
      minZ = Math.min(minZ, node.pos.z);
      maxX = Math.max(maxX, node.pos.x);
      maxZ = Math.max(maxZ, node.pos.z);
    }
    if (!Number.isFinite(minX)) return null;
    return { minX, minY: minZ, maxX, maxY: maxZ };
  }

  hitTest(
    worldX: number,
    worldZ: number,
    tolerance: number
  ): HitResult | undefined {
    const request = this.pickRequest;
    const filter = request
      ? (entry: HitEntry) => this.acceptsEntity(request, entry.entity)
      : undefined;
    return this.hitIndex.pick({
      point: { x: worldX, z: worldZ },
      tolerance,
      filter,
    });
  }

  private isSelectableEntity(entity: Selectable): boolean {
    if (this.model.nodes.get(entity.id) === entity) return true;
    if (this.model.elements.get(entity.id) === entity) return true;
    const load = this.model.loads.get(entity.id);
    return load === entity && load.loadCaseID === this.activeLoadCaseId;
  }

  get activePick(): PickRequest | null {
    return this.pickRequest;
  }

  get isBoxSelecting(): boolean {
    return this.boxSelection !== null;
  }

  startBoxSelection(
    origin: {
      screen: { x: number; y: number };
      world: { x: number; y: number };
    },
    current: {
      screen: { x: number; y: number };
      world: { x: number; y: number };
    },
    shiftKey = false
  ): void {
    if (this.pickRequest && !this.pickRequest.multiple) return;
    const gesture: BoxSelection = {
      origin: {
        screen: { ...origin.screen },
        world: { ...origin.world },
      },
      current: {
        screen: { ...current.screen },
        world: { ...current.world },
      },
      matches: [],
    };
    this.boxSelection = gesture;
    this.selection.setHovered(null);
    this.refreshBoxPreview(gesture, shiftKey);
    this.drawBoxSelection(gesture);
  }

  updateBoxSelection(
    screen: { x: number; y: number },
    world: { x: number; y: number },
    shiftKey = false
  ): void {
    const gesture = this.boxSelection;
    if (!gesture) return;
    gesture.current = {
      screen: { ...screen },
      world: { ...world },
    };
    this.refreshBoxPreview(gesture, shiftKey);
    this.drawBoxSelection(gesture);
  }

  finishBoxSelection(e: ViewportPointerEvent): void {
    const gesture = this.endBoxSelection();
    if (!gesture) return;

    const matches = gesture.matches;
    const pick = this.pickRequest;
    if (pick) {
      if (pick.multiple && matches.length > 0) {
        this.clearPick();
        pick.onPick(matches);
      }
      return;
    }

    this.selection.applySelection(matches, e);
  }

  cancelBoxSelection(): void {
    this.endBoxSelection();
  }

  private endBoxSelection(): BoxSelection | null {
    const gesture = this.boxSelection;
    if (!gesture) return null;
    this.boxSelection = null;
    this.viewport.setSelectionBox(null);
    this.selection.clearPreview();
    return gesture;
  }

  /**
   * Request an entity pick from the viewport. The accepted entity classes
   * determine filtering and the `onPick` callback type.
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
    return this.acceptsEntity(request, hit.entity);
  }

  completePick(hit: HitResult): void {
    const request = this.pickRequest;
    if (!request || !this.acceptsPick(hit)) return;
    this.clearPick();
    if (request.multiple) {
      request.onPick([hit.entity]);
    } else {
      request.onPick(hit.entity);
    }
  }

  cancelPick(): void {
    const request = this.pickRequest;
    if (!request) return;
    this.clearPick();
    request.onCancel?.();
  }

  cancelInteraction(): void {
    if (this.tools.escape()) return;
    if (this.pickRequest) {
      this.cancelPick();
      return;
    }
    this.selection.clearSelection();
  }

  private acceptsEntity(request: PickRequest, entity: PickEntity): boolean {
    return request.accept.some((EntityClass) => entity instanceof EntityClass);
  }

  private refreshBoxPreview(gesture: BoxSelection, shiftKey: boolean): void {
    const mode = selectionBoxMode(
      gesture.origin.screen.x,
      gesture.current.screen.x
    );
    const box = selectionBoxFromWorld(
      { x: gesture.origin.world.x, z: gesture.origin.world.y },
      { x: gesture.current.world.x, z: gesture.current.world.y }
    );
    const pick = this.pickRequest;
    const matches = entitiesInSelectionBox(this, box, mode).filter(
      (entity) => !pick || this.acceptsEntity(pick, entity)
    );
    gesture.matches = matches;
    const removing = shiftKey && !pick;
    this.selection.setPreview(
      removing ? [] : matches,
      removing
        ? matches.filter((entity) => this.selection.isSelected(entity.id))
        : []
    );
  }

  private drawBoxSelection(gesture: BoxSelection): void {
    const { origin, current } = gesture;
    this.viewport.setSelectionBox(
      {
        x: Math.min(origin.screen.x, current.screen.x),
        y: Math.min(origin.screen.y, current.screen.y),
        width: Math.abs(current.screen.x - origin.screen.x),
        height: Math.abs(current.screen.y - origin.screen.y),
      },
      selectionBoxMode(origin.screen.x, current.screen.x)
    );
  }

  private clearPick(): void {
    this.cancelBoxSelection();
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

  solve(): SolveResult | null {
    const loadCaseId = this.activeLoadCaseId;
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
    this.cancelBoxSelection();
    this.cancelPick();
    this.tools.destroy();
    this.interaction.destroy();
    this.unsubSolve();
    this.unsubSelection();
    this.unsubOnChange();
    this.unsubCamera();
    this.nodeLabels.dispose();
    this.reactionLabels.dispose();
    this.loadLabels.dispose();
    this.labels.dispose();
    this.nodeMesh.destroy();
    this.beamGroup.destroy();
    this.supportMesh.destroy();
    this.reactionMesh.destroy();
    this.loadEnvelopes.destroy();
    this.loadGlyphs.destroy();
    this.solver.destroy();
  }
}

import { Application, Container, Graphics, Rectangle, Ticker } from 'pixi.js';
import { CameraController, type CameraConfig } from './CameraController';
import { DotGridMesh } from './rendering/primitives/DotGridMesh';
import type { CameraState } from './CameraController';
import { ViewportUniforms } from './rendering/primitives/ViewportUniforms';
import { EventEmitter } from '../utils/EventEmitter';
import type { BoxSelectionMode } from '../scene/boxSelection';

export type ViewportCaptureBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export type ViewportCaptureInsets = {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
};

export type ViewportCaptureOptions = {
  size?: number;
  insets?: ViewportCaptureInsets;
  hidden?: Array<{ visible: boolean }>;
};

const CAPTURE_SIZE = 1024;
const CAPTURE_SAFETY_PADDING = 20;
const SELECTION_BOX_FADE_MS = 160;

export interface ViewportEngineOptions {
  camera?: CameraConfig;
}

export type ViewportPointerType =
  | 'pointerdown'
  | 'pointermove'
  | 'pointerup'
  | 'pointercancel'
  | 'pointerleave';

export type ViewportPointerEvent = {
  type: ViewportPointerType;
  button: number;
  screen: { x: number; y: number };
  world: { x: number; y: number };
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  originalEvent: PointerEvent | MouseEvent;
  doubleClick: boolean;
};

export class ViewportEngine {
  public app: Application;

  // main world container (modelspace, grid)
  public worldContainer: Container;
  // static locked container (labels, gui)
  public screenContainer: Container;

  public camera: CameraController;
  public cameraUnsubscriber: () => void;

  public grid: DotGridMesh;
  private selectionBoxGraphic: Graphics;
  private selectionBoxFadeStart: number | null = null;

  // emitted before every viewport render
  public readonly onBeforeRender = new EventEmitter<void>();

  private container: HTMLDivElement;
  private resizeObserver: ResizeObserver;
  private prevWidth = 0;
  private prevHeight = 0;

  public viewportUniforms = new ViewportUniforms();

  public onPointerEvent = new EventEmitter<ViewportPointerEvent>();

  private renderPending = false;
  private destroyed = false;

  private constructor(
    app: Application,
    container: HTMLDivElement,
    options: ViewportEngineOptions = {}
  ) {
    this.app = app;
    this.container = container;
    this.prevWidth = this.container.clientWidth;
    this.prevHeight = this.container.clientHeight;

    // setup world container (modelspace, grid)
    this.worldContainer = new Container();
    this.worldContainer.label = 'worldLayer';
    this.app.stage.addChild(this.worldContainer);

    // setup screen container (labels, gui)
    this.screenContainer = new Container();
    this.screenContainer.label = 'screenLayer';
    this.app.stage.addChild(this.screenContainer);

    this.selectionBoxGraphic = new Graphics();
    this.selectionBoxGraphic.visible = false;
    this.screenContainer.addChild(this.selectionBoxGraphic);

    // initialize camera
    this.camera = new CameraController(
      this.worldContainer,
      this.app.canvas as HTMLCanvasElement,
      options.camera
    );

    this.cameraUnsubscriber = this.camera.onUpdate.subscribe(
      this.handleCameraUpdate
    );

    this.grid = new DotGridMesh(
      this.camera.cameraUniforms,
      this.viewportUniforms
    );
    this.worldContainer.addChildAt(this.grid, 0);

    // Initialize uniforms
    this.viewportUniforms.uniforms.uStageSize = [
      this.app.screen.width,
      this.app.screen.height,
    ];
    this.viewportUniforms.uniforms.uRes = this.app.renderer.resolution;

    const initialRect = this.getViewportRect();
    this.grid.position.set(initialRect.x, initialRect.y);
    this.grid.scale.set(initialRect.width, initialRect.height);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    const canvas = this.app.canvas as HTMLCanvasElement;
    canvas.addEventListener('pointerdown', this.pointerDownHandler);
    canvas.addEventListener('pointermove', this.pointerMoveHandler);
    canvas.addEventListener('pointerup', this.pointerUpHandler);
    canvas.addEventListener('pointercancel', this.pointerCancelHandler);
    canvas.addEventListener('pointerleave', this.pointerLeaveHandler);
    canvas.addEventListener('auxclick', this.auxClickHandler);
  }

  private handleCameraUpdate = (state: CameraState): void => {
    const rect = this.getViewportRect();
    this.grid.position.set(rect.x, rect.y);
    this.grid.scale.set(rect.width, rect.height);
    this.requestRender();
  };

  private render(): void {
    if (this.destroyed) return;
    this.advanceSelectionBoxFade();
    try {
      this.onBeforeRender.emit();
    } finally {
      if (!this.destroyed) this.app.renderer.render(this.app.stage);
    }
  }

  public requestRender(): void {
    if (this.destroyed || this.renderPending) return;

    this.renderPending = true;
    requestAnimationFrame(() => {
      this.renderPending = false;
      if (!this.destroyed) this.render();
    });
  }

  public captureCanvas(
    bounds: ViewportCaptureBounds,
    options: ViewportCaptureOptions = {}
  ): HTMLCanvasElement {
    const size = options.size ?? CAPTURE_SIZE;
    const top = options.insets?.top ?? 0;
    const right = options.insets?.right ?? 0;
    const bottom = options.insets?.bottom ?? 0;
    const left = options.insets?.left ?? 0;
    const contentWidth = Math.max(1, size - left - right);
    const contentHeight = Math.max(1, size - top - bottom);
    const width = Math.max(0, bounds.maxX - bounds.minX);
    const height = Math.max(0, bounds.maxY - bounds.minY);
    const span = Math.max(width, height, 1);
    const availableWidth = Math.max(
      1,
      contentWidth - CAPTURE_SAFETY_PADDING * 2
    );
    const availableHeight = Math.max(
      1,
      contentHeight - CAPTURE_SAFETY_PADDING * 2
    );
    const scale = Math.min(availableWidth, availableHeight) / span;
    const centerX = (bounds.minX + bounds.maxX) * 0.5;
    const centerY = (bounds.minY + bounds.maxY) * 0.5;
    const offsetX = left + contentWidth * 0.5 - centerX * scale;
    const offsetY = top + contentHeight * 0.5 - centerY * scale;

    const world = this.worldContainer;
    const uniforms = this.camera.cameraUniforms.uniforms;
    const viewportUniforms = this.viewportUniforms.uniforms;
    const prevScaleX = world.scale.x;
    const prevScaleY = world.scale.y;
    const prevX = world.position.x;
    const prevY = world.position.y;
    const prevCameraScale = uniforms.uCameraScale as number;
    const prevCameraPosition = [...(uniforms.uCameraPosition as number[])];
    const prevResolution = viewportUniforms.uRes as number;
    const prevGridVisible = this.grid.visible;
    const prevScreenVisible = this.screenContainer.visible;
    const hiddenObjects = options.hidden ?? [];
    const prevHiddenVisibility = hiddenObjects.map(
      (object) => [object, object.visible] as const
    );

    let source: HTMLCanvasElement;
    try {
      this.grid.visible = false;
      this.screenContainer.visible = false;
      for (const object of hiddenObjects) object.visible = false;
      world.scale.set(scale, scale);
      world.position.set(offsetX, offsetY);
      uniforms.uCameraScale = scale;
      uniforms.uCameraPosition = [offsetX, offsetY];
      viewportUniforms.uRes = 1;
      source = this.app.renderer.extract.canvas({
        target: this.app.stage,
        frame: new Rectangle(0, 0, size, size),
        resolution: 1,
      }) as HTMLCanvasElement;
    } finally {
      world.scale.set(prevScaleX, prevScaleY);
      world.position.set(prevX, prevY);
      uniforms.uCameraScale = prevCameraScale;
      uniforms.uCameraPosition = prevCameraPosition;
      viewportUniforms.uRes = prevResolution;
      this.grid.visible = prevGridVisible;
      this.screenContainer.visible = prevScreenVisible;
      for (const [object, visible] of prevHiddenVisibility) {
        object.visible = visible;
      }
    }

    const doc = this.container.ownerDocument;
    const canvas = doc.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create screenshot canvas');

    const view = doc.defaultView;
    const containerStyles = view?.getComputedStyle(this.container);
    let background =
      containerStyles?.getPropertyValue('--viewport-background').trim() ?? '';
    if (!background) {
      background = view?.getComputedStyle(doc.body).backgroundColor ?? '';
    }
    if (!background || background === 'rgba(0, 0, 0, 0)') {
      background = containerStyles?.getPropertyValue('--background').trim() ?? '';
    }
    if (background) {
      context.fillStyle = background;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  private pointerDownHandler = (e: PointerEvent) => {
    // Capture the pointer for primary-button gestures so a drag keeps reporting
    // to the canvas even when the cursor leaves it. This is what makes node
    // dragging reliable.
    if (e.button === 0) {
      const canvas = this.app.canvas as HTMLCanvasElement;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore (e.g. pointer already released)
      }
    }
    this.emitPointerEvent('pointerdown', e);
  };

  private pointerMoveHandler = (e: PointerEvent) => {
    this.emitPointerEvent('pointermove', e);
  };

  private pointerUpHandler = (e: PointerEvent) => {
    if (e.button === 0) {
      const canvas = this.app.canvas as HTMLCanvasElement;
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
    this.emitPointerEvent('pointerup', e);
  };

  private pointerCancelHandler = (e: PointerEvent) => {
    this.emitPointerEvent('pointercancel', e);
  };

  private pointerLeaveHandler = (e: PointerEvent) => {
    this.emitPointerEvent('pointerleave', e);
  };

  private auxClickHandler = (e: MouseEvent) => {
    if (e.button === 1) {
      this.emitPointerEvent('pointerdown', e);
    }
  };

  private emitPointerEvent(
    type: ViewportPointerEvent['type'],
    e: PointerEvent | MouseEvent
  ): void {
    const canvas = this.app.canvas as HTMLCanvasElement;
    const rect = canvas.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    const world = this.camera.screenToWorld(screenX, screenY);

    this.onPointerEvent.emit({
      type,
      button: e.button,
      screen: { x: screenX, y: screenY },
      world,
      ctrlKey: e.ctrlKey,
      shiftKey: e.shiftKey,
      altKey: e.altKey,
      metaKey: e.metaKey,
      originalEvent: e,
      doubleClick: e.detail === 2,
    });
  }

  /**
   * Initialize webgl context asynchronously as required by Pixi v8.
   */
  public static async create(
    container: HTMLDivElement,
    options: ViewportEngineOptions = {}
  ): Promise<ViewportEngine> {
    const app = new Application();

    await app.init({
      resizeTo: container,
      backgroundAlpha: 0,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
      autoStart: false, // do not run continuous game-like render loop, render manually reactively
      preference: 'webgl', // Force WebGL for GLSL shader support
    });

    Ticker.system.autoStart = false; //idk but otherwise it runs continuously
    Ticker.system.stop();

    container.appendChild(app.canvas);

    const engine = new ViewportEngine(app, container, options);
    // Initial render
    engine.render();
    return engine;
  }

  private handleResize(): void {
    const oldCenterWorld = this.camera.screenToWorld(
      this.prevWidth / 2,
      this.prevHeight / 2
    );

    const newWidth = this.container.clientWidth;
    const newHeight = this.container.clientHeight;

    // Ensure PIXI renderer / app.screen reflect the new size
    this.app.renderer.resize(newWidth, newHeight);

    const currentScreen = this.camera.worldToScreen(
      oldCenterWorld.x,
      oldCenterWorld.y
    );

    const desiredScreen = { x: newWidth / 2, y: newHeight / 2 };

    const dx = desiredScreen.x - currentScreen.x;
    const dy = desiredScreen.y - currentScreen.y;

    this.camera.panBy(dx, dy, true);

    this.prevWidth = newWidth;
    this.prevHeight = newHeight;

    this.viewportUniforms.uniforms.uStageSize = [
      this.app.screen.width,
      this.app.screen.height,
    ];
    this.viewportUniforms.uniforms.uRes = this.app.renderer.resolution;

    this.render();
  }

  /**
   * Get current boundaries of the visible screen mapped to world coordinates.
   */
  public getViewportRect() {
    // top-left of the screen in world coordinates
    const topLeft = this.camera.screenToWorld(0, 0);
    // bottom-right of the screen
    const bottomRight = this.camera.screenToWorld(
      this.app.screen.width,
      this.app.screen.height
    );
    return {
      x: topLeft.x,
      y: topLeft.y,
      width: bottomRight.x - topLeft.x,
      height: bottomRight.y - topLeft.y,
    };
  }

  public setSpacePan(active: boolean): void {
    this.camera.setSpacePan(active);
  }

  public setCursor(style: string | null): void {
    this.camera.setBaseCursor(style ?? '');
  }

  public setSelectionBox(
    rect: { x: number; y: number; width: number; height: number } | null,
    mode: BoxSelectionMode = 'touch'
  ): void {
    const g = this.selectionBoxGraphic;
    if (!rect) {
      this.fadeSelectionBox();
      return;
    }

    this.selectionBoxFadeStart = null;
    g.clear();
    g.alpha = 1;
    if (this.screenContainer.children.at(-1) !== g) {
      this.screenContainer.addChild(g);
    }
    g.visible = true;
    const { x, y, width, height } = rect;
    const color = 0xffcc00;
    const radius = Math.min(6, width / 2, height / 2);

    g.roundRect(x, y, width, height, radius);
    g.fill({ color, alpha: 0.12 });

    if (mode === 'touch') {
      g.roundRect(x, y, width, height, radius);
    } else {
      drawDashedRoundedRect(g, x, y, width, height, radius);
    }
    g.stroke({ width: 1, color, alpha: 1 });
    this.requestRender();
  }

  private fadeSelectionBox(): void {
    const g = this.selectionBoxGraphic;
    if (!g.visible || this.selectionBoxFadeStart !== null) return;
    this.selectionBoxFadeStart = performance.now();
    this.requestRender();
  }

  private advanceSelectionBoxFade(): void {
    if (this.selectionBoxFadeStart === null) return;
    const t = Math.min(
      1,
      (performance.now() - this.selectionBoxFadeStart) / SELECTION_BOX_FADE_MS
    );
    const g = this.selectionBoxGraphic;
    g.alpha = (1 - t) * (1 - t);
    if (t < 1) {
      this.requestRender();
    } else {
      this.selectionBoxFadeStart = null;
      g.visible = false;
      g.alpha = 1;
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.selectionBoxFadeStart = null;

    const canvas = this.app.canvas as HTMLCanvasElement;
    canvas.removeEventListener('pointerdown', this.pointerDownHandler);
    canvas.removeEventListener('pointermove', this.pointerMoveHandler);
    canvas.removeEventListener('pointerup', this.pointerUpHandler);
    canvas.removeEventListener('pointercancel', this.pointerCancelHandler);
    canvas.removeEventListener('pointerleave', this.pointerLeaveHandler);
    canvas.removeEventListener('auxclick', this.auxClickHandler);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    if (this.cameraUnsubscriber) {
      this.cameraUnsubscriber();
    }
    this.camera.destroy();

    // destroy the app, children, and WebGL context
    this.app.destroy(true, { children: true });
  }
}

type Point = { x: number; y: number };

function drawDashedRoundedRect(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const points: Point[] = [];
  const arc = (cx: number, cy: number, start: number, end: number) => {
    const steps = Math.max(2, Math.ceil((Math.abs(end - start) * radius) / 2));
    for (let i = 0; i <= steps; i++) {
      const angle = start + ((end - start) * i) / steps;
      points.push({
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      });
    }
  };

  points.push({ x: x + radius, y });
  points.push({ x: x + width - radius, y });
  arc(x + width - radius, y + radius, -Math.PI / 2, 0);
  points.push({ x: x + width, y: y + height - radius });
  arc(x + width - radius, y + height - radius, 0, Math.PI / 2);
  points.push({ x: x + radius, y: y + height });
  arc(x + radius, y + height - radius, Math.PI / 2, Math.PI);
  points.push({ x, y: y + radius });
  arc(x + radius, y + radius, Math.PI, Math.PI * 1.5);

  const dash = 6;
  const period = dash + 4;
  let distance = 0;
  let drawing = false;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    let pos = 0;

    while (pos < length) {
      const phase = distance % period;
      const on = phase < dash;
      const step = Math.min(on ? dash - phase : period - phase, length - pos);
      const end = pos + step;
      if (on) {
        if (!drawing) {
          g.moveTo(a.x + (dx * pos) / length, a.y + (dy * pos) / length);
        }
        g.lineTo(a.x + (dx * end) / length, a.y + (dy * end) / length);
      }
      drawing = on;
      pos = end;
      distance += step;
    }
  }
}

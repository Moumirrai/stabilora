import { Container } from 'pixi.js';
import { CameraUniforms } from './rendering/primitives/CameraUniforms';
import { EventEmitter } from '../utils/EventEmitter';

export interface CameraConfig {
  minZoom?: number;
  maxZoom?: number;
  zoomSpeed?: number;
  panEnabled?: boolean;
  zoomEnabled?: boolean;
}

type BBox = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

type ZoomOpts = {
  instant?: boolean;
  marginPercent?: number;
};

export type CameraState = {
  scale: number;
  position: { x: number; y: number };
};

export class CameraController {
  private worldContainer: Container;
  private canvas: HTMLCanvasElement;

  public targetScale: number = 1;
  public targetPosition = { x: 0, y: 0 };

  public config: Required<CameraConfig>;

  private panSource: 'middle' | 'space' | null = null;
  private spacePanActive = false;
  private lastPointerPosition = { x: 0, y: 0 };
  private prevCursor: string | null = null;
  private cursorCaptured = false;
  private lerpFactor = 0.4; // smoothing factor for zoom

  private animationFrameId: number | null = null;

  public onUpdate = new EventEmitter<CameraState>();
  public cameraUniforms = new CameraUniforms();

  constructor(
    worldContainer: Container,
    canvas: HTMLCanvasElement,
    config: CameraConfig = {}
  ) {
    this.worldContainer = worldContainer;
    this.canvas = canvas;

    this.config = {
      minZoom: config.minZoom ?? 0.001,
      maxZoom: config.maxZoom ?? 100_000,
      zoomSpeed: config.zoomSpeed ?? 1,
      panEnabled: config.panEnabled ?? true,
      zoomEnabled: config.zoomEnabled ?? true,
    };

    const scale = this.worldContainer.scale.x;
    const position = this.worldContainer.position;

    this.cameraUniforms.uniforms.uCameraScale = scale;
    this.cameraUniforms.uniforms.uCameraPosition = [position.x, position.y];
    this.targetScale = scale;
    this.targetPosition = {
      x: position.x,
      y: position.y,
    };

    this.setupEvents();
  }

  private startAnimationLoop(): void {
    if (this.animationFrameId === null) {
      this.animationFrameId = requestAnimationFrame(this.update);
    }
  }

  public getState(): CameraState {
    const pos = this.worldContainer.position;
    return {
      scale: this.worldContainer.scale.x,
      position: { x: pos.x, y: pos.y },
    };
  }

  /** True while middle-mouse or Space panning owns pointer input. */
  public get blocksToolInput(): boolean {
    return this.spacePanActive || this.panSource !== null;
  }

  public setSpacePan(active: boolean): void {
    if (!this.config.panEnabled || this.spacePanActive === active) return;
    this.spacePanActive = active;
    if (active) {
      this.captureCursor();
    } else if (this.panSource === 'space') {
      this.panSource = null;
    }
    this.updateCursor();
  }

  private setupEvents(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    // Capture move so pan state is updated before canvas handlers see the event.
    window.addEventListener('pointermove', this.handlePointerMove, true);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerCancel);
  }

  public destroy(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('pointermove', this.handlePointerMove, true);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);
    this.spacePanActive = false;
    this.panSource = null;
    this.updateCursor();
  }

  public setBaseCursor(cursor: string): void {
    if (this.cursorCaptured) {
      this.prevCursor = cursor;
      return;
    }
    if (this.canvas.style.cursor !== cursor) this.canvas.style.cursor = cursor;
  }

  private captureCursor(): void {
    if (this.cursorCaptured) return;
    this.prevCursor = this.canvas.style.cursor || null;
    this.cursorCaptured = true;
  }

  private updateCursor(): void {
    if (this.panSource !== null) {
      this.canvas.style.cursor = 'grabbing';
    } else if (this.spacePanActive) {
      this.canvas.style.cursor = 'grab';
    } else if (this.cursorCaptured) {
      this.canvas.style.cursor = this.prevCursor ?? '';
      this.prevCursor = null;
      this.cursorCaptured = false;
    }
  }

  private beginPan(source: 'middle' | 'space'): void {
    if (this.panSource !== null) return;
    this.captureCursor();
    this.panSource = source;
    this.updateCursor();
  }

  private endPan(): void {
    if (this.panSource === null) return;
    this.panSource = null;
    this.updateCursor();
  }

  private update = (): void => {
    // clear the ID so we can request a new frame if needed
    this.animationFrameId = null;

    const currentScale = this.worldContainer.scale.x;
    const currentPos = this.worldContainer.position;

    // fast escape if we are already at the target
    const diffScale = Math.abs(this.targetScale - currentScale);
    const diffX = Math.abs(this.targetPosition.x - currentPos.x);
    const diffY = Math.abs(this.targetPosition.y - currentPos.y);

    if (diffScale < 0.0001 && diffX < 0.1 && diffY < 0.1) {
      // snap to exact position
      if (diffScale > 0 || diffX > 0 || diffY > 0) {
        this.worldContainer.scale.set(this.targetScale);
        this.worldContainer.position.set(
          this.targetPosition.x,
          this.targetPosition.y
        );
        this.cameraUniforms.uniforms.uCameraScale = this.targetScale;
        this.cameraUniforms.uniforms.uCameraPosition = [
          this.targetPosition.x,
          this.targetPosition.y,
        ];
        this.onUpdate.emit(this.getState());
      }
      return; // stop requesting frames
    }

    // lerp towards target position
    const nextScale =
      currentScale + (this.targetScale - currentScale) * this.lerpFactor;
    const nextX =
      currentPos.x + (this.targetPosition.x - currentPos.x) * this.lerpFactor;
    const nextY =
      currentPos.y + (this.targetPosition.y - currentPos.y) * this.lerpFactor;

    this.worldContainer.scale.set(nextScale);
    this.worldContainer.position.set(nextX, nextY);
    this.cameraUniforms.uniforms.uCameraScale = nextScale;
    this.cameraUniforms.uniforms.uCameraPosition = [nextX, nextY];

    this.onUpdate.emit(this.getState());

    // request next frame to continue animation
    this.animationFrameId = requestAnimationFrame(this.update);
  };

  public handlePointerDown = (e: PointerEvent): void => {
    this.lastPointerPosition = { x: e.clientX, y: e.clientY };
    if (!this.config.panEnabled) return;

    if (e.button === 1) {
      e.preventDefault();
      this.beginPan('middle');
    } else if (e.button === 0 && this.spacePanActive) {
      e.preventDefault();
      this.beginPan('space');
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const dx = e.clientX - this.lastPointerPosition.x;
    const dy = e.clientY - this.lastPointerPosition.y;
    this.lastPointerPosition = { x: e.clientX, y: e.clientY };

    if (this.panSource === null) {
      if (!this.spacePanActive || (e.buttons & 1) === 0) return;
      this.beginPan('space');
    }
    if (this.panSource === 'space' && (e.buttons & 1) === 0) {
      this.endPan();
      return;
    }
    if (dx !== 0 || dy !== 0) this.panBy(dx, dy, true);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (
      (this.panSource === 'middle' && e.button === 1) ||
      (this.panSource === 'space' && e.button === 0)
    ) {
      this.endPan();
    }
  };

  private handlePointerCancel = (): void => {
    this.endPan();
  };

  public handleWheel = (e: WheelEvent): void => {
    if (!this.config.zoomEnabled) return;
    e.preventDefault();

    const oldScale = this.targetScale;

    // get pointer position relative to canvas
    const rect = this.canvas.getBoundingClientRect();
    const pointerX = e.clientX - rect.left;
    const pointerY = e.clientY - rect.top;

    // convert to world coordinates
    const mousePointTo = {
      x: (pointerX - this.targetPosition.x) / oldScale,
      y: (pointerY - this.targetPosition.y) / oldScale,
    };

    // calculate new scale
    const direction = e.deltaY > 0 ? -1 : 1;
    let scaleDelta = Math.abs(e.deltaY) * this.config.zoomSpeed * 0.002;

    if (e.ctrlKey) scaleDelta *= 0.3; // finer zoom with ctrl

    const scaleBy = 1 + scaleDelta;
    const newScale = direction > 0 ? oldScale * scaleBy : oldScale / scaleBy;

    // clamp zoom
    if (newScale < this.config.minZoom || newScale > this.config.maxZoom) {
      return;
    }

    // adjust target position so the cursor remains over the same world point
    this.targetScale = newScale;
    this.targetPosition = {
      x: pointerX - mousePointTo.x * newScale,
      y: pointerY - mousePointTo.y * newScale,
    };

    this.startAnimationLoop();
  };

  /**
   * zooms to a specific rectangular area in world coordinates
   */

  public zoomToRect(bbox: BBox, opts?: ZoomOpts): void {
    const canvasWidth = this.canvas.clientWidth;
    const canvasHeight = this.canvas.clientHeight;

    const margin = opts?.marginPercent ?? 0;

    if (margin !== 0) {
      const width = bbox.maxX - bbox.minX;
      const height = bbox.maxY - bbox.minY;
      const b = structuredClone(bbox);
      bbox.minX = b.minX - width * margin;
      bbox.minY = b.minY - height * margin;
      bbox.maxX = b.maxX + width * margin;
      bbox.maxY = b.maxY + height * margin;
    }

    const width = Math.max(bbox.maxX - bbox.minX, 1);
    const height = Math.max(bbox.maxY - bbox.minY, 1);

    const scaleX = canvasWidth / width;
    const scaleY = canvasHeight / height;
    let newScale = Math.min(scaleX, scaleY);

    newScale = Math.max(
      this.config.minZoom,
      Math.min(newScale, this.config.maxZoom)
    );

    const boxCenterX = (bbox.minX + bbox.maxX) * 0.5;
    const boxCenterY = (bbox.minY + bbox.maxY) * 0.5;

    const canvasCenterX = canvasWidth * 0.5;
    const canvasCenterY = canvasHeight * 0.5;

    this.targetScale = newScale;
    this.targetPosition = {
      x: canvasCenterX - boxCenterX * newScale,
      y: canvasCenterY - boxCenterY * newScale,
    };

    if (opts?.instant) {
      this.worldContainer.scale.set(this.targetScale, this.targetScale);
      this.worldContainer.position.set(
        this.targetPosition.x,
        this.targetPosition.y
      );
      this.cameraUniforms.uniforms.uCameraPosition = [
        this.targetPosition.x,
        this.targetPosition.y,
      ];
      this.cameraUniforms.uniforms.uCameraScale = this.targetScale;
      this.onUpdate.emit(this.getState());
    } else {
      this.startAnimationLoop();
    }
  }

  /**
   * converts screen (canvas) coordinates to world coordinates
   */
  public screenToWorld(
    screenX: number,
    screenY: number
  ): { x: number; y: number } {
    const scale = this.worldContainer.scale.x;
    const pos = this.worldContainer.position;
    return {
      x: (screenX - pos.x) / scale,
      y: (screenY - pos.y) / scale,
    };
  }
  /**
   * converts world coordinates to screen (canvas) coordinates
   */
  public worldToScreen(
    worldX: number,
    worldY: number
  ): { x: number; y: number } {
    const scale = this.worldContainer.scale.x;
    const pos = this.worldContainer.position;
    return {
      x: worldX * scale + pos.x,
      y: worldY * scale + pos.y,
    };
  }

  public panBy(dx: number, dy: number, instant: boolean = false): void {
    this.panTo(this.targetPosition.x + dx, this.targetPosition.y + dy, instant);
  }

  public panTo(x: number, y: number, instant: boolean = false): void {
    if (instant) {
      this.targetPosition.x = x;
      this.targetPosition.y = y;
      this.worldContainer.position.set(x, y);
      this.cameraUniforms.uniforms.uCameraPosition = [x, y];
      this.onUpdate.emit(this.getState());
    } else {
      this.targetPosition.x = x;
      this.targetPosition.y = y;
      this.startAnimationLoop();
    }
  }
}

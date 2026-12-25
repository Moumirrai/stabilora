import { describe, expect, it } from 'vitest';
import { EventEmitter } from '../utils/EventEmitter';
import type {
  ViewportEngine,
  ViewportPointerEvent,
} from '../viewport/ViewportEngine';
import type { Scene } from './Scene';
import { InteractionController } from './InteractionController';

function pointerEvent(
  type: ViewportPointerEvent['type'],
  screen: { x: number; y: number },
  button = 0
): ViewportPointerEvent {
  return {
    type,
    button,
    screen,
    world: screen,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    metaKey: false,
    originalEvent: {} as PointerEvent,
    doubleClick: false,
  };
}

function createController() {
  const pointerEvents = new EventEmitter<ViewportPointerEvent>();
  let blocked = false;

  const viewport = {
    onPointerEvent: pointerEvents,
    camera: {
      get blocksToolInput() {
        return blocked;
      },
      getState: () => ({ scale: 1, position: { x: 0, y: 0 } }),
    },
  } as unknown as ViewportEngine;

  const scene = {
    hitTest: () => undefined,
  } as unknown as Scene;

  const controller = new InteractionController(scene, viewport);
  return {
    controller,
    pointerEvents,
    setBlocked: (value: boolean) => {
      blocked = value;
    },
  };
}

describe('InteractionController', () => {
  it('suppresses tool input while panning but finalizes an active drag', () => {
    const { controller, pointerEvents, setBlocked } = createController();
    let moves = 0;
    let dragEnds = 0;
    controller.onPointerMove.subscribe(() => moves++);
    controller.onDragEnd.subscribe(() => dragEnds++);

    pointerEvents.emit(pointerEvent('pointerdown', { x: 0, y: 0 }));
    pointerEvents.emit(pointerEvent('pointermove', { x: 10, y: 0 }));
    expect(moves).toBe(1);

    setBlocked(true);
    pointerEvents.emit(pointerEvent('pointermove', { x: 20, y: 0 }));
    expect(moves).toBe(1);

    pointerEvents.emit(pointerEvent('pointerup', { x: 20, y: 0 }));
    expect(dragEnds).toBe(1);

    setBlocked(false);
    pointerEvents.emit(pointerEvent('pointermove', { x: 30, y: 0 }));
    expect(moves).toBe(2);
  });

  it('ignores new left gestures started during a pan', () => {
    const { controller, pointerEvents, setBlocked } = createController();
    let downs = 0;
    let moves = 0;
    controller.onLeftDown.subscribe(() => downs++);
    controller.onPointerMove.subscribe(() => moves++);

    setBlocked(true);
    pointerEvents.emit(pointerEvent('pointerdown', { x: 0, y: 0 }));
    pointerEvents.emit(pointerEvent('pointermove', { x: 10, y: 0 }));
    pointerEvents.emit(pointerEvent('pointerup', { x: 10, y: 0 }));

    expect(downs).toBe(0);
    expect(moves).toBe(0);
  });
});

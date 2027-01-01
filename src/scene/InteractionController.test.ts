import type { Node } from '@stabilora/arcora';
import { describe, expect, it } from 'vitest';
import type { HitResult } from '../spatial/HitIndex';
import { EventEmitter } from '../utils/EventEmitter';
import type {
  ViewportEngine,
  ViewportPointerEvent,
} from '../viewport/ViewportEngine';
import type { Scene } from './Scene';
import { SelectionController } from './SelectionController';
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

function createController(options: { hit?: HitResult } = {}) {
  const pointerEvents = new EventEmitter<ViewportPointerEvent>();
  const selection = new SelectionController();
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
    activePick: null,
    hitTest: () => options.hit,
    selection,
  } as unknown as Scene;

  const controller = new InteractionController(scene, viewport);
  return {
    controller,
    pointerEvents,
    selection,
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

  it('selects a hit entity on right-click when nothing is selected', () => {
    const node = { id: 'node' } as unknown as Node;
    const { pointerEvents, selection } = createController({
      hit: { entity: node },
    });

    pointerEvents.emit(pointerEvent('pointerdown', { x: 0, y: 0 }, 2));

    expect(selection.selected.get(node.id)).toBe(node);
  });

  it('preserves the selection when right-clicking a selectable entity', () => {
    const node = { id: 'node' } as unknown as Node;
    const other = { id: 'other' } as unknown as Node;
    const { pointerEvents, selection } = createController({
      hit: { entity: node },
    });
    selection.selectOnly(other);

    pointerEvents.emit(pointerEvent('pointerdown', { x: 0, y: 0 }, 2));

    expect([...selection.selected.values()]).toEqual([other]);
  });

  it('does not clear the selection when right-clicking empty space', () => {
    const other = { id: 'other' } as unknown as Node;
    const { pointerEvents, selection } = createController();
    selection.selectOnly(other);

    pointerEvents.emit(pointerEvent('pointerdown', { x: 0, y: 0 }, 2));

    expect([...selection.selected.values()]).toEqual([other]);
  });
});

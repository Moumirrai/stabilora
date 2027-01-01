import { describe, expect, it } from 'vitest';
import { SelState } from '../viewport/rendering/selection/SelState';
import { SelectionController, type Selectable } from './SelectionController';

const a: Selectable = { id: 'a' };
const b: Selectable = { id: 'b' };
const c: Selectable = { id: 'c' };

describe('SelectionController.prune', () => {
  it('removes missing selected and hovered entities with one notification', () => {
    const selection = new SelectionController();
    selection.replaceSelection([a, b]);
    selection.setHovered(c);

    let notifications = 0;
    selection.onChange(() => notifications++);
    selection.prune((entity) => entity.id === 'a');

    expect([...selection.selected.values()]).toEqual([a]);
    expect(selection.hovered).toBeNull();
    expect(notifications).toBe(1);
  });

  it('does nothing when every entity still exists', () => {
    const selection = new SelectionController();
    selection.replaceSelection([a]);
    selection.setHovered(b);

    let notifications = 0;
    selection.onChange(() => notifications++);
    selection.prune(() => true);

    expect([...selection.selected.values()]).toEqual([a]);
    expect(selection.hovered).toBe(b);
    expect(notifications).toBe(0);
  });
});

describe('SelectionController.applySelection', () => {
  it('replaces, adds, and removes entities based on modifiers', () => {
    const selection = new SelectionController();

    selection.applySelection([a], {});
    expect([...selection.selected.values()]).toEqual([a]);

    selection.applySelection([b], { metaKey: true });
    expect([...selection.selected.values()]).toEqual([a, b]);

    selection.applySelection([a], { shiftKey: true });
    expect([...selection.selected.values()]).toEqual([b]);

    selection.applySelection([], {});
    expect(selection.selected.size).toBe(0);
  });
});

describe('SelectionController preview', () => {
  it('previews selections with hover and removals with ghost state', () => {
    const selection = new SelectionController();
    selection.replaceSelection([a]);
    let notifications = 0;
    selection.onChange(() => notifications++);

    selection.setPreview([b], [a]);
    expect(selection.getState('a')).toBe(SelState.Selected | SelState.Ghost);
    expect(selection.getState('b')).toBe(SelState.Highlighted);
    selection.setPreview([b], [a]);
    expect(notifications).toBe(1);

    selection.clearPreview();
    expect(selection.getState('a')).toBe(SelState.Selected);
    expect(selection.getState('b')).toBe(SelState.None);
    expect(notifications).toBe(2);
  });
});

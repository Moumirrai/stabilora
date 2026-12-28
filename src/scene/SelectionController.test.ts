import { describe, expect, it } from 'vitest';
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

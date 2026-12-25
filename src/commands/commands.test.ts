import { describe, expect, it } from 'vitest';
import { CommandRegistry } from './CommandRegistry';
import { CommandId } from './commandIds';
import { formatShortcut, matchesShortcut } from './shortcuts';

function keyEvent(init: Partial<KeyboardEvent>): KeyboardEvent {
  return {
    key: '',
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...init,
  } as KeyboardEvent;
}

describe('shortcuts', () => {
  it('matches Ctrl', () => {
    expect(
      matchesShortcut(keyEvent({ key: 's', ctrlKey: true }), 'Ctrl+S')
    ).toBe(true);
    expect(
      matchesShortcut(keyEvent({ key: 's', metaKey: true }), 'Ctrl+S')
    ).toBe(false);
  });

  it('requires modifiers to match exactly', () => {
    expect(matchesShortcut(keyEvent({ key: 's' }), 'Ctrl+S')).toBe(false);
    expect(
      matchesShortcut(
        keyEvent({ key: 'S', ctrlKey: true, shiftKey: true }),
        'Ctrl+S'
      )
    ).toBe(false);
    expect(
      matchesShortcut(
        keyEvent({ key: 's', ctrlKey: true, shiftKey: true }),
        'Ctrl+Shift+S'
      )
    ).toBe(true);
  });

  it('matches letters by physical key when AltGr changes the character', () => {
    expect(
      matchesShortcut(
        keyEvent({ key: 'ń', code: 'KeyN', ctrlKey: true, altKey: true }),
        'Ctrl+Alt+N'
      )
    ).toBe(true);
  });

  it('matches Escape without modifiers', () => {
    expect(matchesShortcut(keyEvent({ key: 'Escape' }), 'Escape')).toBe(true);
    expect(
      matchesShortcut(keyEvent({ key: 'Escape', ctrlKey: true }), 'Escape')
    ).toBe(false);
  });

  it('formats shortcuts for display', () => {
    expect(formatShortcut('Ctrl+Shift+S')).toBe('Ctrl + Shift + S');
    expect(formatShortcut('Escape')).toBe('Esc');
  });
});

describe('CommandRegistry', () => {
  it('runs only enabled commands and reports disabled reasons', () => {
    const registry = new CommandRegistry();
    let enabled = false;
    let runs = 0;

    const unregister = registry.register({
      id: CommandId.ProjectSave,
      title: 'Save',
      shortcut: 'Ctrl+S',
      isEnabled: () => enabled,
      disabledReason: () => (enabled ? null : 'Finish the current action'),
      run: () => {
        runs++;
      },
    });

    expect(registry.isEnabled(CommandId.ProjectSave)).toBe(false);
    expect(registry.disabledReason(CommandId.ProjectSave)).toBe(
      'Finish the current action'
    );
    expect(registry.run(CommandId.ProjectSave)).toBe(false);
    expect(runs).toBe(0);

    enabled = true;
    expect(registry.isEnabled(CommandId.ProjectSave)).toBe(true);
    expect(registry.disabledReason(CommandId.ProjectSave)).toBeNull();
    expect(registry.run(CommandId.ProjectSave)).toBe(true);
    expect(runs).toBe(1);

    expect(
      registry.findByShortcut(keyEvent({ key: 's', ctrlKey: true }))?.id
    ).toBe(CommandId.ProjectSave);

    unregister();
    expect(registry.get(CommandId.ProjectSave)).toBeUndefined();
    expect(registry.isEnabled(CommandId.ProjectSave)).toBe(false);
  });

  it('ignores duplicate unregister calls from replaced commands', () => {
    const registry = new CommandRegistry();
    const first = registry.register({
      id: CommandId.ToolSelectMove,
      title: 'Select',
      run: () => {},
    });
    registry.register({
      id: CommandId.ToolSelectMove,
      title: 'Select v2',
      run: () => {},
    });

    first();
    expect(registry.get(CommandId.ToolSelectMove)?.title).toBe('Select v2');
  });
});

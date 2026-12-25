export type CommandShortcut = string | readonly string[];

interface ParsedShortcut {
  key: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
}

function normalizeKey(key: string): string {
  switch (key.toLowerCase()) {
    case 'esc':
      return 'escape';
    case 'space':
      return ' ';
    default:
      return key.toLowerCase();
  }
}

export function shortcutList(
  shortcut: CommandShortcut | undefined
): readonly string[] {
  if (!shortcut) return [];
  return typeof shortcut === 'string' ? [shortcut] : shortcut;
}

function parseShortcut(shortcut: string): ParsedShortcut {
  const parts = shortcut
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
  const key = normalizeKey(parts.pop() ?? '');
  const modifiers = new Set(parts.map((part) => part.toLowerCase()));
  return {
    key,
    ctrl: modifiers.has('ctrl'),
    alt: modifiers.has('alt') || modifiers.has('option'),
    shift: modifiers.has('shift'),
  };
}

export function shortcutKey(shortcut: string): string {
  return parseShortcut(shortcut).key;
}

export function eventKey(event: KeyboardEvent): string {
  return normalizeKey(event.key);
}

function matchesKey(event: KeyboardEvent, key: string): boolean {
  if (normalizeKey(event.key) === key) return true;
  if (key.length !== 1) return false;
  if (key >= 'a' && key <= 'z') {
    return event.code === `Key${key.toUpperCase()}`;
  }
  return event.code === `Digit${key}`;
}

export function matchesShortcut(
  event: KeyboardEvent,
  shortcut: string
): boolean {
  const parsed = parseShortcut(shortcut);
  if (!matchesKey(event, parsed.key)) return false;

  if (event.metaKey || event.ctrlKey !== parsed.ctrl) return false;

  return event.altKey === parsed.alt && event.shiftKey === parsed.shift;
}

export function formatShortcut(shortcut: string): string {
  return shortcut
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      switch (part.toLowerCase()) {
        case 'ctrl':
          return 'Ctrl';
        case 'shift':
          return 'Shift';
        case 'alt':
        case 'option':
          return 'Alt';
        case 'escape':
        case 'esc':
          return 'Esc';
        case 'space':
          return 'Space';
        default:
          return part.length === 1 ? part.toUpperCase() : part;
      }
    })
    .join(' + ');
}

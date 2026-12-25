import { toast } from 'svelte-sonner';
import type { CommandRegistry } from './CommandRegistry';
import { eventKey, matchesShortcut, shortcutKey } from './shortcuts';

export interface HoldBinding {
  shortcut: string;
  onPress: () => void;
  onRelease: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
}

function isOverlayTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }
  return Boolean(
    target.closest(
      '[role="menu"], [role="menuitem"], [role="dialog"], [role="listbox"], [role="option"]'
    )
  );
}

export class HotkeyManager {
  private detach: (() => void) | null = null;
  private holds = new Map<string, HoldBinding>();
  private activeHolds = new Map<string, HoldBinding>();

  constructor(private readonly registry: CommandRegistry) {}

  registerHold(binding: HoldBinding): () => void {
    this.holds.set(binding.shortcut, binding);
    return () => {
      if (this.holds.get(binding.shortcut) !== binding) return;
      this.holds.delete(binding.shortcut);
      if (this.activeHolds.get(binding.shortcut) === binding) {
        this.activeHolds.delete(binding.shortcut);
        binding.onRelease();
      }
    };
  }

  attach(): () => void {
    if (this.detach) return this.detach;

    const keydown = (event: KeyboardEvent) => this.handleKeyDown(event);
    const keyup = (event: KeyboardEvent) => this.handleKeyUp(event);
    const blur = () => this.releaseHolds();

    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);

    this.detach = () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      this.releaseHolds();
      this.detach = null;
    };
    return this.detach;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    if (isEditableTarget(event.target) || isOverlayTarget(event.target)) return;

    const hold = this.findHold(event);
    if (hold) {
      if (this.activeHolds.get(hold.shortcut) === hold) {
        event.preventDefault();
        return;
      }
      if (event.repeat) return;
      event.preventDefault();
      this.activeHolds.set(hold.shortcut, hold);
      hold.onPress();
      return;
    }

    if (event.repeat) return;
    const command = this.registry.findByShortcut(event);
    if (!command) return;

    event.preventDefault();
    if (!this.registry.run(command.id)) {
      const reason = this.registry.disabledReason(command.id);
      if (reason) toast.warning(reason);
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    const key = eventKey(event);
    for (const [shortcut, hold] of this.activeHolds) {
      if (shortcutKey(shortcut) !== key) continue;
      event.preventDefault();
      this.activeHolds.delete(shortcut);
      hold.onRelease();
      return;
    }
  }

  private findHold(event: KeyboardEvent): HoldBinding | undefined {
    for (const hold of this.holds.values()) {
      if (matchesShortcut(event, hold.shortcut)) return hold;
    }
    return undefined;
  }

  private releaseHolds(): void {
    if (this.activeHolds.size === 0) return;
    const holds = [...this.activeHolds.values()];
    this.activeHolds.clear();
    for (const hold of holds) hold.onRelease();
  }
}

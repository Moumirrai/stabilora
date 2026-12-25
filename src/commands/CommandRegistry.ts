import type { CommandId } from './commandIds';
import {
  matchesShortcut,
  shortcutList,
  type CommandShortcut,
} from './shortcuts';

export interface Command {
  id: CommandId;
  title: string;
  shortcut?: CommandShortcut;
  run: () => void | Promise<void>;
  isEnabled?: () => boolean;
  disabledReason?: () => string | null;
}

export class CommandRegistry {
  private commands = new Map<CommandId, Command>();

  register(command: Command): () => void {
    this.commands.set(command.id, command);
    return () => {
      if (this.commands.get(command.id) === command) {
        this.commands.delete(command.id);
      }
    };
  }

  get(id: CommandId): Command | undefined {
    return this.commands.get(id);
  }

  isEnabled(id: CommandId): boolean {
    const command = this.commands.get(id);
    if (!command) return false;
    return command.isEnabled?.() ?? true;
  }

  disabledReason(id: CommandId): string | null {
    const command = this.commands.get(id);
    if (!command || this.isEnabled(id)) return null;
    return command.disabledReason?.() ?? null;
  }

  run(id: CommandId): boolean {
    const command = this.commands.get(id);
    if (!command || !this.isEnabled(id)) return false;
    void command.run();
    return true;
  }

  shortcuts(id: CommandId): readonly string[] {
    const command = this.commands.get(id);
    if (!command) return [];
    return shortcutList(command.shortcut);
  }

  findByShortcut(event: KeyboardEvent): Command | undefined {
    for (const command of this.commands.values()) {
      if (
        this.shortcuts(command.id).some((shortcut) =>
          matchesShortcut(event, shortcut)
        )
      ) {
        return command;
      }
    }
    return undefined;
  }
}

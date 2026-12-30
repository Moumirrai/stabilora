import type { Transaction } from '@stabilora/arcora';
import { toast } from 'svelte-sonner';
import type { Scene } from '../scene/Scene';
import type { Project } from './project';
import {
  indexedDBAutosaveStorage,
  type AutosaveStorage,
} from './autosaveStorage';

const AUTOSAVE_DELAY = 750;

type HistoryState = {
  undo: readonly Transaction[];
  redo: readonly Transaction[];
};

function historyState(scene: Scene): HistoryState {
  return {
    undo: scene.repository.undoStack,
    redo: scene.repository.redoStack,
  };
}

function sameHistory(a: HistoryState, b: HistoryState): boolean {
  return (
    a.undo.length === b.undo.length &&
    a.redo.length === b.redo.length &&
    a.undo.every((transaction, index) => transaction === b.undo[index]) &&
    a.redo.every((transaction, index) => transaction === b.redo[index])
  );
}

export class Autosave {
  #timer: ReturnType<typeof setTimeout> | undefined;
  #unsubscribe: (() => void) | undefined;
  #unsubscribeActiveLoadCase: (() => void) | undefined;
  #writes: Promise<void> = Promise.resolve();
  #started = false;

  constructor(
    private readonly scene: Scene,
    private readonly snapshot: () => Project,
    private readonly storage: AutosaveStorage = indexedDBAutosaveStorage
  ) {}

  start(): void {
    if (this.#started) return;
    this.#started = true;

    let history = historyState(this.scene);
    this.#unsubscribe = this.scene.repository.onChange(() => {
      const next = historyState(this.scene);
      if (!sameHistory(history, next)) this.schedule();
      history = next;
    });
    this.#unsubscribeActiveLoadCase = this.scene.onActiveLoadCaseChange(() =>
      this.schedule()
    );
    window.addEventListener('pagehide', this.flush);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  schedule(): void {
    if (!this.#started) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.saveNow(), AUTOSAVE_DELAY);
  }

  saveNow(): Promise<void> {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    return this.#write(this.snapshot());
  }

  dispose(): void {
    if (!this.#started) return;
    this.#started = false;

    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    this.#unsubscribeActiveLoadCase?.();
    this.#unsubscribeActiveLoadCase = undefined;
    window.removeEventListener('pagehide', this.flush);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    void this.#write(this.snapshot());
  }

  private readonly flush = (): void => {
    if (this.#started) void this.saveNow();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') this.flush();
  };

  #write(project: Project): Promise<void> {
    this.#writes = this.#writes
      .then(() => this.storage.save(project))
      .catch((error) => {
        console.warn('Autosave failed', error);
        toast.warning('Autosave failed', {
          id: 'autosave-failed',
          description: 'Your latest changes may not be saved.',
        });
      });

    return this.#writes;
  }
}

import { describe, expect, it } from 'vitest';
import type {
  RepositoryChange,
  RepositoryChangeKind,
  RepositoryEvent,
  TransactionChanges,
} from '@stabilora/arcora';
import type { Scene } from '../scene/Scene';
import { ALL_REPOSITORY_KINDS, SceneStore } from './SceneStore.svelte';

type RepositoryListener = (event: RepositoryEvent) => void;

function fakeScene() {
  let repositoryListener: RepositoryListener | null = null;
  let solveListener: (() => void) | null = null;
  let selectionListener: (() => void) | null = null;

  const undoStack: unknown[] = [];
  const redoStack: unknown[] = [];

  const scene = {
    repository: {
      undoStack,
      redoStack,
      onChange(listener: RepositoryListener) {
        repositoryListener = listener;
        return () => {
          if (repositoryListener === listener) repositoryListener = null;
        };
      },
    },
    solver: {
      onSolve(listener: () => void) {
        solveListener = listener;
        return () => {
          if (solveListener === listener) solveListener = null;
        };
      },
    },
    selection: {
      onChange(listener: () => void) {
        selectionListener = listener;
        return () => {
          if (selectionListener === listener) selectionListener = null;
        };
      },
    },
  } as unknown as Scene;

  return {
    scene,
    undoStack,
    redoStack,
    emitRepository(changes: TransactionChanges) {
      repositoryListener?.({ type: 'change', changes });
    },
    emitReset() {
      repositoryListener?.({ type: 'reset' });
    },
    emitSolve() {
      solveListener?.();
    },
    emitSelection() {
      selectionListener?.();
    },
  };
}

function repositoryChange(
  kind: RepositoryChangeKind,
  id = 'id'
): RepositoryChange {
  return { kind, id };
}

function transaction(
  kind: RepositoryChangeKind,
  sections: keyof TransactionChanges | (keyof TransactionChanges)[] = 'added'
): TransactionChanges {
  const changes = {
    added: new Map<string, RepositoryChange>(),
    changed: new Map<string, RepositoryChange>(),
    removed: new Map<string, RepositoryChange>(),
  };
  for (const section of [sections].flat()) {
    changes[section].set(`${kind}:id`, repositoryChange(kind));
  }
  return changes;
}

describe('SceneStore', () => {
  it('keys repository signals by change kind', () => {
    const fake = fakeScene();
    const store = new SceneStore();
    store.attach(fake.scene);

    const before = store.version(['node']);
    fake.emitRepository(transaction('element'));
    expect(store.version(['node'])).toBe(before);

    fake.emitRepository(transaction('node'));
    expect(store.version(['node'])).toBe(before + 1);
  });

  it('bumps a kind once even when a transaction adds, changes and removes', () => {
    const fake = fakeScene();
    const store = new SceneStore();
    store.attach(fake.scene);

    const before = store.version(['node']);
    fake.emitRepository(transaction('node', ['added', 'changed', 'removed']));
    expect(store.version(['node'])).toBe(before + 1);
  });

  it('bumps every kind on a wholesale reset', () => {
    const fake = fakeScene();
    const store = new SceneStore();
    store.attach(fake.scene);

    const before = ALL_REPOSITORY_KINDS.reduce(
      (acc, kind) => {
        acc[kind] = store.version([kind]);
        return acc;
      },
      {} as Record<RepositoryChangeKind, number>
    );

    fake.emitReset();

    for (const kind of ALL_REPOSITORY_KINDS) {
      expect(store.version([kind])).toBe(before[kind]! + 1);
    }
  });

  it('keeps the solver signal separate from model versions', () => {
    const fake = fakeScene();
    const store = new SceneStore();
    store.attach(fake.scene);

    const modelBefore = store.version(['node']);
    const solveBefore = store.version(['node'], { solve: true });
    fake.emitSolve();
    expect(store.version(['node'])).toBe(modelBefore);
    expect(store.version(['node'], { solve: true })).toBe(solveBefore + 1);
  });

  it('publishes selection changes through a dedicated signal', () => {
    const fake = fakeScene();
    const store = new SceneStore();
    store.attach(fake.scene);

    const before = store.selectionVersion();
    fake.emitSelection();
    expect(store.selectionVersion()).toBe(before + 1);
  });

  it('detaches all scene listeners', () => {
    const fake = fakeScene();
    const store = new SceneStore();
    const detach = store.attach(fake.scene);
    detach();

    const afterDetach = store.version(['node'], { solve: true });
    const selectionAfterDetach = store.selectionVersion();
    fake.emitRepository(transaction('node'));
    fake.emitSolve();
    fake.emitSelection();

    expect(store.version(['node'], { solve: true })).toBe(afterDetach);
    expect(store.selectionVersion()).toBe(selectionAfterDetach);
  });

  it('derives undo and redo availability from the repository history', () => {
    const fake = fakeScene();
    const store = new SceneStore();
    const detach = store.attach(fake.scene);

    expect(store.canUndo).toBe(false);
    expect(store.canRedo).toBe(false);

    fake.undoStack.push({});
    fake.emitRepository(transaction('node'));
    expect(store.canUndo).toBe(true);

    fake.undoStack.pop();
    fake.redoStack.push({});
    fake.emitRepository(transaction('node'));
    expect(store.canUndo).toBe(false);
    expect(store.canRedo).toBe(true);

    detach();
    expect(store.canUndo).toBe(false);
    expect(store.canRedo).toBe(false);
  });
});

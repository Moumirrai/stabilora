import type { RepositoryChangeKind } from '@stabilora/arcora';
import type { Scene } from '../scene/Scene';

const INITIAL_VERSIONS = {
  node: 0,
  element: 0,
  material: 0,
  crossSection: 0,
  loadCase: 0,
  load: 0,
  boundaryCondition: 0,
} satisfies Record<RepositoryChangeKind, number>;

export const ALL_REPOSITORY_KINDS = Object.keys(
  INITIAL_VERSIONS
) as RepositoryChangeKind[];

function emptyVersions(): Record<RepositoryChangeKind, number> {
  return { ...INITIAL_VERSIONS };
}

/** Publishes reactive change signals from the scene; the scene stays the source of truth. */
export class SceneStore {
  versions = $state<Record<RepositoryChangeKind, number>>(emptyVersions());
  historyTick = $state(0);
  solveTick = $state(0);
  selectionTick = $state(0);
  sceneTick = $state(0);

  #scene: Scene | null = null;

  attach(scene: Scene): () => void {
    this.#scene = scene;
    // Counters are monotonic, so a new scene never reuses a version value.
    this.sceneTick++;
    this.historyTick++;

    const unsubRepository = scene.repository.onChange((event) => {
      this.historyTick++;
      if (event.type === 'reset') {
        for (const kind of ALL_REPOSITORY_KINDS) this.versions[kind]++;
        return;
      }
      const kinds = new Set<RepositoryChangeKind>();
      for (const change of event.changes.added.values()) kinds.add(change.kind);
      for (const change of event.changes.changed.values())
        kinds.add(change.kind);
      for (const change of event.changes.removed.values())
        kinds.add(change.kind);
      for (const kind of kinds) this.versions[kind]++;
    });
    const unsubSolve = scene.solver.onSolve(() => {
      this.solveTick++;
    });
    const unsubSelection = scene.selection.onChange(() => {
      this.selectionTick++;
    });

    return () => {
      unsubRepository();
      unsubSolve();
      unsubSelection();
      this.#scene = null;
    };
  }

  get canUndo(): boolean {
    this.historyTick;
    return (this.#scene?.repository.undoStack.length ?? 0) > 0;
  }

  get canRedo(): boolean {
    this.historyTick;
    return (this.#scene?.repository.redoStack.length ?? 0) > 0;
  }

  /** Combined signal for consumers that read scene/model data. */
  version(
    kinds: readonly RepositoryChangeKind[],
    options: { solve?: boolean } = {}
  ): number {
    let value = this.sceneTick;
    if (options.solve) value += this.solveTick;
    for (const kind of kinds) value += this.versions[kind];
    return value;
  }

  selectionVersion(): number {
    return this.sceneTick + this.selectionTick;
  }
}

export const sceneStore = new SceneStore();

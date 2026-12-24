import type { Scene } from '../scene/Scene';
import type { CurrentProject } from '../project/CurrentProject.svelte';
import { activeProject } from './activeProject.svelte';
import { sceneStore } from './SceneStore.svelte';

class App {
  get project(): CurrentProject | null {
    return activeProject.project;
  }

  set project(project: CurrentProject | null) {
    activeProject.project = project;
  }

  #detachStore: (() => void) | undefined;

  get scene(): Scene | null {
    return this.project?.scene ?? null;
  }

  attach(project: CurrentProject): void {
    this.detach();
    this.project = project;
    this.#detachStore = sceneStore.attach(project.scene);
    project.startAutosave();
  }

  detach(project?: CurrentProject): void {
    if (project && this.project !== project) return;

    this.project?.dispose();
    this.#detachStore?.();
    this.#detachStore = undefined;
    this.project = null;
  }
}

export const app = new App();

import { Model } from '@stabilora/arcora';
import { toast } from 'svelte-sonner';
import { config as appConfig } from '../config/config.svelte';
import {
  createProjectConfig,
  unitsEqual,
  type ProjectConfig,
  type UnitsConfig,
} from '../config/config';
import type { Scene } from '../scene/Scene';
import { Autosave } from './autosave';
import { indexedDBAutosaveStorage } from './autosaveStorage';
import {
  createProject,
  loadProjectFile,
  parseProject,
  type Project,
} from './project';

export class CurrentProject {
  config: ProjectConfig;
  isSaved = false;
  #autosave: Autosave | undefined;
  #unsubscribeRepository: () => void;
  #unsubscribeActiveLoadCase: () => void;
  #openRequest = 0;
  #disposed = false;

  private constructor(
    readonly scene: Scene,
    initialConfig: ProjectConfig
  ) {
    this.config = $state(initialConfig);
    this.#unsubscribeRepository = scene.repository.onChange(() => {
      this.isSaved = false;
    });
    this.#unsubscribeActiveLoadCase = scene.onActiveLoadCaseChange(() => {
      this.isSaved = false;
    });
  }

  static async create(
    scene: Scene
  ): Promise<{ project: CurrentProject; restored: boolean }> {
    let saved: unknown | null = null;

    try {
      saved = await indexedDBAutosaveStorage.load();
    } catch (error) {
      console.warn('Autosave load failed', error);
      toast.warning('Could not load autosave', {
        description: 'Your previous session could not be restored.',
      });
    }

    if (saved) {
      try {
        const project = parseProject(saved);
        scene.repository.restore(project.model);
        scene.setActiveLoadCase(project.activeLoadCaseId);
        scene.fitInView(true);

        return {
          project: new CurrentProject(scene, {
            id: project.id,
            name: project.name,
            units: { ...project.units },
            precision: project.precision,
          }),
          restored: true,
        };
      } catch (error) {
        console.warn('Autosave restore failed', error);
        toast.warning('Could not restore autosave', {
          description: 'Your previous session could not be restored.',
        });
        await indexedDBAutosaveStorage.clear().catch((error) => {
          console.warn('Autosave clear failed', error);
        });
      }
    }

    return {
      project: new CurrentProject(
        scene,
        createProjectConfig(
          appConfig.app.newProjectUnits,
          appConfig.app.precision
        )
      ),
      restored: false,
    };
  }

  get isEmpty(): boolean {
    const model = this.scene.model;
    return (
      model.nodes.size === 0 &&
      model.elements.size === 0 &&
      model.materials.size === 0 &&
      model.crossections.size === 0 &&
      model.loadCases.size === 0 &&
      model.loads.size === 0 &&
      model.boundaryConditions.size === 0
    );
  }

  snapshot(): Project {
    return createProject(this.scene, $state.snapshot(this.config));
  }

  setName(name: string): void {
    const trimmed = name.trim();
    if (!trimmed || trimmed === this.config.name) return;
    this.config = { ...this.config, name: trimmed };
    this.isSaved = false;
    void this.#autosave?.saveNow();
  }

  setUnits(units: UnitsConfig): void {
    if (unitsEqual(units, this.config.units)) {
      return;
    }
    this.config = { ...this.config, units: { ...units } };
    this.isSaved = false;
    void this.#autosave?.saveNow();
  }

  setPrecision(precision: number): void {
    if (precision === this.config.precision) {
      return;
    }
    this.config = { ...this.config, precision };
    this.isSaved = false;
    void this.#autosave?.saveNow();
  }

  markSaved(): void {
    this.isSaved = true;
  }

  reset(): void {
    this.#openRequest++;
    this.isSaved = false;
    this.config = createProjectConfig(
      appConfig.app.newProjectUnits,
      appConfig.app.precision
    );
    this.scene.repository.restore(new Model().toSnapshot());
    this.scene.fitInView(true);
    void this.#autosave?.saveNow();
  }

  async openFile(file: File): Promise<void> {
    const request = ++this.#openRequest;
    const project = await loadProjectFile(file);
    if (this.#disposed || request !== this.#openRequest) return;
    this.open(project);
  }

  private open(project: Project): void {
    this.scene.repository.restore(project.model);
    this.scene.setActiveLoadCase(project.activeLoadCaseId);
    this.config = {
      id: project.id,
      name: project.name,
      units: { ...project.units },
      precision: project.precision,
    };
    this.scene.fitInView(true);
    this.isSaved = true;
    void this.#autosave?.saveNow();
  }

  startAutosave(): void {
    this.#autosave ??= new Autosave(this.scene, () => this.snapshot());
    this.#autosave.start();
  }

  dispose(): void {
    this.#disposed = true;
    this.#openRequest++;
    this.#unsubscribeRepository();
    this.#unsubscribeActiveLoadCase();
    this.#autosave?.dispose();
    this.#autosave = undefined;
  }
}

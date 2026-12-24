import type { ModelSnapshot } from '@stabilora/arcora';
import type { Scene } from '../scene/Scene';
import type { ProjectConfig, UnitsConfig } from '../config/config';
import {
  FORCE_UNITS,
  LENGTH_UNITS,
  MOMENT_UNITS,
  PRESSURE_UNITS,
} from '../units/units';

export const PROJECT_FORMAT = 'stabilora/project';
export const PROJECT_VERSION = 1;

export interface Project {
  format: typeof PROJECT_FORMAT;
  version: typeof PROJECT_VERSION;
  savedAt: string;
  id: string;
  name: string;
  units: UnitsConfig;
  model: ModelSnapshot;
}

export function createProject(
  scene: Scene,
  projectConfig: ProjectConfig
): Project {
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    savedAt: new Date().toISOString(),
    id: projectConfig.id,
    name: projectConfig.name,
    units: { ...projectConfig.units },
    model: scene.repository.toSnapshot(),
  };
}

export function parseProject(value: unknown): Project {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Project must be an object');
  }

  const file = value as Partial<Project>;
  if (file.format !== PROJECT_FORMAT || file.version !== PROJECT_VERSION) {
    throw new Error(
      `Unsupported project (expected ${PROJECT_FORMAT} v${PROJECT_VERSION})`
    );
  }

  const units = file.units;
  if (
    !units ||
    !Object.hasOwn(LENGTH_UNITS, units.length) ||
    !Object.hasOwn(FORCE_UNITS, units.force) ||
    !Object.hasOwn(MOMENT_UNITS, units.moment) ||
    !Object.hasOwn(PRESSURE_UNITS, units.pressure)
  ) {
    throw new Error('Project has invalid units');
  }

  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    savedAt:
      typeof file.savedAt === 'string'
        ? file.savedAt
        : new Date().toISOString(),
    id: typeof file.id === 'string' ? file.id : crypto.randomUUID(),
    name: typeof file.name === 'string' ? file.name : 'Untitled',
    units,
    model: file.model as ModelSnapshot,
  };
}

export function downloadProject(project: Project): void {
  const blob = new Blob([JSON.stringify(project)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${project.name || 'Untitled'}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function loadProjectFile(file: File): Promise<Project> {
  return parseProject(JSON.parse(await file.text()));
}

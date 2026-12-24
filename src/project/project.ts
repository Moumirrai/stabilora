import type { ModelSnapshot } from '@stabilora/arcora';
import type { Scene } from '../scene/Scene';
import type { ProjectConfig, UnitsConfig } from '../config/config';
import {
  FORCE_UNITS,
  LENGTH_UNITS,
  MOMENT_UNITS,
  PRESSURE_UNITS,
} from '../units/units';
import { PNG_SIGNATURE, readPngData, writePngData } from '../utils/pngData';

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

export async function encodeProjectPng(
  project: Project,
  screenshot: Blob
): Promise<Blob> {
  const data = new TextEncoder().encode(JSON.stringify(project));
  return writePngData(screenshot, data);
}

export function projectFileName(project: Pick<Project, 'name'>): string {
  return `${project.name || 'Untitled'}.stabilora.png`;
}

export function isDefaultProjectName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length === 0 || trimmed.toLowerCase() === 'untitled';
}

export function projectNameFromFileName(filename: string): string {
  return filename.replace(/(?:\.stabilora)?\.png$/i, '').trim();
}

export function downloadPng(png: Blob, filename: string): void {
  const url = URL.createObjectURL(png);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function isPngFile(file: Blob): Promise<boolean> {
  const header = new Uint8Array(
    await file.slice(0, PNG_SIGNATURE.length).arrayBuffer()
  );
  return (
    header.length === PNG_SIGNATURE.length &&
    PNG_SIGNATURE.every((byte, index) => header[index] === byte)
  );
}

export async function loadProjectFile(file: File): Promise<Project> {
  if (await isPngFile(file)) {
    const data = await readPngData(file);
    if (!data) {
      throw new Error('PNG does not contain a Stabilora project');
    }
    return parseProject(JSON.parse(new TextDecoder().decode(data)));
  }
  return parseProject(JSON.parse(await file.text()));
}

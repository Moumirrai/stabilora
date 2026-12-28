import type { ProjectFileFormat } from '../config/config';
import {
  downloadBlob,
  projectFileFormat,
  projectFileName,
  type Project,
} from './project';
import {
  indexedDBProjectFileStorage,
  type ProjectFileHandleStorage,
} from './projectFileStorage';

type PermissionMode = 'read' | 'readwrite';
type PermissionState = 'granted' | 'prompt' | 'denied';

interface FileSystemHandleWithPermissions extends FileSystemFileHandle {
  queryPermission?(descriptor?: {
    mode?: PermissionMode;
  }): Promise<PermissionState>;
  requestPermission?(descriptor?: {
    mode?: PermissionMode;
  }): Promise<PermissionState>;
}

export interface SaveFilePickerOptions {
  suggestedName?: string;
  types?: {
    description?: string;
    accept: Record<string, string[]>;
  }[];
}

export type SaveFilePicker = (
  options?: SaveFilePickerOptions
) => Promise<FileSystemFileHandle>;

type WindowWithSavePicker = Window & {
  showSaveFilePicker?: SaveFilePicker;
};

export type ProjectSaveTarget =
  | { kind: 'file'; handle: FileSystemFileHandle; format: ProjectFileFormat }
  | { kind: 'download'; filename: string; format: ProjectFileFormat };

export type ProjectSaveResult =
  | { kind: 'saved'; filename: string }
  | { kind: 'downloaded'; filename: string };

export interface ProjectSaveEnvironment {
  storage: ProjectFileHandleStorage;
  getPicker(): SaveFilePicker | undefined;
  download(blob: Blob, filename: string): void;
}

const PROJECT_FILE_TYPES: Record<
  ProjectFileFormat,
  NonNullable<SaveFilePickerOptions['types']>
> = {
  png: [
    {
      description: 'Stabilora project image',
      accept: { 'image/png': ['.png'] },
    },
  ],
  json: [
    {
      description: 'Stabilora project file',
      accept: { 'application/json': ['.stabilora'] },
    },
  ],
};

const STALE_HANDLE_ERRORS = new Set([
  'NotFoundError',
  'NotAllowedError',
  'NoModificationAllowedError',
]);

function errorName(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const name = (error as { name?: unknown }).name;
  return typeof name === 'string' ? name : undefined;
}

function isAbortError(error: unknown): boolean {
  return errorName(error) === 'AbortError';
}

function isStaleHandleError(error: unknown): boolean {
  const name = errorName(error);
  return name !== undefined && STALE_HANDLE_ERRORS.has(name);
}

async function hasWritePermission(
  handle: FileSystemFileHandle
): Promise<boolean> {
  const accessible = handle as FileSystemHandleWithPermissions;
  const descriptor = { mode: 'readwrite' as const };

  try {
    if (typeof accessible.queryPermission !== 'function') return true;

    let state = await accessible.queryPermission(descriptor);
    if (state === 'granted') return true;
    if (state !== 'prompt') return false;
    if (typeof accessible.requestPermission !== 'function') return false;

    state = await accessible.requestPermission(descriptor);
    return state === 'granted';
  } catch {
    return false;
  }
}

async function writeHandle(
  handle: FileSystemFileHandle,
  blob: Blob
): Promise<void> {
  const writable = await handle.createWritable();
  try {
    await writable.write(blob);
    await writable.close();
  } catch (error) {
    await writable.abort(error).catch(() => {});
    throw error;
  }
}

function browserEnvironment(): ProjectSaveEnvironment {
  return {
    storage: indexedDBProjectFileStorage,
    getPicker() {
      if (typeof window === 'undefined') return undefined;
      const picker = (window as WindowWithSavePicker).showSaveFilePicker;
      return typeof picker === 'function' ? picker.bind(window) : undefined;
    },
    download: downloadBlob,
  };
}

export class ProjectSaveController {
  private readonly handles = new Map<string, FileSystemFileHandle>();

  constructor(
    private readonly env: ProjectSaveEnvironment = browserEnvironment()
  ) {}

  async prepare(
    project: Pick<Project, 'id' | 'name'>,
    format: ProjectFileFormat,
    saveAs = false
  ): Promise<ProjectSaveTarget | null> {
    const filename = projectFileName(project, format);
    const picker = this.env.getPicker();
    if (!picker) return { kind: 'download', filename, format };

    if (!saveAs) {
      const existing = await this.loadHandle(project.id);
      if (existing) {
        if (await hasWritePermission(existing)) {
          return {
            kind: 'file',
            handle: existing,
            format: projectFileFormat(existing.name),
          };
        }
        await this.forgetHandle(project.id, existing);
      }
    }

    let handle: FileSystemFileHandle;
    try {
      handle = await picker({
        suggestedName: filename,
        types: PROJECT_FILE_TYPES[format],
      });
    } catch (error) {
      if (isAbortError(error)) return null;
      throw error;
    }

    await this.rememberHandle(project.id, handle);
    return { kind: 'file', handle, format };
  }

  async write(
    target: ProjectSaveTarget,
    blob: Blob,
    project: Pick<Project, 'id' | 'name'>
  ): Promise<ProjectSaveResult> {
    if (target.kind === 'download') {
      return this.download(blob, target.filename);
    }

    try {
      await writeHandle(target.handle, blob);
      return { kind: 'saved', filename: target.handle.name };
    } catch (error) {
      if (!isStaleHandleError(error)) throw error;

      await this.forgetHandle(project.id, target.handle);
      return this.download(blob, projectFileName(project, target.format));
    }
  }

  private download(blob: Blob, filename: string): ProjectSaveResult {
    this.env.download(blob, filename);
    return { kind: 'downloaded', filename };
  }

  private async loadHandle(
    projectId: string
  ): Promise<FileSystemFileHandle | null> {
    const cached = this.handles.get(projectId);
    if (cached) return cached;

    try {
      const handle = await this.env.storage.load(projectId);
      if (handle?.kind !== 'file') return null;
      this.handles.set(projectId, handle);
      return handle;
    } catch (error) {
      console.warn('Could not load saved project file handle', error);
      return null;
    }
  }

  private async rememberHandle(
    projectId: string,
    handle: FileSystemFileHandle
  ): Promise<void> {
    this.handles.set(projectId, handle);
    try {
      await this.env.storage.save(projectId, handle);
    } catch (error) {
      console.warn('Could not persist saved project file handle', error);
    }
  }

  private async forgetHandle(
    projectId: string,
    handle: FileSystemFileHandle
  ): Promise<void> {
    if (this.handles.get(projectId) === handle) {
      this.handles.delete(projectId);
    }
    try {
      await this.env.storage.delete(projectId);
    } catch (error) {
      console.warn('Could not remove saved project file handle', error);
    }
  }
}

export const projectSaver = new ProjectSaveController();

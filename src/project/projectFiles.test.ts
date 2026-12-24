import { describe, expect, it, vi } from 'vitest';
import {
  ProjectSaveController,
  type ProjectSaveEnvironment,
  type SaveFilePicker,
} from './projectFiles';
import type { ProjectFileHandleStorage } from './projectFileStorage';

type PermissionState = 'granted' | 'prompt' | 'denied';

class FakeHandle {
  readonly kind = 'file' as const;
  permission: PermissionState;
  permissionAfterRequest: PermissionState;
  failCreateWritable: Error | undefined;
  queryPermissionCalls = 0;
  requestPermissionCalls = 0;
  requestModes: string[] = [];
  writes: Blob[] = [];

  constructor(
    readonly name: string,
    options: {
      permission?: PermissionState;
      permissionAfterRequest?: PermissionState;
      failCreateWritable?: Error;
    } = {}
  ) {
    this.permission = options.permission ?? 'granted';
    this.permissionAfterRequest =
      options.permissionAfterRequest ?? options.permission ?? 'granted';
    this.failCreateWritable = options.failCreateWritable;
  }

  async queryPermission(): Promise<PermissionState> {
    this.queryPermissionCalls++;
    return this.permission;
  }

  async requestPermission(descriptor?: {
    mode?: string;
  }): Promise<PermissionState> {
    this.requestPermissionCalls++;
    if (descriptor?.mode) this.requestModes.push(descriptor.mode);
    this.permission = this.permissionAfterRequest;
    return this.permission;
  }

  async createWritable() {
    if (this.failCreateWritable) throw this.failCreateWritable;

    const chunks: Blob[] = [];
    const handle = this;
    return {
      async write(data: Blob) {
        chunks.push(data);
      },
      async close() {
        handle.writes.push(new Blob(chunks));
      },
      async abort() {},
    };
  }

  asFileHandle(): FileSystemFileHandle {
    return this as unknown as FileSystemFileHandle;
  }
}

class FakeStorage implements ProjectFileHandleStorage {
  handles = new Map<string, FileSystemFileHandle>();

  async load(projectId: string): Promise<FileSystemFileHandle | null> {
    return this.handles.get(projectId) ?? null;
  }

  async save(projectId: string, handle: FileSystemFileHandle): Promise<void> {
    this.handles.set(projectId, handle);
  }

  async delete(projectId: string): Promise<void> {
    this.handles.delete(projectId);
  }
}

const project = { id: 'project-1', name: 'Frame' };
const otherProject = { id: 'project-2', name: 'Truss' };
const png = new Blob(['first']);
const nextPng = new Blob(['second']);

function setup(picker?: SaveFilePicker) {
  const storage = new FakeStorage();
  const downloads: { png: Blob; filename: string }[] = [];
  const notifications: string[] = [];
  const env: ProjectSaveEnvironment = {
    storage,
    getPicker: () => picker,
    download: (blob, filename) => downloads.push({ png: blob, filename }),
    notify: (message) => notifications.push(message),
  };
  return {
    storage,
    downloads,
    notifications,
    controller: new ProjectSaveController(env),
  };
}

function pickerFor(...handles: FakeHandle[]) {
  const queue = [...handles];
  const picker = vi.fn(async () => {
    const handle = queue.shift();
    if (!handle) throw new Error('Unexpected picker call');
    return handle.asFileHandle();
  });
  return picker;
}

function namedError(name: string): Error {
  return Object.assign(new Error(name), { name });
}

describe('project file saving', () => {
  it('prompts once, persists the handle, and overwrites on later saves', async () => {
    const handle = new FakeHandle('Frame.stabilora.png');
    const picker = pickerFor(handle);
    const { controller, storage, notifications } = setup(
      picker as unknown as SaveFilePicker
    );

    const first = await controller.prepare(project);
    expect(first).toEqual({ kind: 'file', handle: handle.asFileHandle() });
    expect(picker).toHaveBeenCalledTimes(1);
    expect(picker).toHaveBeenCalledWith({
      suggestedName: 'Frame.stabilora.png',
      types: [
        {
          description: 'Stabilora project image',
          accept: { 'image/png': ['.png'] },
        },
      ],
    });
    expect(storage.handles.get(project.id)).toBe(handle.asFileHandle());
    await controller.write(first!, png, project);

    const second = await controller.prepare(project);
    expect(second).toEqual({ kind: 'file', handle: handle.asFileHandle() });
    expect(picker).toHaveBeenCalledTimes(1);
    expect(handle.queryPermissionCalls).toBe(1);
    await controller.write(second!, nextPng, project);

    expect(handle.writes).toHaveLength(2);
    expect(await handle.writes[0].text()).toBe('first');
    expect(await handle.writes[1].text()).toBe('second');
    expect(notifications).toEqual([
      'Saved project to "Frame.stabilora.png"',
      'Saved project to "Frame.stabilora.png"',
    ]);
  });

  it('reuses a handle persisted from a previous session', async () => {
    const handle = new FakeHandle('Frame.stabilora.png');
    const { controller, storage } = setup(
      pickerFor() as unknown as SaveFilePicker
    );
    storage.handles.set(project.id, handle.asFileHandle());

    const target = await controller.prepare(project);

    expect(target).toEqual({ kind: 'file', handle: handle.asFileHandle() });
    expect(handle.queryPermissionCalls).toBe(1);
  });

  it('requests permission when prompted before reusing a handle', async () => {
    const handle = new FakeHandle('Frame.stabilora.png', {
      permission: 'prompt',
      permissionAfterRequest: 'granted',
    });
    const picker = pickerFor();
    const { controller, storage } = setup(picker as unknown as SaveFilePicker);
    storage.handles.set(project.id, handle.asFileHandle());

    const target = await controller.prepare(project);

    expect(target).toEqual({ kind: 'file', handle: handle.asFileHandle() });
    expect(handle.requestPermissionCalls).toBe(1);
    expect(handle.requestModes).toEqual(['readwrite']);
    expect(picker).not.toHaveBeenCalled();
  });

  it('forgets a denied handle and asks for a new one', async () => {
    const oldHandle = new FakeHandle('Frame.stabilora.png', {
      permission: 'prompt',
      permissionAfterRequest: 'denied',
    });
    const newHandle = new FakeHandle('Frame copy.stabilora.png');
    const picker = pickerFor(newHandle);
    const { controller, storage } = setup(picker as unknown as SaveFilePicker);
    storage.handles.set(project.id, oldHandle.asFileHandle());

    const target = await controller.prepare(project);

    expect(target).toEqual({ kind: 'file', handle: newHandle.asFileHandle() });
    expect(picker).toHaveBeenCalledTimes(1);
    expect(storage.handles.get(project.id)).toBe(newHandle.asFileHandle());
  });

  it('prompts separately for different projects', async () => {
    const firstHandle = new FakeHandle('Frame.stabilora.png');
    const secondHandle = new FakeHandle('Truss.stabilora.png');
    const picker = pickerFor(firstHandle, secondHandle);
    const { controller, storage } = setup(picker as unknown as SaveFilePicker);

    await controller.prepare(project);
    await controller.prepare(otherProject);

    expect(picker).toHaveBeenCalledTimes(2);
    expect(storage.handles.get(project.id)).toBe(firstHandle.asFileHandle());
    expect(storage.handles.get(otherProject.id)).toBe(
      secondHandle.asFileHandle()
    );
  });

  it('always prompts on save as and points later saves at the new file', async () => {
    const original = new FakeHandle('Frame.stabilora.png');
    const copy = new FakeHandle('Frame copy.stabilora.png');
    const picker = pickerFor(original, copy);
    const { controller, storage } = setup(picker as unknown as SaveFilePicker);

    await controller.prepare(project);
    const saveAsTarget = await controller.prepare(project, true);

    expect(saveAsTarget).toEqual({
      kind: 'file',
      handle: copy.asFileHandle(),
    });
    expect(picker).toHaveBeenCalledTimes(2);
    expect(storage.handles.get(project.id)).toBe(copy.asFileHandle());

    await controller.write(saveAsTarget!, png, project);
    const nextSave = await controller.prepare(project);

    expect(nextSave).toEqual({ kind: 'file', handle: copy.asFileHandle() });
    expect(picker).toHaveBeenCalledTimes(2);
    expect(original.writes).toHaveLength(0);
    expect(copy.writes).toHaveLength(1);
  });

  it('does nothing when the picker is cancelled', async () => {
    const picker = vi.fn(async () => {
      throw namedError('AbortError');
    });
    const { controller, storage, downloads, notifications } = setup(
      picker as unknown as SaveFilePicker
    );

    await expect(controller.prepare(project)).resolves.toBeNull();

    expect(storage.handles.size).toBe(0);
    expect(downloads).toHaveLength(0);
    expect(notifications).toHaveLength(0);
  });

  it('keeps the existing handle when save as is cancelled', async () => {
    const existing = new FakeHandle('Frame.stabilora.png');
    const picker = vi.fn(async () => {
      throw namedError('AbortError');
    });
    const { controller, storage } = setup(picker as unknown as SaveFilePicker);
    storage.handles.set(project.id, existing.asFileHandle());

    await expect(controller.prepare(project, true)).resolves.toBeNull();

    expect(storage.handles.get(project.id)).toBe(existing.asFileHandle());
    const nextSave = await controller.prepare(project);
    expect(nextSave).toEqual({
      kind: 'file',
      handle: existing.asFileHandle(),
    });
  });

  it('falls back to a download when file system access is unavailable', async () => {
    const { controller, downloads, notifications } = setup(undefined);

    const target = await controller.prepare(project);
    expect(target).toEqual({
      kind: 'download',
      filename: 'Frame.stabilora.png',
    });
    await controller.write(target!, png, project);

    expect(downloads).toEqual([{ png, filename: 'Frame.stabilora.png' }]);
    expect(notifications).toEqual([
      'Downloaded project as "Frame.stabilora.png"',
    ]);
  });

  it('forgets a stale handle and downloads the project instead', async () => {
    const stale = new FakeHandle('Frame.stabilora.png', {
      failCreateWritable: namedError('NotFoundError'),
    });
    const next = new FakeHandle('Frame relocated.stabilora.png');
    const picker = pickerFor(next);
    const { controller, storage, downloads, notifications } = setup(
      picker as unknown as SaveFilePicker
    );
    storage.handles.set(project.id, stale.asFileHandle());

    const target = await controller.prepare(project);
    await controller.write(target!, png, project);

    expect(storage.handles.has(project.id)).toBe(false);
    expect(downloads).toEqual([{ png, filename: 'Frame.stabilora.png' }]);
    expect(notifications).toEqual([
      'Downloaded project as "Frame.stabilora.png"',
    ]);

    const retry = await controller.prepare(project);
    expect(retry).toEqual({ kind: 'file', handle: next.asFileHandle() });
    expect(picker).toHaveBeenCalledTimes(1);
  });
});

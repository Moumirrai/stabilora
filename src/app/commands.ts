import { toast } from 'svelte-sonner';
import { app } from './App';
import { sceneStore } from './SceneStore.svelte';
import { confirmDialog } from './confirmDialog.svelte';
import { CommandRegistry } from '../commands/CommandRegistry';
import { CommandId } from '../commands/commandIds';
import type { CommandShortcut } from '../commands/shortcuts';
import { config as appConfig } from '../config/config.svelte';
import type { ProjectFileFormat } from '../config/config';
import {
  encodeProjectJson,
  encodeProjectPng,
  isDefaultProjectName,
  projectNameFromFileName,
} from '../project/project';
import { projectSaver } from '../project/projectFiles';
import SaveToastMessage from '../project/SaveToastMessage.svelte';
import { createProjectImage } from '../project/projectImage';
import type { Scene } from '../scene/Scene';
import { deleteSelection } from '../scene/selectionActions';

const SAVE_TOAST_DURATION = 4000;
const BUSY_REASON = 'Finish or press Esc to cancel the current action first.';
const UNSAVED_CHANGES =
  'Any unsaved changes to the current project will be lost.';

export const commands = new CommandRegistry();

function projectReady(): boolean {
  return Boolean(app.project && app.scene);
}

function toolIdle(): boolean {
  return !app.scene?.tools.busy;
}

function projectActionDisabledReason(): string | null {
  return projectReady() && !toolIdle() ? BUSY_REASON : null;
}

function pickProjectFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.png,.stabilora,image/png,application/json';
    input.hidden = true;

    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };

    input.addEventListener('change', () => finish(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => finish(null));

    document.body.append(input);
    input.click();
  });
}

async function confirmReplaceProject(
  title: string,
  confirmLabel: string
): Promise<boolean> {
  const project = app.project;
  if (!project) return false;
  if (project.isEmpty || project.isSaved) return true;
  return confirmDialog.ask({
    title,
    description: UNSAVED_CHANGES,
    confirmLabel,
  });
}

async function handleNew(): Promise<void> {
  if (!(await confirmReplaceProject('Create a new project?', 'New Project'))) {
    return;
  }
  app.project?.reset();
}

async function handleOpen(): Promise<void> {
  const file = await pickProjectFile();
  const currentProject = app.project;
  if (!file || !currentProject) return;
  if (
    !(await confirmReplaceProject('Open a different project?', 'Open Project'))
  ) {
    return;
  }

  try {
    await currentProject.openFile(file);
  } catch (error) {
    toast.error(
      `Could not open project: ${error instanceof Error ? error.message : error}`
    );
  }
}

async function handleSave(
  saveAs: boolean,
  format?: ProjectFileFormat
): Promise<void> {
  const currentProject = app.project;
  const project = currentProject?.snapshot();
  const scene = app.scene;
  if (!currentProject || !project || !scene) return;

  const toastId = toast.loading('Saving project…', {
    duration: Infinity,
  });

  try {
    const target = await projectSaver.prepare(
      project,
      format ?? appConfig.app.saveFormat,
      saveAs
    );
    if (!target) {
      toast.dismiss(toastId);
      return;
    }

    const pickedName =
      target.kind === 'file' && isDefaultProjectName(project.name)
        ? projectNameFromFileName(target.handle.name)
        : '';
    if (pickedName) currentProject.setName(pickedName);
    const savedProject = pickedName ? currentProject.snapshot() : project;

    const blob =
      target.format === 'png'
        ? await encodeProjectPng(
            savedProject,
            await createProjectImage(scene, savedProject)
          )
        : encodeProjectJson(savedProject);
    const result = await projectSaver.write(target, blob, savedProject);
    currentProject.markSaved();
    toast.success(SaveToastMessage, {
      id: toastId,
      duration: SAVE_TOAST_DURATION,
      componentProps: {
        prefix:
          result.kind === 'saved'
            ? 'Saved project to'
            : 'Downloaded project as',
        filename: result.filename,
      },
    });
  } catch (error) {
    toast.error(
      `Could not save project: ${error instanceof Error ? error.message : error}`,
      { id: toastId, duration: SAVE_TOAST_DURATION }
    );
  }
}

function registerProjectCommand(
  id: CommandId,
  title: string,
  shortcut: CommandShortcut | undefined,
  run: () => void | Promise<void>
): void {
  commands.register({
    id,
    title,
    ...(shortcut ? { shortcut } : {}),
    isEnabled: () => projectReady() && toolIdle(),
    disabledReason: projectActionDisabledReason,
    run,
  });
}

registerProjectCommand(CommandId.ProjectNew, 'New', 'Ctrl+Alt+N', handleNew);
registerProjectCommand(CommandId.ProjectOpen, 'Open', 'Ctrl+O', handleOpen);
registerProjectCommand(CommandId.ProjectSave, 'Save', 'Ctrl+S', () =>
  handleSave(false)
);
registerProjectCommand(CommandId.ProjectSaveAs, 'Save As', 'Ctrl+Shift+S', () =>
  handleSave(true)
);
registerProjectCommand(
  CommandId.ProjectSaveAsPng,
  'Save as PNG',
  undefined,
  () => handleSave(true, 'png')
);
registerProjectCommand(
  CommandId.ProjectSaveAsJson,
  'Save as JSON',
  undefined,
  () => handleSave(true, 'json')
);

commands.register({
  id: CommandId.EditUndo,
  title: 'Undo',
  shortcut: 'Ctrl+Z',
  isEnabled: () => sceneStore.canUndo && toolIdle(),
  disabledReason: () =>
    sceneStore.canUndo && !toolIdle() ? BUSY_REASON : null,
  run: () => app.scene?.undo(),
});

commands.register({
  id: CommandId.EditRedo,
  title: 'Redo',
  shortcut: ['Ctrl+Shift+Z', 'Ctrl+Y'],
  isEnabled: () => sceneStore.canRedo && toolIdle(),
  disabledReason: () =>
    sceneStore.canRedo && !toolIdle() ? BUSY_REASON : null,
  run: () => app.scene?.redo(),
});

commands.register({
  id: CommandId.EditDelete,
  title: 'Delete',
  shortcut: 'Delete',
  isEnabled: () =>
    projectReady() &&
    toolIdle() &&
    (app.scene?.selection.selected.size ?? 0) > 0,
  disabledReason: projectActionDisabledReason,
  run: () => {
    if (app.scene) deleteSelection(app.scene);
  },
});

commands.register({
  id: CommandId.ViewFitInView,
  title: 'Fit in View',
  isEnabled: () => Boolean(app.scene),
  run: () => app.scene?.fitInView(),
});

commands.register({
  id: CommandId.InteractionCancel,
  title: 'Cancel',
  shortcut: 'Escape',
  isEnabled: () => Boolean(app.scene),
  run: () => app.scene?.cancelInteraction(),
});

export function registerToolCommands(scene: Scene): () => void {
  const unregister = scene.tools.all.map((tool) =>
    commands.register({
      id: tool.commandId,
      title: tool.label,
      shortcut: tool.shortcut,
      isEnabled: () => scene.tools.isToolEnabled(tool.id),
      run: () => {
        scene.tools.setActive(tool.id);
      },
    })
  );
  return () => {
    for (const stop of unregister) stop();
  };
}

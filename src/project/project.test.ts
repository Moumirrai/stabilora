import { describe, expect, it } from 'vitest';
import { createPngFixture } from '../test/pngFixture';
import {
  encodeProjectJson,
  encodeProjectPng,
  isDefaultProjectName,
  loadProjectFile,
  parseProject,
  projectFileFormat,
  projectFileName,
  projectNameFromFileName,
  type Project,
} from './project';

const project: Project = {
  format: 'stabilora/project',
  version: 1,
  savedAt: '2026-12-24T00:00:00.000Z',
  id: 'project-1',
  name: 'Frame ✓',
  units: {
    length: 'm',
    force: 'kN',
    moment: 'kNm',
    pressure: 'MPa',
    angle: 'deg',
  },
  precision: 4,
  activeLoadCaseId: 'load-case-1',
  model: {} as Project['model'],
};

const screenshot = new Blob([createPngFixture()], { type: 'image/png' });

describe('project files', () => {
  it('round-trips a project through a PNG file', async () => {
    const png = await encodeProjectPng(project, screenshot);
    const file = new File([png], 'Frame.stabilora.png', { type: 'image/png' });

    expect(await loadProjectFile(file)).toEqual(project);
  });

  it('rejects PNG files without embedded project data', async () => {
    const file = new File([screenshot], 'plain.png', { type: 'image/png' });

    await expect(loadProjectFile(file)).rejects.toThrow(
      'PNG does not contain a Stabilora project'
    );
  });

  it('round-trips a project through a JSON file', async () => {
    const json = encodeProjectJson(project);
    const file = new File([json], 'Frame.stabilora', {
      type: 'application/json',
    });

    expect(await loadProjectFile(file)).toEqual(project);
  });

  it('rejects projects with invalid angle units', () => {
    expect(() =>
      parseProject({
        ...project,
        units: { ...project.units, angle: 'turn' },
      })
    ).toThrow('Project has invalid units');
  });

  it('defaults missing precision', () => {
    const { precision: _precision, ...legacy } = project;
    expect(parseProject(legacy).precision).toBe(3);
  });

  it('defaults a missing active load case', () => {
    const { activeLoadCaseId: _activeLoadCaseId, ...legacy } = project;
    expect(parseProject(legacy).activeLoadCaseId).toBeNull();
  });
});

describe('project names', () => {
  it('derives a project name from the selected save filename', () => {
    expect(projectNameFromFileName('model1.stabilora.png')).toBe('model1');
    expect(projectNameFromFileName('model1.stabilora')).toBe('model1');
    expect(projectNameFromFileName('My Frame.PNG')).toBe('My Frame');
    expect(projectNameFromFileName('model1.stabilora.png.png')).toBe(
      'model1.stabilora.png'
    );
    expect(projectNameFromFileName('.stabilora.png')).toBe('');
  });

  it('builds filenames and infers format from them', () => {
    expect(projectFileName(project, 'png')).toBe('Frame ✓.stabilora.png');
    expect(projectFileName(project, 'json')).toBe('Frame ✓.stabilora');
    expect(projectFileFormat('Frame.stabilora.png')).toBe('png');
    expect(projectFileFormat('Frame.stabilora')).toBe('json');
  });

  it('detects default project names', () => {
    expect(isDefaultProjectName('Untitled')).toBe(true);
    expect(isDefaultProjectName('  untitled  ')).toBe(true);
    expect(isDefaultProjectName('')).toBe(true);
    expect(isDefaultProjectName('Frame')).toBe(false);
  });
});

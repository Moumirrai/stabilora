/// <reference types="node" />
import {
  Crossection,
  Element,
  LoadCase,
  LoadCaseType,
  Material,
  Model,
  ModelRepository,
  NodalLoad,
  Node,
  UniformLoad,
} from '@stabilora/arcora';
import { describe, expect, it, vi } from 'vitest';
import type { Scene } from './Scene';
import { SelectionController } from './SelectionController';
import { deleteSelection, selectSimilar } from './selectionActions';

// Arcora's Node WASM loader expects a built zig artifact outside the package;
// use its browser loader path with the wasm shipped in dist instead.
vi.hoisted(() => {
  Object.defineProperty(globalThis, 'window', {
    value: globalThis,
    configurable: true,
  });
  globalThis.fetch = async () => {
    const { readFile } = await import('node:fs/promises');
    const path = await import('node:path');
    const bytes = await readFile(
      path.resolve(
        process.cwd(),
        'node_modules/@stabilora/arcora/dist/arcora.wasm'
      )
    );
    return new Response(bytes);
  };
});

function setup() {
  const model = new Model();
  const material = new Material(model, {
    id: 'steel',
    E: 210_000,
    G: 81_000,
    alpha: 1.2e-5,
    density: 7_850,
  });
  model.materials.set(material.id, material);
  const crossection = new Crossection(model, {
    id: 'section',
    area: 1,
    height: 1,
    Iy: 1,
    Iz: 1,
  });
  model.crossections.set(crossection.id, crossection);

  const node0 = new Node(model, { id: 'node0', coords: { x: 0, z: 0 } });
  const node1 = new Node(model, { id: 'node1', coords: { x: 1, z: 0 } });
  const node2 = new Node(model, { id: 'node2', coords: { x: 2, z: 1 } });
  for (const node of [node0, node1, node2]) model.nodes.set(node.id, node);

  const connected = new Element(model, {
    id: 'connected',
    nodeIDs: [node0.id, node1.id],
    materialID: material.id,
    crossectionID: crossection.id,
  });
  const unrelated = new Element(model, {
    id: 'unrelated',
    nodeIDs: [node1.id, node2.id],
    materialID: material.id,
    crossectionID: crossection.id,
  });
  for (const element of [connected, unrelated]) {
    model.elements.set(element.id, element);
  }

  const loadCase = new LoadCase(model, {
    id: 'case',
    name: 'Case',
    type: LoadCaseType.Dead,
    selfWeight: false,
  });
  model.loadCases.set(loadCase.id, loadCase);
  const nodalLoad = new NodalLoad(model, {
    id: 'nodalLoad',
    nodeID: node2.id,
    loadCaseID: loadCase.id,
    Fx: 0,
    Fz: 0,
    My: 0,
  });
  const elementLoad = new UniformLoad(model, {
    id: 'elementLoad',
    elementID: unrelated.id,
    loadCaseID: loadCase.id,
    qx: 0,
    qz: 0,
  });
  for (const load of [nodalLoad, elementLoad]) {
    model.loads.set(load.id, load);
  }

  const repository = new ModelRepository(model);
  const selection = new SelectionController();
  const scene = { model, repository, selection } as unknown as Scene;
  return {
    model,
    repository,
    node0,
    node1,
    node2,
    connected,
    unrelated,
    nodalLoad,
    elementLoad,
    selection,
    scene,
  };
}

describe('deleteSelection', () => {
  it('deletes mixed selections in one transaction', () => {
    const {
      model,
      repository,
      node0,
      connected,
      unrelated,
      nodalLoad,
      elementLoad,
      selection,
      scene,
    } = setup();
    selection.replaceSelection([
      node0,
      connected,
      unrelated,
      nodalLoad,
      elementLoad,
    ]);

    deleteSelection(scene);

    expect(repository.undoStack).toHaveLength(1);
    expect(repository.undoStack[0]?.name).toBe('Delete');
    expect([...model.nodes.keys()]).toEqual(['node1', 'node2']);
    expect(model.elements.size).toBe(0);
    expect(model.loads.size).toBe(0);
  });

  it('deletes selected loads without deleting their support', () => {
    const { model, nodalLoad, elementLoad, selection, scene } = setup();
    selection.replaceSelection([nodalLoad, elementLoad]);

    deleteSelection(scene);

    expect(model.nodes.size).toBe(3);
    expect(model.elements.size).toBe(2);
    expect(model.loads.size).toBe(0);
  });

  it('does nothing without selected entities', () => {
    const { repository, scene } = setup();

    deleteSelection(scene);

    expect(repository.undoStack).toHaveLength(0);
  });
});

describe('selectSimilar', () => {
  it('selects all nodes when one node is selected', () => {
    const { node0, node1, node2, selection, scene } = setup();
    selection.selectOnly(node0);

    selectSimilar(scene);

    expect([...selection.selected.values()]).toEqual([node0, node1, node2]);
  });

  it('selects all elements when one element is selected', () => {
    const { connected, unrelated, selection, scene } = setup();
    selection.selectOnly(connected);

    selectSimilar(scene);

    expect([...selection.selected.values()]).toEqual([connected, unrelated]);
  });

  it('does nothing for multiple selected entities', () => {
    const { node0, node1, selection, scene } = setup();
    selection.replaceSelection([node0, node1]);

    selectSimilar(scene);

    expect([...selection.selected.values()]).toEqual([node0, node1]);
  });
});

import {
  Element,
  Node,
  RemoveElementOperation,
  RemoveNodeOperation,
  Transaction,
} from '@stabilora/arcora';
import { describe, expect, it, vi } from 'vitest';
import type { Scene } from './Scene';
import { SelectionController } from './SelectionController';
import { deleteSelection, selectSimilar } from './selectionActions';

vi.mock('@stabilora/arcora', () => {
  class Node {
    constructor(public readonly id: string) {}
  }
  class Element {
    constructor(public readonly id: string) {}
  }
  class RemoveNodeOperation {
    constructor(public readonly id: string) {}
  }
  class RemoveElementOperation {
    constructor(public readonly id: string) {}
  }
  class Transaction {
    readonly commands: unknown[] = [];
    constructor(public readonly name: string) {}
    addCommand(command: unknown): void {
      this.commands.push(command);
    }
  }
  return {
    Node,
    Element,
    RemoveNodeOperation,
    RemoveElementOperation,
    Transaction,
  };
});

const MockNode = Node as unknown as new (id: string) => Node;
const MockElement = Element as unknown as new (id: string) => Element;

function setup() {
  const node0 = new MockNode('node0');
  const node1 = new MockNode('node1');
  const node2 = new MockNode('node2');
  const connected = new MockElement('connected');
  const unrelated = new MockElement('unrelated');
  const selection = new SelectionController();
  const commits: Transaction[] = [];
  const scene = {
    model: {
      nodes: new Map([
        [node0.id, node0],
        [node1.id, node1],
        [node2.id, node2],
      ]),
      elements: new Map([
        [connected.id, connected],
        [unrelated.id, unrelated],
      ]),
    },
    repository: {
      commit(transaction: Transaction) {
        commits.push(transaction);
      },
    },
    selection,
  } as unknown as Scene;
  return {
    node0,
    node1,
    node2,
    connected,
    unrelated,
    selection,
    commits,
    scene,
  };
}

describe('deleteSelection', () => {
  it('deletes mixed selections in one transaction', () => {
    const { node0, connected, unrelated, selection, commits, scene } = setup();
    selection.replaceSelection([node0, connected, unrelated]);

    deleteSelection(scene);

    expect(commits).toHaveLength(1);
    const transaction = commits[0] as unknown as {
      name: string;
      commands: unknown[];
    };
    expect(transaction.name).toBe('Delete');
    expect(
      transaction.commands.map((command) => (command as { id: string }).id)
    ).toEqual([node0.id, connected.id, unrelated.id]);
    expect(transaction.commands[0]).toBeInstanceOf(RemoveNodeOperation);
    expect(transaction.commands[1]).toBeInstanceOf(RemoveElementOperation);
    expect(transaction.commands[2]).toBeInstanceOf(RemoveElementOperation);
  });

  it('does nothing without selected entities', () => {
    const { commits, scene } = setup();

    deleteSelection(scene);

    expect(commits).toHaveLength(0);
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

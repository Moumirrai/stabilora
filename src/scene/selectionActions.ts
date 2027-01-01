import {
  Element,
  ElementLoad,
  NodalLoad,
  Node,
  RemoveElementOperation,
  RemoveLoadOperation,
  RemoveNodeOperation,
  Transaction,
} from '@stabilora/arcora';
import type { Scene } from './Scene';

export function deleteSelection(scene: Scene): void {
  const transaction = new Transaction('Delete');
  let count = 0;
  for (const entity of scene.selection.selected.values()) {
    if (entity instanceof Node && scene.model.nodes.get(entity.id) === entity) {
      transaction.addCommand(new RemoveNodeOperation(entity.id));
      count++;
    } else if (
      entity instanceof Element &&
      scene.model.elements.get(entity.id) === entity
    ) {
      transaction.addCommand(new RemoveElementOperation(entity.id));
      count++;
    } else if (
      (entity instanceof NodalLoad || entity instanceof ElementLoad) &&
      scene.model.loads.get(entity.id) === entity
    ) {
      transaction.addCommand(new RemoveLoadOperation(entity.id));
      count++;
    }
  }
  if (count > 0) scene.repository.commit(transaction);
}

export function selectSimilar(scene: Scene): void {
  const selected = [...scene.selection.selected.values()];
  if (selected.length !== 1) return;
  const entity = selected[0]!;

  if (entity instanceof Node && scene.model.nodes.get(entity.id) === entity) {
    scene.selection.replaceSelection([...scene.model.nodes.values()]);
  } else if (
    entity instanceof Element &&
    scene.model.elements.get(entity.id) === entity
  ) {
    scene.selection.replaceSelection([...scene.model.elements.values()]);
  }
}

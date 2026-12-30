import {
  AddLoadCaseOperation,
  LoadCaseType,
  Transaction,
} from '@stabilora/arcora';
import type { Scene } from './Scene';
import { nextLoadCaseName } from './loadCaseNaming';

export function addLoadCase(scene: Scene): string {
  const operation = new AddLoadCaseOperation({
    name: nextLoadCaseName(
      [...scene.model.loadCases.values()].map((loadCase) => loadCase.name)
    ),
    type: LoadCaseType.Live,
    selfWeight: false,
  });
  const transaction = new Transaction('Add load case');
  transaction.addCommand(operation);
  scene.repository.commit(transaction);
  scene.setActiveLoadCase(operation.id);
  return operation.id;
}

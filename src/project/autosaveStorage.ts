import type { Project } from './project';
import { AUTOSAVE_STORE, openProjectDatabase } from './database';

export interface AutosaveStorage {
  load(): Promise<unknown | null>;
  save(project: Project): Promise<void>;
  clear(): Promise<void>;
}

const CURRENT_PROJECT_KEY = 'current-project';

async function load(): Promise<unknown | null> {
  const database = await openProjectDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(AUTOSAVE_STORE, 'readonly');
    const request = transaction
      .objectStore(AUTOSAVE_STORE)
      .get(CURRENT_PROJECT_KEY);

    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
  });
}

async function write(
  action: (store: IDBObjectStore) => IDBRequest
): Promise<void> {
  const database = await openProjectDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(AUTOSAVE_STORE, 'readwrite');
    action(transaction.objectStore(AUTOSAVE_STORE));

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export const indexedDBAutosaveStorage: AutosaveStorage = {
  load,
  save(project) {
    return write((store) => store.put(project, CURRENT_PROJECT_KEY));
  },
  clear() {
    return write((store) => store.delete(CURRENT_PROJECT_KEY));
  },
};

import { openProjectDatabase, PROJECT_FILE_STORE } from './database';

export interface ProjectFileHandleStorage {
  load(projectId: string): Promise<FileSystemFileHandle | null>;
  save(projectId: string, handle: FileSystemFileHandle): Promise<void>;
  delete(projectId: string): Promise<void>;
}

function readRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function write(action: (store: IDBObjectStore) => void): Promise<void> {
  const database = await openProjectDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(PROJECT_FILE_STORE, 'readwrite');
    const store = transaction.objectStore(PROJECT_FILE_STORE);

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);

    try {
      action(store);
    } catch (error) {
      try {
        transaction.abort();
      } catch {
        // The transaction may already be inactive.
      }
      reject(error);
    }
  });
}

export const indexedDBProjectFileStorage: ProjectFileHandleStorage = {
  async load(projectId) {
    const database = await openProjectDatabase();
    const transaction = database.transaction(PROJECT_FILE_STORE, 'readonly');
    const request = transaction.objectStore(PROJECT_FILE_STORE).get(projectId);
    const handle = await readRequest(request);
    return (handle as FileSystemFileHandle | undefined) ?? null;
  },
  save(projectId, handle) {
    return write((store) => {
      store.put(handle, projectId);
    });
  },
  delete(projectId) {
    return write((store) => {
      store.delete(projectId);
    });
  },
};

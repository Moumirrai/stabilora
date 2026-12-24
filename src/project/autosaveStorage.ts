import type { Project } from './project';

export interface AutosaveStorage {
  load(): Promise<unknown | null>;
  save(project: Project): Promise<void>;
  clear(): Promise<void>;
}

const DATABASE_NAME = 'stabilora';
const DATABASE_VERSION = 1;
const STORE_NAME = 'autosave';
const CURRENT_PROJECT_KEY = 'current-project';

let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (!databasePromise) {
    databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME);
        }
      };

      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = undefined;
        };
        resolve(database);
      };

      request.onerror = () => {
        databasePromise = undefined;
        reject(request.error);
      };
    });
  }

  return databasePromise;
}

async function load(): Promise<unknown | null> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const request = transaction
      .objectStore(STORE_NAME)
      .get(CURRENT_PROJECT_KEY);

    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
  });
}

async function write(
  action: (store: IDBObjectStore) => IDBRequest
): Promise<void> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    action(transaction.objectStore(STORE_NAME));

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

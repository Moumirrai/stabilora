const DATABASE_NAME = 'stabilora';
const DATABASE_VERSION = 2;

export const AUTOSAVE_STORE = 'autosave';
export const PROJECT_FILE_STORE = 'project-files';

let databasePromise: Promise<IDBDatabase> | undefined;

export function openProjectDatabase(): Promise<IDBDatabase> {
  if (!databasePromise) {
    databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(AUTOSAVE_STORE)) {
          database.createObjectStore(AUTOSAVE_STORE);
        }
        if (!database.objectStoreNames.contains(PROJECT_FILE_STORE)) {
          database.createObjectStore(PROJECT_FILE_STORE);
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

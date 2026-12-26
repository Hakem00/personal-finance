
import {
  DATABASE_NAME,
  DATABASE_VERSION,
  STORE_SCHEMA,
  type StoreName,
} from './schema';

let databasePromise: Promise<IDBDatabase> | null = null;

function createDatabaseSchema(
  database: IDBDatabase,
  transaction: IDBTransaction
): void {
  const storeNames = Object.keys(STORE_SCHEMA) as StoreName[];

  for (const storeName of storeNames) {
    const definition = STORE_SCHEMA[storeName];

    let objectStore: IDBObjectStore;

    if (!database.objectStoreNames.contains(storeName)) {
      objectStore = database.createObjectStore(storeName, {
        keyPath: definition.keyPath,
        autoIncrement: definition.autoIncrement ?? false,
      });
    } else {
      objectStore = transaction.objectStore(storeName);

      if (objectStore.keyPath !== definition.keyPath) {
        throw new Error(
          `IndexedDB keyPath mismatch in store: ${storeName}`
        );
      }
    }

    for (const index of definition.indexes ?? []) {
      if (!objectStore.indexNames.contains(index.name)) {
        objectStore.createIndex(
          index.name,
          index.keyPath,
          {
            unique: index.unique ?? false,
          }
        );
      }
    }
  }
}

export function initializeDatabase(): Promise<IDBDatabase> {
  if (databasePromise) {
    return databasePromise;
  }

  if (typeof indexedDB === 'undefined') {
    return Promise.reject(
      new Error('IndexedDB is not available in this browser.')
    );
  }

  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(
      DATABASE_NAME,
      DATABASE_VERSION
    );

    let upgradeError: unknown;

    request.onupgradeneeded = () => {
      try {
        const database = request.result;
        const transaction = request.transaction;

        if (!transaction) {
          throw new Error(
            'IndexedDB upgrade transaction is unavailable.'
          );
        }

        createDatabaseSchema(database, transaction);
      } catch (error) {
        upgradeError = error;
        request.transaction?.abort();
      }
    };

    request.onsuccess = () => {
      const database = request.result;

      database.onversionchange = () => {
        database.close();
        databasePromise = null;
      };

      resolve(database);
    };

    request.onerror = () => {
      reject(
        upgradeError instanceof Error
          ? upgradeError
          : request.error ?? new Error('Unable to open IndexedDB.')
      );
    };

    request.onblocked = () => {
      reject(
        new Error(
          'Database upgrade is blocked by another open connection.'
        )
      );
    };
  });

  databasePromise.catch(() => {
    databasePromise = null;
  });

  return databasePromise;
}

export async function getDatabase(): Promise<IDBDatabase> {
  return initializeDatabase();
}

export async function closeDatabase(): Promise<void> {
  if (!databasePromise) {
    return;
  }

  const database = await databasePromise;

  database.close();
  databasePromise = null;
}

export type Database = IDBDatabase;

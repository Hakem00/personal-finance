
import { getDatabase } from './index';
import type { StoreName } from './schema';

export type TransactionMode = 'readonly' | 'readwrite';

/**
 * Execute one IndexedDB request and wait until its transaction completes.
 */
function executeRequest<T>(
  storeName: StoreName,
  mode: TransactionMode,
  createRequest: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return getDatabase().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        let transaction: IDBTransaction;
        let request: IDBRequest<T>;
        let result: T;

        try {
          transaction = database.transaction(storeName, mode);

          request = createRequest(
            transaction.objectStore(storeName)
          );

          request.onsuccess = () => {
            result = request.result;
          };

          transaction.oncomplete = () => {
            resolve(result);
          };

          transaction.onabort = () => {
            reject(
              transaction.error ??
                request.error ??
                new Error('IndexedDB transaction was aborted.')
            );
          };
        } catch (error) {
          reject(error);
        }
      })
  );
}

/**
 * Get one record by its primary key.
 */
export function getRecord<T>(
  storeName: StoreName,
  key: IDBValidKey
): Promise<T | undefined> {
  return executeRequest<T | undefined>(
    storeName,
    'readonly',
    (store) => store.get(key)
  );
}

/**
 * Get all records from one store.
 */
export function getAllRecords<T>(
  storeName: StoreName
): Promise<T[]> {
  return executeRequest<T[]>(
    storeName,
    'readonly',
    (store) => store.getAll()
  );
}

/**
 * Add a new record.
 * The record must not already have a conflicting primary key.
 */
export function addRecord<T extends object>(
  storeName: StoreName,
  record: T
): Promise<IDBValidKey> {
  return executeRequest<IDBValidKey>(
    storeName,
    'readwrite',
    (store) => store.add(record)
  );
}

/**
 * Insert or replace a record by its primary key.
 */
export function putRecord<T extends object>(
  storeName: StoreName,
  record: T
): Promise<IDBValidKey> {
  return executeRequest<IDBValidKey>(
    storeName,
    'readwrite',
    (store) => store.put(record)
  );
}

/**
 * Delete one record by its primary key.
 */
export function deleteRecord(
  storeName: StoreName,
  key: IDBValidKey
): Promise<undefined> {
  return executeRequest<undefined>(
    storeName,
    'readwrite',
    (store) => store.delete(key)
  );
}

/**
 * Count records in one store.
 */
export function countRecords(
  storeName: StoreName
): Promise<number> {
  return executeRequest<number>(
    storeName,
    'readonly',
    (store) => store.count()
  );
}

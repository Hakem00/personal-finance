
import { getDatabase } from './index';
import type { StoreName } from './schema';

export type DatabaseTransactionMode = 'readonly' | 'readwrite';

/**
 * Run operations across multiple IndexedDB stores
 * in one atomic transaction.
 *
 * The setup callback must schedule IndexedDB requests
 * synchronously or from IndexedDB request event handlers.
 * Do not use unrelated async operations inside setup.
 */
export function runDatabaseTransaction<T>(
  storeNames: StoreName[],
  mode: DatabaseTransactionMode,
  setup: (
    transaction: IDBTransaction,
    setResult: (value: T) => void
  ) => void
): Promise<T> {
  return getDatabase().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        let result: T | undefined;
        let hasResult = false;
        let settled = false;

        const fail = (error: unknown) => {
          if (settled) return;
          settled = true;
          reject(error);
        };

        let transaction: IDBTransaction | undefined;

        try {
          transaction = database.transaction(storeNames, mode);

const activeTransaction = transaction;

activeTransaction.oncomplete = () => {
  if (settled) return;

  if (!hasResult) {
    fail(
      new Error(
        'Transaction completed without setting a result.'
      )
    );
    return;
  }

  settled = true;
  resolve(result as T);
};

activeTransaction.onabort = () => {
  fail(
    activeTransaction.error ??
      new Error('IndexedDB transaction was aborted.')
  );
};

activeTransaction.onerror = () => {
  fail(
    activeTransaction.error ??
      new Error('IndexedDB transaction failed.')
  );
};

setup(activeTransaction, (value) => {
  result = value;
  hasResult = true;
});
        } catch (error) {
          try {
            transaction?.abort();
          } catch {
            // The transaction may already be inactive.
          }

          fail(error);
        }
      })
  );
}

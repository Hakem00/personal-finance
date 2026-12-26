
import {
  getAllTransactions,
  getTransactionsByType,
  getTransactionById,
  createTransaction,
  updateTransaction,
  deleteTransaction,
} from '../db/repositories/transactions';

import type {
  Transaction,
  TransactionType,
  CreateTransactionInput,
  UpdateTransactionInput,
} from '../db/repositories/transactions';

/**
 * Transaction summary
 * All amounts are stored in satang.
 */
export interface TransactionSummary {
  totalIncome: number;
  totalExpenses: number;
  netRemaining: number;
  incomeCount: number;
  expenseCount: number;
  totalCount: number;
}

/**
 * Get all transactions, sorted by occurredAt descending.
 */
export async function getTransactions(): Promise<Transaction[]> {
  return getAllTransactions();
}

/**
 * Get transactions by type.
 */
export async function getIncomeTransactions(): Promise<Transaction[]> {
  return getTransactionsByType('income');
}

export async function getExpenseTransactions(): Promise<Transaction[]> {
  return getTransactionsByType('expense');
}

/**
 * Get one transaction.
 */
export async function getTransaction(
  id: number
): Promise<Transaction | null> {
  return getTransactionById(id);
}

/**
 * Create a transaction.
 */
export async function addTransaction(
  input: CreateTransactionInput
): Promise<Transaction> {
  return createTransaction(input);
}

/**
 * Update a transaction.
 */
export async function editTransaction(
  id: number,
  input: UpdateTransactionInput
): Promise<Transaction> {
  return updateTransaction(id, input);
}

/**
 * Delete a transaction.
 */
export async function removeTransaction(id: number): Promise<void> {
  return deleteTransaction(id);
}

/**
 * Calculate all-time income, expenses and net remaining.
 *
 * Formula:
 * totalIncome = sum of income transactions
 * totalExpenses = sum of expense transactions
 * netRemaining = totalIncome - totalExpenses
 *
 * Amounts remain in satang.
 */
export async function getTransactionSummary(): Promise<TransactionSummary> {
  const transactions = await getAllTransactions();

  let totalIncome = 0;
  let totalExpenses = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const transaction of transactions) {
    if (transaction.type === 'income') {
      totalIncome += transaction.amount;
      incomeCount += 1;
    } else if (transaction.type === 'expense') {
      totalExpenses += transaction.amount;
      expenseCount += 1;
    }
  }

  return {
    totalIncome,
    totalExpenses,
    netRemaining: totalIncome - totalExpenses,
    incomeCount,
    expenseCount,
    totalCount: transactions.length,
  };
}

/**
 * Get summary for one transaction type.
 */
export async function getTransactionTotal(
  type: TransactionType
): Promise<number> {
  const transactions = await getTransactionsByType(type);

  return transactions.reduce(
    (total, transaction) => total + transaction.amount,
    0
  );
}

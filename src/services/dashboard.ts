
import { getTransactionSummary } from './transactions';
import { getLiabilitiesWithSummary } from './liabilities';
import { getInvestmentsWithSummary } from './investments';
import { getSavingsGoalsWithSummary } from './savings';
import { getEmergencyFundWithSummary } from './emergency-fund';

export interface DashboardSummary {
  totalIncome: number;
  totalExpenses: number;
  netRemaining: number;
  remainingLiabilities: number;
  currentInvestmentValue: number;
  accumulatedSavings: number;
  emergencyFundBalance: number;
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const [
    transactionSummary,
    liabilities,
    investments,
    savingsGoals,
    emergencyFund,
  ] = await Promise.all([
    getTransactionSummary(),
    getLiabilitiesWithSummary(),
    getInvestmentsWithSummary(),
    getSavingsGoalsWithSummary(),
    getEmergencyFundWithSummary(),
  ]);

  const remainingLiabilities = liabilities
    .filter((item) => (item.direction ?? 'owed_by_me') !== 'owed_to_me')
    .reduce((total, item) => total + item.remainingAmount, 0);

  const currentInvestmentValue = investments.reduce(
    (total, item) => total + item.summary.currentValue,
    0
  );

  const accumulatedSavings = savingsGoals.reduce(
    (total, item) => total + item.summary.totalSaved,
    0
  );

  return {
    totalIncome: transactionSummary.totalIncome,
    totalExpenses: transactionSummary.totalExpenses,
    netRemaining: transactionSummary.netRemaining,
    remainingLiabilities,
    currentInvestmentValue,
    accumulatedSavings,
    emergencyFundBalance: emergencyFund?.summary.currentBalance ?? 0,
  };
}

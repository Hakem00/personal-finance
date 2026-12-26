
import {
  getAllInvestments,
  getInvestmentById,
  createInvestment,
  updateInvestment,
  deleteInvestment,
} from '../db/repositories/investments';

import {
  getInvestmentContributions,
  createInvestmentContribution,
  updateInvestmentContribution,
  deleteInvestmentContribution,
} from '../db/repositories/investment-contributions';

import {
  getInvestmentBusinessRounds,
  createInvestmentBusinessRound,
  updateInvestmentBusinessRound,
  deleteInvestmentBusinessRound,
} from '../db/repositories/investment-business-rounds';

import type {
  Investment,
  CreateInvestmentInput,
  UpdateInvestmentInput,
} from '../db/repositories/investments';

import type {
  InvestmentContribution,
  CreateInvestmentContributionInput,
  UpdateInvestmentContributionInput,
} from '../db/repositories/investment-contributions';

import type {
  InvestmentBusinessRound,
  CreateInvestmentBusinessRoundInput,
  UpdateInvestmentBusinessRoundInput,
} from '../db/repositories/investment-business-rounds';

export interface InvestmentSummary {
  investmentId: number;
  investmentType: Investment['type'];
  totalInvested: number;
  totalReturned: number;
  totalExpenses: number;
  outstanding: number;
  currentValue: number;
  profitLoss: number;
  returnPercentage: number;
}

export interface InvestmentWithSummary extends Investment {
  summary: InvestmentSummary;
}

/**
 * Investment CRUD
 */
export async function getInvestments(): Promise<Investment[]> {
  return getAllInvestments();
}

export async function getInvestment(
  id: number
): Promise<Investment | null> {
  return getInvestmentById(id);
}

export async function addInvestment(
  input: CreateInvestmentInput
): Promise<Investment> {
  return createInvestment(input);
}

export async function editInvestment(
  id: number,
  input: UpdateInvestmentInput
): Promise<Investment> {
  return updateInvestment(id, input);
}

export async function removeInvestment(id: number): Promise<void> {
  return deleteInvestment(id);
}

/**
 * Investment contribution CRUD
 */
export async function getInvestmentContributionHistory(
  investmentId: number
): Promise<InvestmentContribution[]> {
  return getInvestmentContributions(investmentId);
}

export async function addInvestmentContribution(
  input: CreateInvestmentContributionInput
): Promise<InvestmentContribution> {
  return createInvestmentContribution(input);
}

export async function editInvestmentContribution(
  id: number,
  input: UpdateInvestmentContributionInput
): Promise<InvestmentContribution> {
  return updateInvestmentContribution(id, input);
}

export async function removeInvestmentContribution(
  id: number
): Promise<void> {
  return deleteInvestmentContribution(id);
}

/**
 * Business round CRUD
 */
export async function getInvestmentBusinessRoundHistory(
  investmentId: number
): Promise<InvestmentBusinessRound[]> {
  return getInvestmentBusinessRounds(investmentId);
}

export async function addInvestmentBusinessRound(
  input: CreateInvestmentBusinessRoundInput
): Promise<number> {
  return createInvestmentBusinessRound(input);
}

export async function editInvestmentBusinessRound(
  id: number,
  input: UpdateInvestmentBusinessRoundInput
): Promise<boolean> {
  return updateInvestmentBusinessRound(id, input);
}

export async function removeInvestmentBusinessRound(
  id: number
): Promise<boolean> {
  return deleteInvestmentBusinessRound(id);
}

/**
 * Calculate investment summary.
 *
 * Business:
 * totalInvested = sum(costAmount)
 * totalReturned = sum(revenueAmount)
 * totalExpenses = sum(otherExpenses)
 * currentValue = totalReturned
 * outstanding = 0
 * profitLoss = totalReturned - totalInvested - totalExpenses
 *
 * Non-business:
 * totalInvested = sum(amount)
 * totalReturned = sum(saleAmount ?? 0)
 * totalExpenses = sum(otherExpenses ?? 0)
 * outstanding = sum(amount where saleAmount is null)
 * currentValue = outstanding + totalReturned
 * profitLoss = currentValue - totalInvested - totalExpenses
 *
 * All monetary values are in satang.
 */
export async function getInvestmentSummary(
  investmentId: number
): Promise<InvestmentSummary> {
  const investment = await getInvestmentById(investmentId);

  if (!investment) {
    throw new Error('ไม่พบรายการลงทุน');
  }

  let totalInvested = 0;
  let totalReturned = 0;
  let totalExpenses = 0;
  let outstanding = 0;
  let currentValue = 0;

  if (investment.type === 'business') {
    const rounds = await getInvestmentBusinessRounds(investmentId);

    for (const round of rounds) {
      totalInvested += round.costAmount;
      totalReturned += round.revenueAmount;
      totalExpenses += round.otherExpenses ?? 0;
    }

    currentValue = totalReturned;
    outstanding = 0;
  } else {
    const contributions =
      await getInvestmentContributions(investmentId);

    for (const contribution of contributions) {
      totalInvested += contribution.amount;
      totalReturned += contribution.saleAmount ?? 0;
      totalExpenses += contribution.otherExpenses ?? 0;

      if (contribution.saleAmount === null) {
        outstanding += contribution.amount;
      }
    }

    currentValue = outstanding + totalReturned;
  }

  const profitLoss =
    currentValue - totalInvested - totalExpenses;

  const returnPercentage =
    totalInvested > 0
      ? (profitLoss / totalInvested) * 100
      : 0;

  return {
    investmentId,
    investmentType: investment.type,
    totalInvested,
    totalReturned,
    totalExpenses,
    outstanding,
    currentValue,
    profitLoss,
    returnPercentage,
  };
}

/**
 * Get all investments with calculated summaries.
 */
export async function getInvestmentsWithSummary(): Promise<
  InvestmentWithSummary[]
> {
  const investments = await getAllInvestments();

  return Promise.all(
    investments.map(async (investment) => {
      const summary = await getInvestmentSummary(investment.id!);

      return {
        ...investment,
        summary,
      };
    })
  );
}

/**
 * Calculate total current investment value.
 */
export async function getTotalInvestmentValue(): Promise<number> {
  const investments = await getInvestmentsWithSummary();

  return investments.reduce(
    (total, investment) =>
      total + investment.summary.currentValue,
    0
  );
}

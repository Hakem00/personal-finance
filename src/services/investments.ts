
import {
  getAllInvestments,
  getInvestmentById,
  createInvestment,
  updateInvestment,
  deleteInvestment,
} from '../db/repositories/investments';

import {
  detectLendingInterestMode,
  getInvestmentTypeConfig,
} from '../constants/investment-types';

import {
  getInvestmentContributions,
  createInvestmentContribution,
  updateInvestmentContribution,
  deleteInvestmentContribution,
} from '../db/repositories/investment-contributions';

import {
  getInvestmentBusinessRounds,
  getInvestmentBusinessRoundById,
  createInvestmentBusinessRound,
  updateInvestmentBusinessRound,
  deleteInvestmentBusinessRound,
} from '../db/repositories/investment-business-rounds';

import {
  hasLinkedTransaction,
  removeLinkedTransactions,
  removeLinkedTransactionsByIds,
  upsertLinkedTransaction,
} from './transaction-links';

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

export interface InvestmentSyncOptions {
  syncToTransactions?: boolean;
}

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

async function syncInvestmentContributionTx(
  contribution: InvestmentContribution,
): Promise<void> {
  if (contribution.id == null) return;
  const investment = await getInvestmentById(contribution.investmentId);
  if (!investment) return;

  const cfg = getInvestmentTypeConfig(investment.type);
  const entryType = contribution.entryType ?? 'principal';
  const route = `/investment/${contribution.investmentId}`;

  if (entryType === 'repayment') {
    await removeLinkedTransactions(
      'investment_contribution',
      contribution.id,
      'invest',
    );
    await removeLinkedTransactions(
      'investment_contribution',
      contribution.id,
      'expense',
    );
    await upsertLinkedTransaction({
      sourceType: 'investment_contribution',
      sourceId: contribution.id,
      sourceSubKey: 'return',
      sourceRoute: route,
      type: 'income',
      categoryName: 'การลงทุน',
      amount: contribution.saleAmount ?? 0,
      description: `ไถ่ถอน/ผ่อนรับจำนำ: ${investment.name}`,
      note: contribution.note,
      occurredAt: contribution.investedAt,
    });
    return;
  }

  if (entryType === 'income') {
    await removeLinkedTransactions(
      'investment_contribution',
      contribution.id,
      'invest',
    );
    await removeLinkedTransactions(
      'investment_contribution',
      contribution.id,
      'expense',
    );
    await upsertLinkedTransaction({
      sourceType: 'investment_contribution',
      sourceId: contribution.id,
      sourceSubKey: 'return',
      sourceRoute: route,
      type: 'income',
      categoryName: 'การลงทุน',
      amount: contribution.saleAmount ?? 0,
      description: `${cfg.incomeBadgeLabel || 'ผลตอบแทน'}: ${investment.name}`,
      note: contribution.note,
      occurredAt: contribution.investedAt,
    });
    return;
  }

  if (entryType === 'expense') {
    await removeLinkedTransactions(
      'investment_contribution',
      contribution.id,
      'invest',
    );
    await removeLinkedTransactions(
      'investment_contribution',
      contribution.id,
      'return',
    );
    await upsertLinkedTransaction({
      sourceType: 'investment_contribution',
      sourceId: contribution.id,
      sourceSubKey: 'expense',
      sourceRoute: route,
      type: 'expense',
      categoryName: 'การลงทุน',
      amount: contribution.otherExpenses ?? 0,
      description: `${cfg.expenseBadgeLabel || 'ค่าใช้จ่ายลงทุน'}: ${investment.name}`,
      note: contribution.note,
      occurredAt: contribution.investedAt,
    });
    return;
  }

  // Principal contribution
  await removeLinkedTransactions(
    'investment_contribution',
    contribution.id,
    'expense',
  );

  const outflowAmount =
    investment.type === 'pawn'
      ? contribution.amount
      : contribution.amount + (contribution.otherExpenses ?? 0);

  await upsertLinkedTransaction({
    sourceType: 'investment_contribution',
    sourceId: contribution.id,
    sourceSubKey: 'invest',
    sourceRoute: route,
    type: 'expense',
    categoryName: 'การลงทุน',
    amount: outflowAmount,
    description:
      investment.type === 'pawn'
        ? `รับจำนำ: ${investment.name}`
        : `ลงทุน (${cfg.label}): ${investment.name}`,
    note: contribution.note,
    occurredAt: contribution.investedAt,
  });

  if (contribution.saleAmount != null && contribution.saleAmount > 0) {
    await upsertLinkedTransaction({
      sourceType: 'investment_contribution',
      sourceId: contribution.id,
      sourceSubKey: 'return',
      sourceRoute: route,
      type: 'income',
      categoryName: 'การลงทุน',
      amount: contribution.saleAmount,
      description: `ขาย/รับคืน (${cfg.label}): ${investment.name}`,
      note: contribution.note,
      occurredAt: contribution.investedAt,
    });
  } else {
    await removeLinkedTransactions(
      'investment_contribution',
      contribution.id,
      'return',
    );
  }
}

async function syncBusinessRoundTx(
  round: InvestmentBusinessRound,
): Promise<void> {
  if (round.id == null) return;
  const investment = await getInvestmentById(round.investmentId);
  if (!investment) return;

  const route = `/investment/${round.investmentId}`;
  const roundSuffix = round.roundName ? ` (${round.roundName})` : '';
  const totalCost = round.costAmount + (round.otherExpenses ?? 0);

  if (totalCost > 0) {
    await upsertLinkedTransaction({
      sourceType: 'investment_business_round',
      sourceId: round.id,
      sourceSubKey: 'cost',
      sourceRoute: route,
      type: 'expense',
      categoryName: 'การลงทุน',
      amount: totalCost,
      description: `ต้นทุนธุรกิจ: ${investment.name}${roundSuffix}`,
      note: round.note,
      occurredAt: round.occurredAt,
    });
  } else {
    await removeLinkedTransactions(
      'investment_business_round',
      round.id,
      'cost',
    );
  }

  if (round.revenueAmount > 0) {
    await upsertLinkedTransaction({
      sourceType: 'investment_business_round',
      sourceId: round.id,
      sourceSubKey: 'revenue',
      sourceRoute: route,
      type: 'income',
      categoryName: 'การลงทุน',
      amount: round.revenueAmount,
      description: `รายรับธุรกิจ: ${investment.name}${roundSuffix}`,
      note: round.note,
      occurredAt: round.occurredAt,
    });
  } else {
    await removeLinkedTransactions(
      'investment_business_round',
      round.id,
      'revenue',
    );
  }
}

export async function editInvestment(
  id: number,
  input: UpdateInvestmentInput,
): Promise<Investment> {
  const existing = await getInvestmentById(id);
  const updated = await updateInvestment(id, input);

  if (
    existing &&
    (existing.name !== updated.name || existing.type !== updated.type)
  ) {
    if (updated.type === 'business') {
      const rounds = await getInvestmentBusinessRounds(id);
      for (const round of rounds) {
        if (
          round.id != null &&
          (await hasLinkedTransaction('investment_business_round', round.id))
        ) {
          await syncBusinessRoundTx(round);
        }
      }
    } else {
      const contributions = await getInvestmentContributions(id);
      for (const c of contributions) {
        if (
          c.id != null &&
          (await hasLinkedTransaction('investment_contribution', c.id))
        ) {
          await syncInvestmentContributionTx(c);
        }
      }
    }
  }

  return updated;
}

export async function removeInvestment(id: number): Promise<void> {
  const [contributions, rounds] = await Promise.all([
    getInvestmentContributions(id),
    getInvestmentBusinessRounds(id),
  ]);

  const contribIds = contributions
    .map((c) => c.id)
    .filter((cid): cid is number => cid != null);
  const roundIds = rounds
    .map((r) => r.id)
    .filter((rid): rid is number => rid != null);

  await deleteInvestment(id);
  await removeLinkedTransactionsByIds('investment_contribution', contribIds);
  await removeLinkedTransactionsByIds('investment_business_round', roundIds);
}

/**
 * Investment contribution CRUD
 */
export async function getInvestmentContributionHistory(
  investmentId: number,
): Promise<InvestmentContribution[]> {
  return getInvestmentContributions(investmentId);
}

export async function addInvestmentContribution(
  input: CreateInvestmentContributionInput,
  options?: InvestmentSyncOptions,
): Promise<InvestmentContribution> {
  const created = await createInvestmentContribution(input);

  if (options?.syncToTransactions !== false && created.id != null) {
    await syncInvestmentContributionTx(created);
  }

  return created;
}

export async function editInvestmentContribution(
  id: number,
  input: UpdateInvestmentContributionInput,
  options?: InvestmentSyncOptions,
): Promise<InvestmentContribution> {
  const updated = await updateInvestmentContribution(id, input);

  if (options?.syncToTransactions === false) {
    await removeLinkedTransactions('investment_contribution', id);
  } else if (
    options?.syncToTransactions === true ||
    (await hasLinkedTransaction('investment_contribution', id))
  ) {
    await syncInvestmentContributionTx(updated);
  }

  return updated;
}

export async function removeInvestmentContribution(id: number): Promise<void> {
  await deleteInvestmentContribution(id);
  await removeLinkedTransactions('investment_contribution', id);
}

/**
 * Business round CRUD
 */
export async function getInvestmentBusinessRoundHistory(
  investmentId: number,
): Promise<InvestmentBusinessRound[]> {
  return getInvestmentBusinessRounds(investmentId);
}

export async function addInvestmentBusinessRound(
  input: CreateInvestmentBusinessRoundInput,
  options?: InvestmentSyncOptions,
): Promise<number> {
  const createdId = await createInvestmentBusinessRound(input);

  if (options?.syncToTransactions !== false) {
    const createdRound = await getInvestmentBusinessRoundById(createdId);
    if (createdRound) {
      await syncBusinessRoundTx(createdRound);
    }
  }

  return createdId;
}

export async function editInvestmentBusinessRound(
  id: number,
  input: UpdateInvestmentBusinessRoundInput,
  options?: InvestmentSyncOptions,
): Promise<boolean> {
  const ok = await updateInvestmentBusinessRound(id, input);

  if (ok) {
    if (options?.syncToTransactions === false) {
      await removeLinkedTransactions('investment_business_round', id);
    } else if (
      options?.syncToTransactions === true ||
      (await hasLinkedTransaction('investment_business_round', id))
    ) {
      const updatedRound = await getInvestmentBusinessRoundById(id);
      if (updatedRound) {
        await syncBusinessRoundTx(updatedRound);
      }
    }
  }

  return ok;
}

export async function removeInvestmentBusinessRound(
  id: number,
): Promise<boolean> {
  const ok = await deleteInvestmentBusinessRound(id);
  if (ok) {
    await removeLinkedTransactions('investment_business_round', id);
  }
  return ok;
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
  } else if (investment.type === 'pawn') {
    const contributions =
      await getInvestmentContributions(investmentId);

    for (const contribution of contributions) {
      const entryType = contribution.entryType ?? 'principal';

      if (entryType === 'repayment' || entryType === 'income') {
        totalReturned += contribution.saleAmount ?? 0;
        totalExpenses += contribution.otherExpenses ?? 0;
      } else if (entryType === 'expense') {
        totalExpenses += contribution.otherExpenses ?? 0;
      } else {
        totalInvested += contribution.amount;
        totalReturned += contribution.saleAmount ?? 0;
        totalExpenses += contribution.otherExpenses ?? 0;
      }
    }

    const mode = detectLendingInterestMode(
      investment.interestMethod,
      investment.interestRate,
    );

    let pawnExpectedTotal = totalInvested + totalExpenses;
    if (
      mode === 'fixed_amount' &&
      typeof investment.interestRate === 'number' &&
      Number.isFinite(investment.interestRate) &&
      investment.interestRate > 0
    ) {
      const fixedSatang = Math.round(investment.interestRate * 100);
      pawnExpectedTotal =
        Math.max(totalInvested, fixedSatang) + totalExpenses;
    } else if (
      mode === 'percent' &&
      typeof investment.interestRate === 'number' &&
      Number.isFinite(investment.interestRate) &&
      investment.interestRate > 0
    ) {
      const interestSatang = Math.round(
        (totalInvested * investment.interestRate) / 100,
      );
      pawnExpectedTotal = totalInvested + interestSatang + totalExpenses;
    }

    outstanding = Math.max(0, pawnExpectedTotal - totalReturned);
    currentValue = outstanding + totalReturned;
  } else {
    const contributions =
      await getInvestmentContributions(investmentId);

    let openPrincipal = 0;
    let installmentRepaid = 0;

    for (const contribution of contributions) {
      const entryType = contribution.entryType ?? 'principal';

      if (entryType === 'repayment') {
        const repaid = contribution.saleAmount ?? 0;
        totalReturned += repaid;
        installmentRepaid += repaid;
        totalExpenses += contribution.otherExpenses ?? 0;
      } else if (entryType === 'income') {
        totalReturned += contribution.saleAmount ?? 0;
        totalExpenses += contribution.otherExpenses ?? 0;
      } else if (entryType === 'expense') {
        totalExpenses += contribution.otherExpenses ?? 0;
      } else {
        totalInvested += contribution.amount;
        totalReturned += contribution.saleAmount ?? 0;
        totalExpenses += contribution.otherExpenses ?? 0;

        if (contribution.saleAmount === null) {
          openPrincipal += contribution.amount;
        }
      }
    }

    outstanding = Math.max(0, openPrincipal - installmentRepaid);
    currentValue = outstanding + totalReturned;
  }

  const profitLoss =
    investment.type === 'pawn'
      ? currentValue - totalInvested
      : currentValue - totalInvested - totalExpenses;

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

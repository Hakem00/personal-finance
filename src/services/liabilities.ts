import {
  getAllLiabilities,
  getLiabilityById,
  createLiability,
  updateLiability,
  deleteLiability,
} from '../db/repositories/liabilities';

import {
  getLiabilityPayments,
  getLiabilityPaymentById,
  createLiabilityPayment,
  updateLiabilityPayment,
  deleteLiabilityPayment,
} from '../db/repositories/liability-payments';

import {
  hasLinkedTransaction,
  removeLinkedTransactions,
  removeLinkedTransactionsByIds,
  upsertLinkedTransaction,
} from './transaction-links';

import type {
  Liability,
  CreateLiabilityInput,
  UpdateLiabilityInput,
} from '../db/repositories/liabilities';

import type {
  LiabilityPayment,
  CreateLiabilityPaymentInput,
  UpdateLiabilityPaymentInput,
} from '../db/repositories/liability-payments';

export interface LiabilitySyncOptions {
  syncToTransactions?: boolean;
}

export interface LiabilitySummary {
  liabilityId: number;
  initialAmount: number;
  totalPaid: number;
  remainingAmount: number;
  paymentCount: number;
}

export interface LiabilityWithSummary extends Liability {
  totalPaid: number;
  remainingAmount: number;
  paymentCount: number;
}

async function syncLendingPrincipalTx(liability: Liability): Promise<void> {
  if (liability.id == null) return;
  const isLending = (liability.direction ?? 'owed_by_me') === 'owed_to_me';
  if (!isLending) {
    await removeLinkedTransactions('lending_principal', liability.id);
    return;
  }

  const principal = liability.principalAmount ?? liability.initialAmount;
  await upsertLinkedTransaction({
    sourceType: 'lending_principal',
    sourceId: liability.id,
    sourceRoute: `/liability/${liability.id}`,
    type: 'expense',
    categoryName: 'ให้ยืมเงิน',
    amount: principal,
    description: `ให้ยืมเงิน: ${liability.creditor}`,
    note: liability.note,
    occurredAt: liability.createdAt,
  });
}

async function syncLiabilityPaymentTx(
  payment: LiabilityPayment,
): Promise<void> {
  if (payment.id == null) return;
  const parent = await getLiabilityById(payment.liabilityId);
  if (!parent) return;

  const isLending = (parent.direction ?? 'owed_by_me') === 'owed_to_me';
  await upsertLinkedTransaction({
    sourceType: 'liability_payment',
    sourceId: payment.id,
    sourceRoute: `/liability/${payment.liabilityId}`,
    type: isLending ? 'income' : 'expense',
    categoryName: isLending ? 'ให้ยืมเงิน' : 'หนี้สิน',
    amount: payment.amount,
    description: isLending
      ? `รับคืนเงินยืม: ${parent.creditor}`
      : `ชำระหนี้: ${parent.creditor}`,
    note: payment.note,
    occurredAt: payment.paidAt,
  });
}

export async function getLiabilities(): Promise<Liability[]> {
  return getAllLiabilities();
}

export async function getLiability(
  id: number,
): Promise<Liability | null> {
  return getLiabilityById(id);
}

export async function addLiability(
  input: CreateLiabilityInput,
  options?: LiabilitySyncOptions,
): Promise<Liability> {
  const created = await createLiability(input);

  const shouldSync = options?.syncToTransactions !== false;
  if (
    shouldSync &&
    created.id != null &&
    (created.direction ?? 'owed_by_me') === 'owed_to_me'
  ) {
    await syncLendingPrincipalTx(created);
  }

  return created;
}

export async function editLiability(
  id: number,
  input: UpdateLiabilityInput,
  options?: LiabilitySyncOptions,
): Promise<Liability> {
  const existing = await getLiabilityById(id);

  if (!existing) {
    throw new Error('ไม่พบรายการหนี้สิน');
  }

  if (input.initialAmount !== undefined) {
    const payments = await getLiabilityPayments(id);

    const totalPaid = payments.reduce(
      (total: number, payment: LiabilityPayment) => total + payment.amount,
      0,
    );

    if (input.initialAmount < totalPaid) {
      throw new Error('ยอดเงินต้นต้องไม่น้อยกว่ายอดที่ชำระไปแล้ว');
    }
  }

  const updated = await updateLiability(id, input);

  if ((updated.direction ?? 'owed_by_me') === 'owed_to_me') {
    if (options?.syncToTransactions === true) {
      await syncLendingPrincipalTx(updated);
    } else if (options?.syncToTransactions === false) {
      await removeLinkedTransactions('lending_principal', id);
    } else if (await hasLinkedTransaction('lending_principal', id)) {
      await syncLendingPrincipalTx(updated);
    }
  } else {
    await removeLinkedTransactions('lending_principal', id);
  }

  // Keep already-linked payment descriptions in sync if creditor/direction changed
  if (
    updated.creditor !== existing.creditor ||
    updated.direction !== existing.direction
  ) {
    const payments = await getLiabilityPayments(id);
    for (const payment of payments) {
      if (
        payment.id != null &&
        (await hasLinkedTransaction('liability_payment', payment.id))
      ) {
        await syncLiabilityPaymentTx(payment);
      }
    }
  }

  return updated;
}

export async function removeLiability(id: number): Promise<void> {
  const payments = await getLiabilityPayments(id);
  const paymentIds = payments
    .map((p) => p.id)
    .filter((pid): pid is number => pid != null);

  await deleteLiability(id);
  await removeLinkedTransactions('lending_principal', id);
  await removeLinkedTransactionsByIds('liability_payment', paymentIds);
}

export async function getLiabilityPaymentHistory(
  liabilityId: number,
): Promise<LiabilityPayment[]> {
  return getLiabilityPayments(liabilityId);
}

export async function addLiabilityPayment(
  input: CreateLiabilityPaymentInput,
  options?: LiabilitySyncOptions,
): Promise<LiabilityPayment> {
  const created = await createLiabilityPayment(input);

  if (options?.syncToTransactions !== false && created.id != null) {
    await syncLiabilityPaymentTx(created);
  }

  return created;
}

export async function editLiabilityPayment(
  id: number,
  input: UpdateLiabilityPaymentInput,
  options?: LiabilitySyncOptions,
): Promise<LiabilityPayment> {
  const updated = await updateLiabilityPayment(id, input);

  if (options?.syncToTransactions === false) {
    await removeLinkedTransactions('liability_payment', id);
  } else if (
    options?.syncToTransactions === true ||
    (await hasLinkedTransaction('liability_payment', id))
  ) {
    await syncLiabilityPaymentTx(updated);
  }

  return updated;
}

export async function removeLiabilityPayment(id: number): Promise<void> {
  const existing = await getLiabilityPaymentById(id);
  await deleteLiabilityPayment(id);
  if (existing?.id != null) {
    await removeLinkedTransactions('liability_payment', existing.id);
  }
}

export async function getLiabilitySummary(
  liabilityId: number,
): Promise<LiabilitySummary> {
  const liability = await getLiabilityById(liabilityId);

  if (!liability) {
    throw new Error('ไม่พบรายการหนี้สิน');
  }

  const payments = await getLiabilityPayments(liabilityId);

  const totalPaid = payments.reduce(
    (total: number, payment: LiabilityPayment) => total + payment.amount,
    0,
  );

  return {
    liabilityId,
    initialAmount: liability.initialAmount,
    totalPaid,
    remainingAmount: liability.initialAmount - totalPaid,
    paymentCount: payments.length,
  };
}

export async function getLiabilitiesWithSummary(): Promise<
  LiabilityWithSummary[]
> {
  const liabilities = await getAllLiabilities();

  return Promise.all(
    liabilities.map(async (liability) => {
      const summary = await getLiabilitySummary(liability.id!);

      return {
        ...liability,
        totalPaid: summary.totalPaid,
        remainingAmount: summary.remainingAmount,
        paymentCount: summary.paymentCount,
      };
    }),
  );
}

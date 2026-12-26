
import {
  getAllLiabilities,
  getLiabilityById,
  createLiability,
  updateLiability,
  deleteLiability,
} from '../db/repositories/liabilities';

import {
  getLiabilityPayments,
  createLiabilityPayment,
  updateLiabilityPayment,
  deleteLiabilityPayment,
} from '../db/repositories/liability-payments';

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

export async function getLiabilities(): Promise<Liability[]> {
  return getAllLiabilities();
}

export async function getLiability(
  id: number
): Promise<Liability | null> {
  return getLiabilityById(id);
}

export async function addLiability(
  input: CreateLiabilityInput
): Promise<Liability> {
  return createLiability(input);
}

export async function editLiability(
  id: number,
  input: UpdateLiabilityInput
): Promise<Liability> {
  const existing = await getLiabilityById(id);

  if (!existing) {
    throw new Error('ไม่พบรายการหนี้สิน');
  }

  if (input.initialAmount !== undefined) {
    const payments = await getLiabilityPayments(id);

    const totalPaid = payments.reduce(
      (total: number, payment: LiabilityPayment) =>
        total + payment.amount,
      0
    );

    if (input.initialAmount < totalPaid) {
      throw new Error(
        'ยอดเงินต้นต้องไม่น้อยกว่ายอดที่ชำระไปแล้ว'
      );
    }
  }

  return updateLiability(id, input);
}

export async function removeLiability(id: number): Promise<void> {
  return deleteLiability(id);
}

export async function getLiabilityPaymentHistory(
  liabilityId: number
): Promise<LiabilityPayment[]> {
  return getLiabilityPayments(liabilityId);
}

export async function addLiabilityPayment(
  input: CreateLiabilityPaymentInput
): Promise<LiabilityPayment> {
  return createLiabilityPayment(input);
}

export async function editLiabilityPayment(
  id: number,
  input: UpdateLiabilityPaymentInput
): Promise<LiabilityPayment> {
  return updateLiabilityPayment(id, input);
}

export async function removeLiabilityPayment(
  id: number
): Promise<void> {
  return deleteLiabilityPayment(id);
}

export async function getLiabilitySummary(
  liabilityId: number
): Promise<LiabilitySummary> {
  const liability = await getLiabilityById(liabilityId);

  if (!liability) {
    throw new Error('ไม่พบรายการหนี้สิน');
  }

  const payments = await getLiabilityPayments(liabilityId);

  const totalPaid = payments.reduce(
    (total: number, payment: LiabilityPayment) =>
      total + payment.amount,
    0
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
    })
  );
}

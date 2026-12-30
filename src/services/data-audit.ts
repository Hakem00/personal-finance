import { getAllRecords } from '../db/operations';
import {
  STORE_SCHEMA,
  type AgileSprintRecord,
  type AgileWorkRecord,
  type AttachmentRecord,
  type CategoryRecord,
  type DiaryEntryRecord,
  type EmergencyFundRecord,
  type EmergencyFundTransactionRecord,
  type InvestmentBusinessRoundRecord,
  type InvestmentContributionRecord,
  type InvestmentRecord,
  type LiabilityPaymentImageRecord,
  type LiabilityPaymentRecord,
  type LiabilityRecord,
  type NoteCategoryRecord,
  type NoteRecord,
  type SavingsContributionRecord,
  type SavingsGoalRecord,
  type StoreName,
  type TransactionDescriptionRecord,
  type TransactionRecord,
} from '../db/schema';
import { runDatabaseTransaction } from '../db/transactions';

export interface DataAuditIssue {
  id: string;
  severity: 'warning' | 'error';
  title: string;
  detail: string;
  count: number;
  cleanable: boolean;
}

export interface DataAuditReport {
  checkedAt: string;
  healthy: boolean;
  totalStoresChecked: number;
  totalRecordsChecked: number;
  orphanAttachmentIds: number[];
  orphanAttachmentBytes: number;
  orphanPaymentImageIds: number[];
  orphanChildRecordsCount: number;
  danglingReferenceCount: number;
  invalidMonetaryCount: number;
  cleanableCount: number;
  issues: DataAuditIssue[];
}

export interface DataCleanupResult {
  deletedAttachments: number;
  deletedPaymentImages: number;
  repairedReferences: number;
  freedBytes: number;
}

const ALL_STORES = Object.keys(STORE_SCHEMA) as StoreName[];

function isPositiveSatang(value: unknown): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isNonNegativeSatang(value: unknown): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isNullablePositiveSatang(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  return isPositiveSatang(value);
}

/**
 * Scan all IndexedDB stores (read-only) for referential integrity,
 * orphan attachments/images, dangling soft references, and satang integer validity.
 */
export async function runDataIntegrityAudit(): Promise<DataAuditReport> {
  const [
    categories,
    descriptions,
    transactions,
    liabilities,
    liabilityPayments,
    liabilityPaymentImages,
    investments,
    investmentContributions,
    investmentBusinessRounds,
    savingsGoals,
    savingsContributions,
    emergencyFunds,
    emergencyFundTransactions,
    noteCategories,
    notes,
    diaryEntries,
    agileWorks,
    agileSprints,
    attachments,
  ] = await Promise.all([
    getAllRecords<CategoryRecord>('categories'),
    getAllRecords<TransactionDescriptionRecord>('transactionDescriptions'),
    getAllRecords<TransactionRecord>('transactions'),
    getAllRecords<LiabilityRecord>('liabilities'),
    getAllRecords<LiabilityPaymentRecord>('liabilityPayments'),
    getAllRecords<LiabilityPaymentImageRecord>('liabilityPaymentImages'),
    getAllRecords<InvestmentRecord>('investments'),
    getAllRecords<InvestmentContributionRecord>('investmentContributions'),
    getAllRecords<InvestmentBusinessRoundRecord>('investmentBusinessRounds'),
    getAllRecords<SavingsGoalRecord>('savingsGoals'),
    getAllRecords<SavingsContributionRecord>('savingsContributions'),
    getAllRecords<EmergencyFundRecord>('emergencyFund'),
    getAllRecords<EmergencyFundTransactionRecord>('emergencyFundTransactions'),
    getAllRecords<NoteCategoryRecord>('noteCategories'),
    getAllRecords<NoteRecord>('notes'),
    getAllRecords<DiaryEntryRecord>('diaryEntries'),
    getAllRecords<AgileWorkRecord>('agileWorks'),
    getAllRecords<AgileSprintRecord>('agileSprints'),
    getAllRecords<AttachmentRecord>('attachments'),
  ]);

  const categoryIds = new Set(
    categories.map((item) => item.id).filter((id): id is number => id !== undefined),
  );
  const descriptionIds = new Set(
    descriptions.map((item) => item.id).filter((id): id is number => id !== undefined),
  );
  const transactionIds = new Set(
    transactions.map((item) => item.id).filter((id): id is number => id !== undefined),
  );
  const liabilityIds = new Set(
    liabilities.map((item) => item.id).filter((id): id is number => id !== undefined),
  );
  const liabilityPaymentIds = new Set(
    liabilityPayments
      .map((item) => item.id)
      .filter((id): id is number => id !== undefined),
  );
  const investmentIds = new Set(
    investments.map((item) => item.id).filter((id): id is number => id !== undefined),
  );
  const savingsGoalIds = new Set(
    savingsGoals.map((item) => item.id).filter((id): id is number => id !== undefined),
  );
  const emergencyFundIds = new Set(
    emergencyFunds
      .map((item) => item.id)
      .filter((id): id is number => id !== undefined),
  );
  const noteCategoryIds = new Set(
    noteCategories
      .map((item) => item.id)
      .filter((id): id is number => id !== undefined),
  );
  const noteIds = new Set(
    notes.map((item) => item.id).filter((id): id is number => id !== undefined),
  );
  const diaryIds = new Set(
    diaryEntries.map((item) => item.id).filter((id): id is number => id !== undefined),
  );
  const agileWorkIds = new Set(
    agileWorks.map((item) => item.id).filter((id): id is number => id !== undefined),
  );
  const attachmentIds = new Set(
    attachments.map((item) => item.id).filter((id): id is number => id !== undefined),
  );

  // 1. Orphan attachments
  const orphanAttachmentIds: number[] = [];
  let orphanAttachmentBytes = 0;

  for (const att of attachments) {
    if (att.id === undefined) continue;

    let ownerExists = false;
    switch (att.ownerType) {
      case 'transaction':
        ownerExists = transactionIds.has(att.ownerId);
        break;
      case 'note':
        ownerExists = noteIds.has(att.ownerId);
        break;
      case 'diary':
        ownerExists = diaryIds.has(att.ownerId);
        break;
      case 'liabilityPayment':
        ownerExists = liabilityPaymentIds.has(att.ownerId);
        break;
      case 'investment':
        ownerExists = investmentIds.has(att.ownerId);
        break;
      default:
        ownerExists = false;
    }

    if (!ownerExists) {
      orphanAttachmentIds.push(att.id);
      orphanAttachmentBytes +=
        att.blob instanceof Blob ? att.blob.size : Math.max(0, att.size || 0);
    }
  }

  // 2. Orphan liability payment images
  const orphanPaymentImageIds: number[] = [];
  for (const img of liabilityPaymentImages) {
    if (img.id === undefined) continue;

    const missingPayment = !liabilityPaymentIds.has(img.paymentId);
    const missingAttachment =
      img.attachmentId != null && !attachmentIds.has(img.attachmentId);

    if (missingPayment || missingAttachment) {
      orphanPaymentImageIds.push(img.id);
    }
  }

  // 3. Orphan child records (reported for awareness, never auto-deleted)
  let orphanChildRecordsCount = 0;

  for (const payment of liabilityPayments) {
    if (!liabilityIds.has(payment.liabilityId)) orphanChildRecordsCount += 1;
  }
  for (const contrib of investmentContributions) {
    if (!investmentIds.has(contrib.investmentId)) orphanChildRecordsCount += 1;
  }
  for (const round of investmentBusinessRounds) {
    if (!investmentIds.has(round.investmentId)) orphanChildRecordsCount += 1;
  }
  for (const contrib of savingsContributions) {
    if (!savingsGoalIds.has(contrib.savingsGoalId)) orphanChildRecordsCount += 1;
  }
  for (const tx of emergencyFundTransactions) {
    if (!emergencyFundIds.has(tx.emergencyFundId)) orphanChildRecordsCount += 1;
  }
  for (const sprint of agileSprints) {
    if (typeof sprint.workId === 'number' && sprint.workId > 0) {
      if (!agileWorkIds.has(sprint.workId)) orphanChildRecordsCount += 1;
    }
  }

  const investmentContributionIds = new Set(
    investmentContributions
      .map((item) => item.id)
      .filter((id): id is number => id !== undefined),
  );
  const investmentRoundIds = new Set(
    investmentBusinessRounds
      .map((item) => item.id)
      .filter((id): id is number => id !== undefined),
  );
  const savingsContributionIds = new Set(
    savingsContributions
      .map((item) => item.id)
      .filter((id): id is number => id !== undefined),
  );
  const emergencyFundTxIds = new Set(
    emergencyFundTransactions
      .map((item) => item.id)
      .filter((id): id is number => id !== undefined),
  );

  for (const tx of transactions) {
    if (!tx.sourceType || tx.sourceId == null) continue;
    let sourceExists = true;
    switch (tx.sourceType) {
      case 'lending_principal':
        sourceExists = liabilityIds.has(tx.sourceId);
        break;
      case 'liability_payment':
        sourceExists = liabilityPaymentIds.has(tx.sourceId);
        break;
      case 'investment_contribution':
        sourceExists = investmentContributionIds.has(tx.sourceId);
        break;
      case 'investment_business_round':
        sourceExists = investmentRoundIds.has(tx.sourceId);
        break;
      case 'savings_contribution':
        sourceExists = savingsContributionIds.has(tx.sourceId);
        break;
      case 'emergency_fund':
        sourceExists = emergencyFundTxIds.has(tx.sourceId);
        break;
    }
    if (!sourceExists) orphanChildRecordsCount += 1;
  }

  // 4. Dangling soft references (safe to null out without deleting user records)
  let danglingReferenceCount = 0;
  for (const tx of transactions) {
    if (tx.categoryId !== null && !categoryIds.has(tx.categoryId)) {
      danglingReferenceCount += 1;
    }
    if (tx.descriptionId !== null && !descriptionIds.has(tx.descriptionId)) {
      danglingReferenceCount += 1;
    }
    if (
      tx.imageAttachmentId != null &&
      !attachmentIds.has(tx.imageAttachmentId)
    ) {
      danglingReferenceCount += 1;
    }
  }
  for (const note of notes) {
    if (note.categoryId !== null && !noteCategoryIds.has(note.categoryId)) {
      danglingReferenceCount += 1;
    }
    if (
      note.imageAttachmentId != null &&
      !attachmentIds.has(note.imageAttachmentId)
    ) {
      danglingReferenceCount += 1;
    }
  }

  // 5. Monetary integer satang integrity
  let invalidMonetaryCount = 0;
  for (const tx of transactions) {
    if (!isPositiveSatang(tx.amount)) invalidMonetaryCount += 1;
  }
  for (const item of liabilities) {
    if (
      !isPositiveSatang(item.initialAmount) ||
      !isNullablePositiveSatang(item.principalAmount)
    ) {
      invalidMonetaryCount += 1;
    }
  }
  for (const item of liabilityPayments) {
    if (!isPositiveSatang(item.amount)) invalidMonetaryCount += 1;
  }
  for (const item of investmentContributions) {
    const entryType = item.entryType ?? 'principal';
    const amountValid =
      entryType === 'principal'
        ? isPositiveSatang(item.amount)
        : isNonNegativeSatang(item.amount);
    if (
      !amountValid ||
      !isNullablePositiveSatang(item.saleAmount) ||
      !isNonNegativeSatang(item.otherExpenses)
    ) {
      invalidMonetaryCount += 1;
    }
  }
  for (const item of investmentBusinessRounds) {
    if (
      !isNonNegativeSatang(item.costAmount) ||
      !isNonNegativeSatang(item.revenueAmount) ||
      !isNonNegativeSatang(item.otherExpenses)
    ) {
      invalidMonetaryCount += 1;
    }
  }
  for (const item of savingsGoals) {
    if (!isPositiveSatang(item.targetAmount)) invalidMonetaryCount += 1;
  }
  for (const item of savingsContributions) {
    if (!isPositiveSatang(item.amount)) invalidMonetaryCount += 1;
  }
  for (const item of emergencyFunds) {
    if (!isPositiveSatang(item.targetAmount)) invalidMonetaryCount += 1;
  }
  for (const item of emergencyFundTransactions) {
    if (!isPositiveSatang(item.amount)) invalidMonetaryCount += 1;
  }

  const issues: DataAuditIssue[] = [];

  if (orphanAttachmentIds.length > 0) {
    issues.push({
      id: 'orphan-attachments',
      severity: 'warning',
      title: `พบไฟล์แนบตกค้าง ${orphanAttachmentIds.length} ไฟล์`,
      detail: 'ไฟล์แนบเหล่านี้ไม่มีรายการหลักอ้างอิงแล้ว สามารถเก็บกวาดเพื่อคืนพื้นที่เก็บข้อมูลได้',
      count: orphanAttachmentIds.length,
      cleanable: true,
    });
  }

  if (orphanPaymentImageIds.length > 0) {
    issues.push({
      id: 'orphan-payment-images',
      severity: 'warning',
      title: `พบรายการรูปหลักฐานตกค้าง ${orphanPaymentImageIds.length} รายการ`,
      detail: 'ข้อมูลรูปหลักฐานที่รายการชำระหนี้หรือไฟล์ต้นทางถูกลบไปแล้ว',
      count: orphanPaymentImageIds.length,
      cleanable: true,
    });
  }

  if (danglingReferenceCount > 0) {
    issues.push({
      id: 'dangling-references',
      severity: 'warning',
      title: `พบลิงก์หมวดหมู่/ไฟล์อ้างอิงที่ไม่สมบูรณ์ ${danglingReferenceCount} จุด`,
      detail: 'สามารถซ่อมแซมลิงก์อ้างอิงให้เป็นค่าว่างได้โดยไม่ลบข้อมูลธุรกรรมหรือโน้ตของคุณ',
      count: danglingReferenceCount,
      cleanable: true,
    });
  }

  if (orphanChildRecordsCount > 0) {
    issues.push({
      id: 'orphan-children',
      severity: 'warning',
      title: `พบรายการย่อยที่ไม่มีรายการแม่ ${orphanChildRecordsCount} รายการ`,
      detail: 'ระบบจะไม่ลบรายการย่อยเหล่านี้โดยอัตโนมัติเพื่อป้องกันข้อมูลสูญหาย',
      count: orphanChildRecordsCount,
      cleanable: false,
    });
  }

  if (invalidMonetaryCount > 0) {
    issues.push({
      id: 'invalid-monetary',
      severity: 'error',
      title: `พบจำนวนเงินที่ผิดรูปแบบ ${invalidMonetaryCount} รายการ`,
      detail: 'จำนวนเงินบางรายการไม่ใช่จำนวนเต็มหน่วยสตางค์ แนะนำให้ตรวจสอบหรือกู้คืนจากไฟล์สำรองล่าสุด',
      count: invalidMonetaryCount,
      cleanable: false,
    });
  }

  const totalRecordsChecked =
    categories.length +
    descriptions.length +
    transactions.length +
    liabilities.length +
    liabilityPayments.length +
    liabilityPaymentImages.length +
    investments.length +
    investmentContributions.length +
    investmentBusinessRounds.length +
    savingsGoals.length +
    savingsContributions.length +
    emergencyFunds.length +
    emergencyFundTransactions.length +
    noteCategories.length +
    notes.length +
    diaryEntries.length +
    agileWorks.length +
    agileSprints.length +
    attachments.length;

  const cleanableCount =
    orphanAttachmentIds.length +
    orphanPaymentImageIds.length +
    danglingReferenceCount;

  return {
    checkedAt: new Date().toISOString(),
    healthy: issues.length === 0,
    totalStoresChecked: ALL_STORES.length,
    totalRecordsChecked,
    orphanAttachmentIds,
    orphanAttachmentBytes,
    orphanPaymentImageIds,
    orphanChildRecordsCount,
    danglingReferenceCount,
    invalidMonetaryCount,
    cleanableCount,
    issues,
  };
}

/**
 * Safely clean up ONLY verified orphan attachments/images and repair dangling soft references
 * inside a single atomic IndexedDB transaction. Never deletes user transactions, notes, or records.
 */
export async function cleanupAuditIssues(): Promise<DataCleanupResult> {
  const report = await runDataIntegrityAudit();

  if (report.cleanableCount === 0) {
    return {
      deletedAttachments: 0,
      deletedPaymentImages: 0,
      repairedReferences: 0,
      freedBytes: 0,
    };
  }

  const orphanAttSet = new Set(report.orphanAttachmentIds);
  const orphanImgSet = new Set(report.orphanPaymentImageIds);

  return runDatabaseTransaction<DataCleanupResult>(
    [
      'categories',
      'transactionDescriptions',
      'transactions',
      'noteCategories',
      'notes',
      'attachments',
      'liabilityPaymentImages',
    ],
    'readwrite',
    (transaction, setResult) => {
      const catStore = transaction.objectStore('categories');
      const descStore = transaction.objectStore('transactionDescriptions');
      const txStore = transaction.objectStore('transactions');
      const noteCatStore = transaction.objectStore('noteCategories');
      const noteStore = transaction.objectStore('notes');
      const attStore = transaction.objectStore('attachments');
      const imgStore = transaction.objectStore('liabilityPaymentImages');

      let categories: CategoryRecord[] = [];
      let descriptions: TransactionDescriptionRecord[] = [];
      let transactions: TransactionRecord[] = [];
      let noteCategories: NoteCategoryRecord[] = [];
      let notes: NoteRecord[] = [];
      let attachments: AttachmentRecord[] = [];
      let pending = 6;

      const finish = () => {
        pending -= 1;
        if (pending !== 0) return;

        const categoryIds = new Set(
          categories.map((c) => c.id).filter((id): id is number => id !== undefined),
        );
        const descriptionIds = new Set(
          descriptions
            .map((d) => d.id)
            .filter((id): id is number => id !== undefined),
        );
        const noteCategoryIds = new Set(
          noteCategories
            .map((c) => c.id)
            .filter((id): id is number => id !== undefined),
        );
        const survivingAttachmentIds = new Set(
          attachments
            .map((a) => a.id)
            .filter(
              (id): id is number => id !== undefined && !orphanAttSet.has(id),
            ),
        );

        for (const attId of orphanAttSet) {
          attStore.delete(attId);
        }

        for (const imgId of orphanImgSet) {
          imgStore.delete(imgId);
        }

        let repairedReferences = 0;
        const now = new Date().toISOString();

        for (const tx of transactions) {
          let changed = false;
          let nextCategoryId = tx.categoryId;
          let nextDescriptionId = tx.descriptionId;
          let nextImageAttachmentId = tx.imageAttachmentId ?? null;

          if (nextCategoryId !== null && !categoryIds.has(nextCategoryId)) {
            nextCategoryId = null;
            changed = true;
            repairedReferences += 1;
          }
          if (
            nextDescriptionId !== null &&
            !descriptionIds.has(nextDescriptionId)
          ) {
            nextDescriptionId = null;
            changed = true;
            repairedReferences += 1;
          }
          if (
            nextImageAttachmentId !== null &&
            !survivingAttachmentIds.has(nextImageAttachmentId)
          ) {
            nextImageAttachmentId = null;
            changed = true;
            repairedReferences += 1;
          }

          if (changed) {
            txStore.put({
              ...tx,
              categoryId: nextCategoryId,
              descriptionId: nextDescriptionId,
              imageAttachmentId: nextImageAttachmentId,
              updatedAt: now,
            });
          }
        }

        for (const note of notes) {
          let changed = false;
          let nextCategoryId = note.categoryId;
          let nextImageAttachmentId = note.imageAttachmentId ?? null;

          if (nextCategoryId !== null && !noteCategoryIds.has(nextCategoryId)) {
            nextCategoryId = null;
            changed = true;
            repairedReferences += 1;
          }
          if (
            nextImageAttachmentId !== null &&
            !survivingAttachmentIds.has(nextImageAttachmentId)
          ) {
            nextImageAttachmentId = null;
            changed = true;
            repairedReferences += 1;
          }

          if (changed) {
            noteStore.put({
              ...note,
              categoryId: nextCategoryId,
              imageAttachmentId: nextImageAttachmentId,
              updatedAt: now,
            });
          }
        }

        setResult({
          deletedAttachments: orphanAttSet.size,
          deletedPaymentImages: orphanImgSet.size,
          repairedReferences,
          freedBytes: report.orphanAttachmentBytes,
        });
      };

      const r1 = catStore.getAll();
      r1.onsuccess = () => {
        categories = r1.result as CategoryRecord[];
        finish();
      };

      const r2 = descStore.getAll();
      r2.onsuccess = () => {
        descriptions = r2.result as TransactionDescriptionRecord[];
        finish();
      };

      const r3 = txStore.getAll();
      r3.onsuccess = () => {
        transactions = r3.result as TransactionRecord[];
        finish();
      };

      const r4 = noteCatStore.getAll();
      r4.onsuccess = () => {
        noteCategories = r4.result as NoteCategoryRecord[];
        finish();
      };

      const r5 = noteStore.getAll();
      r5.onsuccess = () => {
        notes = r5.result as NoteRecord[];
        finish();
      };

      const r6 = attStore.getAll();
      r6.onsuccess = () => {
        attachments = r6.result as AttachmentRecord[];
        finish();
      };
    },
  );
}


/**
 * Personal Finance & Life Notes
 * IndexedDB Schema
 *
 * 17 Finance Object Stores
 * + attachments
 * + appMeta
 *
 * No SQLite / No Cloud Database
 */

export const DATABASE_NAME = 'personal-finance-life-notes';

export const DATABASE_VERSION = 3;

/**
 * Object Store names
 */
export const STORE = {
  categories: 'categories',
  transactionDescriptions: 'transactionDescriptions',
  transactions: 'transactions',

  liabilities: 'liabilities',
  liabilityPayments: 'liabilityPayments',
  liabilityPaymentImages: 'liabilityPaymentImages',

  investments: 'investments',
  investmentContributions: 'investmentContributions',
  investmentBusinessRounds: 'investmentBusinessRounds',

  savingsGoals: 'savingsGoals',
  savingsContributions: 'savingsContributions',

  emergencyFund: 'emergencyFund',
  emergencyFundTransactions: 'emergencyFundTransactions',

  noteCategories: 'noteCategories',
  notes: 'notes',
  diaryEntries: 'diaryEntries',

  agileWorks: 'agileWorks',
  agileSprints: 'agileSprints',
  agileTasks: 'agileTasks',

  settings: 'settings',

  attachments: 'attachments',
  appMeta: 'appMeta',
} as const;

export type StoreName = (typeof STORE)[keyof typeof STORE];

/**
 * Object Store configuration
 */
export interface StoreDefinition {
  keyPath: string;
  autoIncrement?: boolean;
  indexes?: {
    name: string;
    keyPath: string | string[];
    unique?: boolean;
  }[];
}

export const STORE_SCHEMA: Record<StoreName, StoreDefinition> = {
  categories: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'type', keyPath: 'type' },
      { name: 'name', keyPath: 'name' },
    ],
  },

  transactionDescriptions: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'type', keyPath: 'type' },
      { name: 'name', keyPath: 'name' },
    ],
  },

  transactions: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'type', keyPath: 'type' },
      { name: 'categoryId', keyPath: 'categoryId' },
      { name: 'descriptionId', keyPath: 'descriptionId' },
      { name: 'occurredAt', keyPath: 'occurredAt' },
    ],
  },

  liabilities: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'creditor', keyPath: 'creditor' },
    ],
  },

  liabilityPayments: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'liabilityId', keyPath: 'liabilityId' },
      { name: 'paidAt', keyPath: 'paidAt' },
    ],
  },

  liabilityPaymentImages: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'paymentId', keyPath: 'paymentId' },
    ],
  },

  investments: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'type', keyPath: 'type' },
      { name: 'name', keyPath: 'name' },
    ],
  },

  investmentContributions: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'investmentId', keyPath: 'investmentId' },
      { name: 'investedAt', keyPath: 'investedAt' },
    ],
  },

  investmentBusinessRounds: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'investmentId', keyPath: 'investmentId' },
      { name: 'occurredAt', keyPath: 'occurredAt' },
    ],
  },

  savingsGoals: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'name', keyPath: 'name' },
    ],
  },

  savingsContributions: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'savingsGoalId', keyPath: 'savingsGoalId' },
      { name: 'contributedAt', keyPath: 'contributedAt' },
    ],
  },

  emergencyFund: {
    keyPath: 'id',
    autoIncrement: true,
  },

  emergencyFundTransactions: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'emergencyFundId', keyPath: 'emergencyFundId' },
      { name: 'type', keyPath: 'type' },
      { name: 'occurredAt', keyPath: 'occurredAt' },
    ],
  },

  noteCategories: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'name', keyPath: 'name' },
    ],
  },

  notes: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'categoryId', keyPath: 'categoryId' },
      { name: 'createdAt', keyPath: 'createdAt' },
    ],
  },

  diaryEntries: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'occurredAt', keyPath: 'occurredAt' },
      { name: 'createdAt', keyPath: 'createdAt' },
    ],
  },

  agileWorks: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'title', keyPath: 'title' },
    ],
  },

  agileSprints: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'workId', keyPath: 'workId' },
      { name: 'name', keyPath: 'name' },
      { name: 'startDate', keyPath: 'startDate' },
    ],
  },

  agileTasks: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'sprintId', keyPath: 'sprintId' },
      { name: 'status', keyPath: 'status' },
      { name: 'priority', keyPath: 'priority' },
      { name: 'dueDate', keyPath: 'dueDate' },
    ],
  },

  settings: {
    keyPath: 'key',
  },

  attachments: {
    keyPath: 'id',
    autoIncrement: true,
    indexes: [
      { name: 'ownerType', keyPath: 'ownerType' },
      { name: 'ownerId', keyPath: 'ownerId' },
    ],
  },

  appMeta: {
    keyPath: 'key',
  },
};

/**
 * Common fields
 */
export interface BaseRecord {
  id?: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Categories
 */
export interface CategoryRecord extends BaseRecord {
  name: string;
  type: 'income' | 'expense';
  icon: string | null;
  color: string | null;
  isSystem: number;
}

export interface TransactionDescriptionRecord extends BaseRecord {
  name: string;
  type: 'income' | 'expense';
  isSystem: number;
}

/**
 * Transactions
 */
export type TransactionSourceType =
  | 'liability_payment'
  | 'lending_principal'
  | 'investment_contribution'
  | 'investment_business_round'
  | 'savings_contribution'
  | 'emergency_fund';

export type TransactionSourceSubKey =
  | 'invest'
  | 'return'
  | 'expense'
  | 'cost'
  | 'revenue';

export interface TransactionRecord extends BaseRecord {
  type: 'income' | 'expense';
  categoryId: number | null;
  descriptionId: number | null;
  description: string | null;
  amount: number;
  note: string | null;

  // Legacy field retained for compatibility.
  imageUri: string | null;

  // New browser attachment reference.
  imageAttachmentId?: number | null;

  // Optional 1-to-1 link to originating financial module record.
  sourceType?: TransactionSourceType | null;
  sourceId?: number | null;
  sourceSubKey?: TransactionSourceSubKey | null;
  sourceRoute?: string | null;

  occurredAt: string;
}

/**
 * Liabilities
 */
export type LiabilityDirection = 'owed_by_me' | 'owed_to_me';

export interface LiabilityRecord extends BaseRecord {
  creditor: string;
  initialAmount: number;
  direction?: LiabilityDirection;
  principalAmount?: number | null;
  interestRate?: number | null;
  note: string | null;
}

export interface LiabilityPaymentRecord extends BaseRecord {
  liabilityId: number;
  amount: number;
  note: string | null;
  paidAt: string;
}

export interface LiabilityPaymentImageRecord {
  id?: number;
  paymentId: number;

  // Legacy field retained for compatibility.
  imageUri: string;

  // New browser attachment reference.
  attachmentId?: number | null;

  createdAt: string;
}

/**
 * Investments
 */
export type InvestmentType =
  | 'stocks'
  | 'lending'
  | 'pawn'
  | 'business'
  | 'real_estate'
  | 'other';

export interface InvestmentRecord extends BaseRecord {
  name: string;
  type: InvestmentType;
  counterparty: string | null;
  collateral: string | null;
  interestRate: number | null;
  interestMethod: string | null;
  dueAt: string | null;
  details: string | null;
  note: string | null;
}

export type InvestmentContributionEntryType =
  | 'principal'
  | 'repayment'
  | 'income'
  | 'expense';

export interface InvestmentContributionRecord extends BaseRecord {
  investmentId: number;
  entryType?: InvestmentContributionEntryType;
  amount: number;
  saleAmount: number | null;
  otherExpenses: number;
  note: string | null;
  investedAt: string;
}

export interface InvestmentBusinessRoundRecord extends BaseRecord {
  investmentId: number;
  roundName: string | null;
  occurredAt: string;
  costAmount: number;
  revenueAmount: number;
  otherExpenses: number;
  note: string | null;
}

/**
 * Savings
 */
export interface SavingsGoalRecord extends BaseRecord {
  name: string;
  targetAmount: number;
  note: string | null;
}

export interface SavingsContributionRecord extends BaseRecord {
  savingsGoalId: number;
  amount: number;
  note: string | null;
  contributedAt: string;
}

/**
 * Emergency Fund
 */
export interface EmergencyFundRecord extends BaseRecord {
  name?: string;
  targetAmount: number;
}

export interface EmergencyFundTransactionRecord extends BaseRecord {
  emergencyFundId: number;
  type: 'deposit' | 'withdrawal';
  amount: number;
  note: string | null;
  occurredAt: string;
}

/**
 * Notes
 */
export interface NoteCategoryRecord extends BaseRecord {
  name: string;
  isSystem: number;
}

export interface NoteRecord extends BaseRecord {
  title: string;
  content: string;
  categoryId: number | null;

  // Legacy field retained for compatibility.
  imageUri: string | null;

  // New browser attachment reference.
  imageAttachmentId?: number | null;
}

export interface DiaryEntryRecord extends BaseRecord {
  title: string | null;
  content: string;

  // Legacy field retained for compatibility.
  imageUri: string | null;

  // New browser attachment reference.
  imageAttachmentId?: number | null;

  occurredAt: string;
}

/**
 * Scrum / Agile
 */
export type AgileSprintStatus = 'todo' | 'doing' | 'done';

export interface AgileWorkRecord extends BaseRecord {
  groupTitle?: string | null;
  title: string;
  description: string | null;
}

export interface AgileSprintRecord extends BaseRecord {
  workId: number;
  sprintNumber: number;
  name: string;
  status: AgileSprintStatus;
  timeSpentMinutes: number;
  dueDate: string | null;
  progressNote: string | null;
  blockerNote: string | null;
  solutionNote: string | null;
  nextStepNote: string | null;

  // Optional legacy fields retained for compatibility.
  goal?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

export type AgileTaskStatus = 'backlog' | 'todo' | 'doing' | 'done';

export type AgileTaskPriority = 'high' | 'medium' | 'low';

export interface AgileTaskRecord extends BaseRecord {
  sprintId: number | null;
  title: string;
  status: AgileTaskStatus;
  priority: AgileTaskPriority;
  timeSpentMinutes: number;
  dueDate: string | null;
  progressNote: string | null;
  blockerNote: string | null;
  solutionNote: string | null;
  nextStepNote: string | null;
}

/**
 * Settings
 */
export interface SettingRecord {
  key: string;
  value: string;
  updatedAt: string;
}

/**
 * Browser attachments
 */
export type AttachmentOwnerType =
  | 'transaction'
  | 'note'
  | 'diary'
  | 'liabilityPayment'
  | 'investment';

export interface AttachmentRecord {
  id?: number;
  ownerType: AttachmentOwnerType;
  ownerId: number;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  createdAt: string;
}

/**
 * Internal application metadata
 */
export interface AppMetaRecord {
  key: string;
  value: string;
  updatedAt: string;
}

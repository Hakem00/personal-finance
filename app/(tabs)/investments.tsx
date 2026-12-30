import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  addAttachment,
  createAttachmentUrl,
  getAttachmentsForOwner,
  removeAttachment,
  revokeAttachmentUrl,
} from '../../src/services/attachments';

import { SyncTransactionToggle } from '../../src/components/SyncTransactionToggle';
import {
  addInvestment,
  addInvestmentBusinessRound,
  addInvestmentContribution,
  editInvestment,
  getInvestmentsWithSummary,
  removeInvestment,
  type InvestmentWithSummary,
} from '../../src/services/investments';

import {
  ACTIVE_INVESTMENT_TYPE_LIST,
  buildPercentInterestPreview,
  detectLendingInterestMode,
  getDueStatusInfo,
  getInterestModeOptions,
  getInvestmentTypeConfig,
  getLendingInterestDisplayInfo,
  INVESTMENT_TYPE_LIST,
  LENDING_INTEREST_METHOD_FIXED,
  LENDING_INTEREST_METHOD_NONE,
  type LendingInterestMode,
} from '../../src/constants/investment-types';

import type { InvestmentType } from '../../src/db/schema';

type FilterType = 'all' | InvestmentType;

const COLORS = {
  background: '#000000',
  card: '#0B0B0E',
  input: '#111115',
  border: 'rgba(255, 255, 255, 0.07)',
  text: '#F5F5F7',
  muted: '#8E8E98',
  green: '#34D399',
  red: '#F43F5E',
  blue: '#93C5FD',
  amber: '#F59E0B',
  gold: '#E8CC6F',
};

function formatMoney(satang: number): string {
  return (satang / 100).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatSignedMoney(satang: number): string {
  const prefix = satang > 0 ? '+' : satang < 0 ? '−' : '';
  return `${prefix}฿${formatMoney(Math.abs(satang))}`;
}

function parsePositiveMoney(value: string): number | null {
  const normalized = value.replace(/,/g, '').trim();

  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) {
    return null;
  }

  const amount = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

function parseNonNegativeMoney(value: string): number | null {
  const normalized = value.replace(/,/g, '').trim();

  if (normalized === '') {
    return 0;
  }

  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) {
    return null;
  }

  const amount = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toDateInput(value: string | null): string {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function validateIsoDateInput(dateStr: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return null;
  }

  const date = new Date(`${dateStr}T12:00:00`);
  if (
    Number.isNaN(date.getTime()) ||
    toDateInput(date.toISOString()) !== dateStr
  ) {
    return null;
  }

  return date.toISOString();
}

interface PendingContractFile {
  tempId: string;
  file: File;
  fileName: string;
  mimeType: string;
  size: number;
  previewUrl: string | null;
}

interface ExistingContractFile {
  id: number;
  fileName: string;
  mimeType: string;
  size: number;
  previewUrl: string | null;
}

function openContractFilePicker(onFilesSelected: (files: File[]) => void): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return false;
  }

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*,application/pdf,.pdf';
  input.multiple = true;
  input.style.display = 'none';

  let handled = false;
  const cleanup = () => {
    if (input.parentNode) {
      input.parentNode.removeChild(input);
    }
  };

  input.addEventListener(
    'change',
    () => {
      if (handled) return;
      handled = true;
      const selected = input.files ? Array.from(input.files) : [];
      cleanup();
      onFilesSelected(selected);
    },
    { once: true },
  );

  input.addEventListener(
    'cancel',
    () => {
      if (handled) return;
      handled = true;
      cleanup();
    },
    { once: true },
  );

  document.body.appendChild(input);
  input.click();
  return true;
}

function isAllowedContractFile(file: File): boolean {
  if (!(file instanceof Blob) || file.size <= 0) return false;
  const mime = (file.type || '').toLowerCase();
  const lowerName = (file.name || '').toLowerCase();
  return (
    mime.startsWith('image/') ||
    mime === 'application/pdf' ||
    lowerName.endsWith('.pdf')
  );
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function hasRecordedActivity(item: InvestmentWithSummary): boolean {
  return (
    item.summary.totalInvested > 0 ||
    item.summary.totalReturned > 0 ||
    item.summary.totalExpenses > 0
  );
}

export default function InvestmentsScreen() {
  const [items, setItems] = useState<InvestmentWithSummary[]>([]);
  const [filter, setFilter] = useState<FilterType>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<InvestmentWithSummary | null>(
    null,
  );
  const [typeDropdownOpen, setTypeDropdownOpen] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<InvestmentType>('stocks');
  const [initialAmount, setInitialAmount] = useState('');
  const [initialRevenue, setInitialRevenue] = useState('');
  const [initialExpenses, setInitialExpenses] = useState('');
  const [initialDate, setInitialDate] = useState(getToday());
  const [counterparty, setCounterparty] = useState('');
  const [collateral, setCollateral] = useState('');
  const [lendingMode, setLendingMode] =
    useState<LendingInterestMode>('percent');
  const [fixedRepaymentAmount, setFixedRepaymentAmount] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [interestMethod, setInterestMethod] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [details, setDetails] = useState('');
  const [note, setNote] = useState('');
  const [syncToTransactions, setSyncToTransactions] = useState(true);
  const [pendingContracts, setPendingContracts] = useState<
    PendingContractFile[]
  >([]);
  const [existingContracts, setExistingContracts] = useState<
    ExistingContractFile[]
  >([]);

  const [deleteTarget, setDeleteTarget] =
    useState<InvestmentWithSummary | null>(null);

  const hasLoadedOnceRef = useRef(false);
  const contractUrlsRef = useRef<string[]>([]);

  const clearContractPreviews = useCallback(() => {
    for (const url of contractUrlsRef.current) {
      revokeAttachmentUrl(url);
    }
    contractUrlsRef.current = [];
    setPendingContracts([]);
    setExistingContracts([]);
  }, []);

  useEffect(() => {
    return () => {
      for (const url of contractUrlsRef.current) {
        revokeAttachmentUrl(url);
      }
      contractUrlsRef.current = [];
    };
  }, []);

  const loadData = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }

    setScreenError(null);

    try {
      const result = await getInvestmentsWithSummary();
      setItems(result);
      hasLoadedOnceRef.current = true;
    } catch (err) {
      console.error('Load investments error:', err);
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลการลงทุนได้',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData(false, hasLoadedOnceRef.current);
    }, [loadData]),
  );

  const portfolioSummary = useMemo(() => {
    const totalInvested = items.reduce(
      (sum, item) => sum + item.summary.totalInvested,
      0,
    );
    const totalReturned = items.reduce(
      (sum, item) => sum + item.summary.totalReturned,
      0,
    );
    const totalExpenses = items.reduce(
      (sum, item) => sum + item.summary.totalExpenses,
      0,
    );
    const totalCurrentValue = items.reduce(
      (sum, item) => sum + item.summary.currentValue,
      0,
    );
    const totalProfitLoss = items.reduce(
      (sum, item) => sum + item.summary.profitLoss,
      0,
    );
    const returnPercentage =
      totalInvested > 0 ? (totalProfitLoss / totalInvested) * 100 : 0;

    return {
      totalInvested,
      totalReturned,
      totalExpenses,
      totalCurrentValue,
      totalProfitLoss,
      returnPercentage,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => item.type === filter);
  }, [items, filter]);

  function resetForm() {
    setEditingItem(null);
    setName('');
    setType('stocks');
    setInitialAmount('');
    setInitialRevenue('');
    setInitialExpenses('');
    setInitialDate(getToday());
    setCounterparty('');
    setCollateral('');
    setLendingMode('percent');
    setFixedRepaymentAmount('');
    setInterestRate('');
    setInterestMethod('');
    setDueAt('');
    setDetails('');
    setNote('');
    setSyncToTransactions(true);
    clearContractPreviews();
    setTypeDropdownOpen(false);
    setModalError(null);
  }

  function closeModal() {
    if (saving) return;
    clearContractPreviews();
    setModalVisible(false);
    setTypeDropdownOpen(false);
    setModalError(null);
  }

  function openAddForm() {
    resetForm();
    if (filter !== 'all' && filter !== 'lending') {
      setType(filter);
    }
    setModalVisible(true);
  }

  function openEditForm(item: InvestmentWithSummary) {
    if (item.id === undefined) return;

    const itemCfg = getInvestmentTypeConfig(item.type);

    setEditingItem(item);
    setName(item.name);
    setType(item.type);
    setInitialAmount('');
    setInitialRevenue('');
    setInitialExpenses('');
    setInitialDate(getToday());
    setCounterparty(item.counterparty ?? '');
    setCollateral(item.collateral ?? '');

    if (itemCfg.showInterest) {
      const detectedMode = detectLendingInterestMode(
        item.interestMethod,
        item.interestRate,
      );
      setLendingMode(detectedMode);

      if (detectedMode === 'fixed_amount') {
        setFixedRepaymentAmount(
          item.interestRate !== null && item.interestRate !== undefined
            ? String(item.interestRate)
            : '',
        );
        setInterestRate('');
        setInterestMethod('');
      } else if (detectedMode === 'none') {
        setFixedRepaymentAmount('');
        setInterestRate('');
        setInterestMethod('');
      } else {
        setFixedRepaymentAmount('');
        setInterestRate(
          item.interestRate !== null && item.interestRate !== undefined
            ? String(item.interestRate)
            : '',
        );
        setInterestMethod(item.interestMethod ?? '');
      }
    } else {
      setLendingMode('percent');
      setFixedRepaymentAmount('');
      setInterestRate('');
      setInterestMethod('');
    }

    setDueAt(toDateInput(item.dueAt));
    setDetails(item.details ?? '');
    setNote(item.note ?? '');
    clearContractPreviews();
    setTypeDropdownOpen(false);
    setModalError(null);
    setModalVisible(true);

    if (item.type === 'pawn' && item.id != null) {
      void (async () => {
        try {
          const attachments = await getAttachmentsForOwner(
            'investment',
            item.id!,
          );
          const mapped: ExistingContractFile[] = attachments
            .filter((att) => att.id != null)
            .map((att) => {
              let previewUrl: string | null = null;
              if (att.blob instanceof Blob && att.blob.size > 0) {
                try {
                  previewUrl = createAttachmentUrl(att.blob);
                  contractUrlsRef.current.push(previewUrl);
                } catch {
                  previewUrl = null;
                }
              }
              return {
                id: att.id!,
                fileName: att.fileName,
                mimeType: att.mimeType,
                size: att.size,
                previewUrl,
              };
            });
          setExistingContracts(mapped);
        } catch {
          // Ignore non-critical preview load failures in modal
        }
      })();
    }
  }

  function handlePickContractFiles() {
    setModalError(null);
    const opened = openContractFilePicker((files) => {
      if (files.length === 0) return;

      const validFiles: File[] = [];
      let skipped = 0;

      for (const file of files) {
        if (isAllowedContractFile(file)) {
          validFiles.push(file);
        } else {
          skipped += 1;
        }
      }

      if (skipped > 0) {
        setModalError(
          validFiles.length > 0
            ? `ข้าม ${skipped} ไฟล์ (รองรับเฉพาะรูปภาพและไฟล์ PDF)`
            : 'รองรับเฉพาะไฟล์รูปภาพหรือไฟล์ PDF สำหรับหนังสือสัญญาเท่านั้น',
        );
      }

      if (validFiles.length === 0) return;

      const nextPending: PendingContractFile[] = validFiles.map((file) => {
        const mimeType =
          file.type ||
          (file.name.toLowerCase().endsWith('.pdf')
            ? 'application/pdf'
            : 'image/jpeg');
        let previewUrl: string | null = null;
        try {
          previewUrl = createAttachmentUrl(file);
          contractUrlsRef.current.push(previewUrl);
        } catch {
          previewUrl = null;
        }
        return {
          tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          file,
          fileName: file.name?.trim() || `contract-${Date.now()}`,
          mimeType,
          size: file.size,
          previewUrl,
        };
      });

      setPendingContracts((prev) => [...prev, ...nextPending]);
    });

    if (!opened) {
      setModalError('การแนบไฟล์รองรับการใช้งานบนเบราว์เซอร์ PWA');
    }
  }

  function removePendingContract(tempId: string) {
    setPendingContracts((prev) => {
      const target = prev.find((item) => item.tempId === tempId);
      if (target?.previewUrl) {
        revokeAttachmentUrl(target.previewUrl);
        contractUrlsRef.current = contractUrlsRef.current.filter(
          (url) => url !== target.previewUrl,
        );
      }
      return prev.filter((item) => item.tempId !== tempId);
    });
  }

  async function handleRemoveExistingContract(attachmentId: number) {
    try {
      await removeAttachment(attachmentId);
      setExistingContracts((prev) =>
        prev.filter((item) => item.id !== attachmentId),
      );
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'ไม่สามารถลบไฟล์หนังสือสัญญาได้',
      );
    }
  }

  function handleSelectType(nextType: InvestmentType) {
    if (nextType === type) {
      setTypeDropdownOpen(false);
      return;
    }

    const nextCfg = getInvestmentTypeConfig(nextType);
    const prevCfg = getInvestmentTypeConfig(type);
    setType(nextType);
    setTypeDropdownOpen(false);
    setModalError(null);

    if (nextType !== 'business') {
      setInitialRevenue('');
    }
    if (!nextCfg.showInitialExpenses) {
      setInitialExpenses('');
    }
    if (!nextCfg.showDetails) {
      setDetails('');
    }
    if (!nextCfg.showCollateral) setCollateral('');
    if (!nextCfg.showInterest) {
      setLendingMode('percent');
      setFixedRepaymentAmount('');
      setInterestRate('');
      setInterestMethod('');
    } else if (!prevCfg.showInterest) {
      setLendingMode('percent');
      setFixedRepaymentAmount('');
      setInterestRate('');
      setInterestMethod('');
    }
    if (!nextCfg.showDueAt) setDueAt('');
  }

  const editingLocksBusinessSwitch =
    editingItem !== null && hasRecordedActivity(editingItem);

  const selectedTypeConfig = getInvestmentTypeConfig(type);
  const interestModeOptions = useMemo(
    () => getInterestModeOptions(type),
    [type],
  );

  async function handleSave() {
    if (saving) return;

    setModalError(null);

    const cleanName = name.trim();
    if (!cleanName) {
      const cleanFieldLabel = selectedTypeConfig.nameLabel.replace(' *', '');
      setModalError(`กรุณาระบุ${cleanFieldLabel}`);
      return;
    }

    // Validate initial amount, expenses & date when creating a new investment
    let initialAmountSatang: number | null = null;
    let initialRevenueSatang = 0;
    let initialExpensesSatang = 0;
    let initialDateIso: string | null = null;

    if (editingItem === null) {
      if (type === 'business') {
        if (initialAmount.trim() === '') {
          setModalError('กรุณาระบุต้นทุนเริ่มต้น (ระบุ 0 หากยังไม่มีต้นทุน)');
          return;
        }
        const parsedCost = parseNonNegativeMoney(initialAmount);
        if (parsedCost === null) {
          setModalError('ต้นทุนเริ่มต้นต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
          return;
        }
        initialAmountSatang = parsedCost;

        const parsedRev = parseNonNegativeMoney(initialRevenue);
        if (parsedRev === null) {
          setModalError('รายรับเริ่มต้นต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
          return;
        }
        initialRevenueSatang = parsedRev;
      } else {
        const parsedAmt = parsePositiveMoney(initialAmount);
        if (parsedAmt === null) {
          const cleanAmountLabel = selectedTypeConfig.initialAmountLabel.replace(
            ' (บาท) *',
            '',
          );
          setModalError(`กรุณาระบุ${cleanAmountLabel}ให้ถูกต้อง (มากกว่า 0)`);
          return;
        }
        initialAmountSatang = parsedAmt;
      }

      if (selectedTypeConfig.showInitialExpenses) {
        const parsedExp = parseNonNegativeMoney(initialExpenses);
        if (parsedExp === null) {
          const cleanExpLabel = selectedTypeConfig.initialExpensesLabel.replace(
            ' (บาท)',
            '',
          );
          setModalError(`${cleanExpLabel}ต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป`);
          return;
        }
        initialExpensesSatang = parsedExp;
      }

      initialDateIso = validateIsoDateInput(initialDate);
      if (!initialDateIso) {
        setModalError('กรุณาเลือกวันที่ให้ถูกต้อง');
        return;
      }
    }

    if (editingItem && editingLocksBusinessSwitch) {
      const wasBusiness = editingItem.type === 'business';
      const nextIsBusiness = type === 'business';
      if (wasBusiness !== nextIsBusiness) {
        setModalError(
          'ไม่สามารถสลับประเภทระหว่างธุรกิจกับประเภทอื่นได้เมื่อมีรายการบันทึกอยู่แล้ว',
        );
        return;
      }
    }

    let parsedInterestRate: number | null = null;
    let parsedInterestMethod: string | null = null;

    if (selectedTypeConfig.showInterest) {
      if (lendingMode === 'none') {
        parsedInterestRate = 0;
        parsedInterestMethod = LENDING_INTEREST_METHOD_NONE;
      } else if (lendingMode === 'fixed_amount') {
        const parsedRepaymentSatang =
          parsePositiveMoney(fixedRepaymentAmount);
        if (parsedRepaymentSatang === null) {
          const cleanFixedLabel = selectedTypeConfig.fixedRepaymentLabel.replace(
            ' (บาท) *',
            '',
          );
          setModalError(`กรุณาระบุ${cleanFixedLabel}ให้ถูกต้อง (มากกว่า 0)`);
          return;
        }

        if (
          editingItem === null &&
          initialAmountSatang !== null &&
          parsedRepaymentSatang < initialAmountSatang
        ) {
          setModalError(
            `ยอด${selectedTypeConfig.repaymentVerb}ต้องไม่น้อยกว่ายอดเงินต้น`,
          );
          return;
        }

        parsedInterestRate = parsedRepaymentSatang / 100;
        parsedInterestMethod = LENDING_INTEREST_METHOD_FIXED;
      } else {
        const rawRate = interestRate.trim();
        if (rawRate !== '') {
          const numericRate = Number(rawRate.replace(/,/g, ''));
          if (!Number.isFinite(numericRate) || numericRate < 0) {
            setModalError('อัตราดอกเบี้ยต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
            return;
          }
          parsedInterestRate = numericRate;
        }
        parsedInterestMethod = interestMethod.trim() || null;
      }
    }

    let parsedDueAt: string | null = null;
    if (selectedTypeConfig.showDueAt) {
      const rawDue = dueAt.trim();
      if (rawDue !== '') {
        const dueIso = validateIsoDateInput(rawDue);
        if (!dueIso) {
          setModalError('กรุณาเลือกวันที่ครบกำหนดให้ถูกต้อง');
          return;
        }
        parsedDueAt = dueIso;
      }
    }

    setSaving(true);

    try {
      const input = {
        name: cleanName,
        type,
        counterparty: selectedTypeConfig.showCounterparty
          ? counterparty.trim() || null
          : null,
        collateral: selectedTypeConfig.showCollateral
          ? collateral.trim() || null
          : null,
        interestRate: selectedTypeConfig.showInterest
          ? parsedInterestRate
          : null,
        interestMethod: selectedTypeConfig.showInterest
          ? parsedInterestMethod
          : null,
        dueAt: selectedTypeConfig.showDueAt ? parsedDueAt : null,
        details: selectedTypeConfig.showDetails
          ? details.trim() || null
          : null,
        note: note.trim() || null,
      };

      let targetInvestmentId: number | null = editingItem?.id ?? null;

      if (editingItem?.id !== undefined) {
        await editInvestment(editingItem.id, input);
      } else {
        const created = await addInvestment(input);
        targetInvestmentId = created.id ?? null;

        if (created.id != null && initialDateIso) {
          try {
            if (type === 'business') {
              if ((initialAmountSatang ?? 0) > 0 || initialRevenueSatang > 0) {
                await addInvestmentBusinessRound(
                  {
                    investmentId: created.id,
                    roundName: 'รอบเริ่มต้น',
                    occurredAt: initialDateIso,
                    costAmount: initialAmountSatang ?? 0,
                    revenueAmount: initialRevenueSatang,
                    otherExpenses: 0,
                    note: null,
                  },
                  { syncToTransactions },
                );
              }
            } else if (initialAmountSatang && initialAmountSatang > 0) {
              await addInvestmentContribution(
                {
                  investmentId: created.id,
                  amount: initialAmountSatang,
                  saleAmount: null,
                  otherExpenses: initialExpensesSatang,
                  investedAt: initialDateIso,
                  note: type === 'stocks' ? note.trim() || null : 'ยอดเริ่มต้น',
                },
                { syncToTransactions },
              );
            }
          } catch (subErr) {
            setModalVisible(false);
            resetForm();
            await loadData(true);
            setScreenError(
              subErr instanceof Error
                ? `สร้างรายการลงทุนแล้ว แต่บันทึกยอดเริ่มต้นไม่สำเร็จ: ${subErr.message}`
                : 'สร้างรายการลงทุนแล้ว แต่บันทึกยอดเริ่มต้นไม่สำเร็จ',
            );
            return;
          }
        }
      }

      if (
        type === 'pawn' &&
        targetInvestmentId != null &&
        pendingContracts.length > 0
      ) {
        try {
          for (const item of pendingContracts) {
            await addAttachment({
              ownerType: 'investment',
              ownerId: targetInvestmentId,
              fileName: item.fileName,
              mimeType: item.mimeType,
              blob: item.file,
            });
          }
        } catch (attErr) {
          setModalVisible(false);
          resetForm();
          await loadData(true);
          setScreenError(
            attErr instanceof Error
              ? `บันทึกรายการรับจำนำแล้ว แต่แนบไฟล์สัญญาไม่ครบ: ${attErr.message}`
              : 'บันทึกรายการรับจำนำแล้ว แต่ไม่สามารถแนบไฟล์สัญญาบางรายการได้',
          );
          return;
        }
      }

      setModalVisible(false);
      resetForm();
      await loadData(true);
    } catch (err) {
      console.error('Save investment error:', err);
      setModalError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกข้อมูลการลงทุนได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget?.id || saving) return;

    setSaving(true);
    setScreenError(null);

    try {
      await removeInvestment(deleteTarget.id);
      setDeleteTarget(null);
      await loadData(true);
    } catch (err) {
      console.error('Delete investment error:', err);
      setDeleteTarget(null);
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถลบรายการลงทุนได้',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadData(true)}
            tintColor={COLORS.green}
          />
        }
      >
        <Text style={styles.eyebrow}>INVESTMENTS</Text>
        <Text style={styles.title}>การลงทุน</Text>
        <Text style={styles.subtitle}>
          ติดตามหุ้น รับจำนำ ธุรกิจ อสังหาริมทรัพย์ และสรุปผลตอบแทน (การให้ยืมเงินย้ายไปจัดการในหน้าหนี้สินแล้ว)
        </Text>

        {!!screenError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{screenError}</Text>
            <Pressable onPress={() => setScreenError(null)}>
              <Text style={styles.dismissErrorText}>ปิด</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>มูลค่าการลงทุนปัจจุบันรวม</Text>
          <Text style={styles.summaryMain}>
            ฿{formatMoney(portfolioSummary.totalCurrentValue)}
          </Text>

          <View style={styles.profitBadgeRow}>
            <Text
              style={[
                styles.profitBadgeText,
                {
                  color:
                    portfolioSummary.totalProfitLoss >= 0
                      ? COLORS.green
                      : COLORS.red,
                },
              ]}
            >
              กำไร/ขาดทุนสุทธิ{' '}
              {formatSignedMoney(portfolioSummary.totalProfitLoss)} (
              {portfolioSummary.returnPercentage >= 0 ? '+' : ''}
              {portfolioSummary.returnPercentage.toFixed(1)}%)
            </Text>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summarySmallLabel}>เงินลงทุน / ต้นทุนรวม</Text>
              <Text style={styles.summaryValue}>
                ฿{formatMoney(portfolioSummary.totalInvested)}
              </Text>
            </View>

            <View style={styles.summaryItem}>
              <Text style={styles.summarySmallLabel}>รับคืน / รายรับรวม</Text>
              <Text style={[styles.summaryValue, { color: COLORS.green }]}>
                ฿{formatMoney(portfolioSummary.totalReturned)}
              </Text>
            </View>

            <View style={styles.summaryItem}>
              <Text style={styles.summarySmallLabel}>ค่าใช้จ่ายอื่นรวม</Text>
              <Text style={[styles.summaryValue, { color: COLORS.amber }]}>
                ฿{formatMoney(portfolioSummary.totalExpenses)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            รายการลงทุน ({filteredItems.length})
          </Text>

          <Pressable onPress={openAddForm} style={styles.addButton}>
            <Text style={styles.addButtonText}>+ เพิ่มการลงทุน</Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Pressable
            onPress={() => setFilter('all')}
            style={[
              styles.filterButton,
              filter === 'all' && styles.filterButtonActive,
            ]}
          >
            <Text
              style={[
                styles.filterText,
                filter === 'all' && styles.filterTextActive,
              ]}
            >
              ทั้งหมด ({items.length})
            </Text>
          </Pressable>

          {(items.some((i) => i.type === 'lending')
            ? INVESTMENT_TYPE_LIST
            : ACTIVE_INVESTMENT_TYPE_LIST
          ).map((option) => {
            const active = filter === option.value;
            const count = items.filter(
              (item) => item.type === option.value,
            ).length;

            return (
              <Pressable
                key={option.value}
                onPress={() => setFilter(option.value)}
                style={[
                  styles.filterButton,
                  active && styles.filterButtonActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    active && styles.filterTextActive,
                  ]}
                >
                  {option.value === 'lending'
                    ? `${option.label} (เดิม)`
                    : option.label}{' '}
                  ({count})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading ? (
          <ActivityIndicator
            color={COLORS.green}
            size="large"
            style={styles.loader}
          />
        ) : filteredItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>ยังไม่มีรายการลงทุน</Text>
            <Text style={styles.emptyText}>
              กดปุ่ม "+ เพิ่มการลงทุน" เพื่อเริ่มติดตามพอร์ตและผลตอบแทน
            </Text>
          </View>
        ) : (
          filteredItems.map((item, index) => {
            const cfg = getInvestmentTypeConfig(item.type);
            const isPositive = item.summary.profitLoss >= 0;
            const isBusiness = item.type === 'business';
            const dueStatus = cfg.showDueAt
              ? getDueStatusInfo(item.dueAt, item.summary.outstanding)
              : null;
            const isSettled =
              !isBusiness &&
              item.summary.totalInvested > 0 &&
              item.summary.outstanding === 0;

            const metaParts: string[] = [];
            if (cfg.showCounterparty && item.counterparty) {
              metaParts.push(`${cfg.counterpartyLabel}: ${item.counterparty}`);
            }
            if (cfg.showCollateral && item.collateral) {
              metaParts.push(`${cfg.collateralLabel}: ${item.collateral}`);
            }
            if (cfg.showInterest) {
              const interestInfo = getLendingInterestDisplayInfo(
                item.interestRate,
                item.interestMethod,
                item.summary.totalInvested,
                item.type,
              );
              if (interestInfo.cardSummary) {
                metaParts.push(interestInfo.cardSummary);
              }
            }
            if (cfg.showDueAt && item.dueAt) {
              metaParts.push(`${cfg.dueAtLabel}: ${formatDate(item.dueAt)}`);
            }

            return (
              <Pressable
                key={item.id ?? index}
                style={styles.investmentCard}
                onPress={() => {
                  if (item.id == null) return;
                  router.push({
                    pathname: '/investment/[id]',
                    params: { id: String(item.id) },
                  } as never);
                }}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.cardInfo}>
                    <View style={styles.titleRow}>
                      <Text style={styles.investmentName}>{item.name}</Text>
                      <View
                        style={[
                          styles.typeBadge,
                          { borderColor: cfg.color },
                        ]}
                      >
                        <Text
                          style={[
                            styles.typeBadgeText,
                            { color: cfg.color },
                          ]}
                        >
                          {cfg.label}
                        </Text>
                      </View>

                      {dueStatus ? (
                        <View
                          style={[
                            styles.statusPill,
                            dueStatus.tone === 'overdue'
                              ? styles.statusPillOverdue
                              : styles.statusPillSoon,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusPillText,
                              {
                                color:
                                  dueStatus.tone === 'overdue'
                                    ? COLORS.red
                                    : COLORS.amber,
                              },
                            ]}
                          >
                            {dueStatus.text}
                          </Text>
                        </View>
                      ) : isSettled && cfg.settledBadgeLabel ? (
                        <View
                          style={[styles.statusPill, styles.statusPillSettled]}
                        >
                          <Text
                            style={[
                              styles.statusPillText,
                              { color: COLORS.green },
                            ]}
                          >
                            {cfg.settledBadgeLabel}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {metaParts.length > 0 && (
                      <Text style={styles.metaText}>
                        {metaParts.join(' · ')}
                      </Text>
                    )}

                    {item.note ? (
                      <Text style={styles.noteText} numberOfLines={2}>
                        {item.note}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.valueRow}>
                  <View>
                    <Text style={styles.metricLabel}>มูลค่าปัจจุบัน</Text>
                    <Text style={styles.currentValue}>
                      ฿{formatMoney(item.summary.currentValue)}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.metricLabel}>กำไร / ขาดทุน</Text>
                    <Text
                      style={[
                        styles.profitLossValue,
                        { color: isPositive ? COLORS.green : COLORS.red },
                      ]}
                    >
                      {formatSignedMoney(item.summary.profitLoss)}
                    </Text>
                    <Text
                      style={[
                        styles.returnPctText,
                        { color: isPositive ? COLORS.green : COLORS.red },
                      ]}
                    >
                      {item.summary.returnPercentage >= 0 ? '+' : ''}
                      {item.summary.returnPercentage.toFixed(1)}%
                    </Text>
                  </View>
                </View>

                <View style={styles.cardDetails}>
                  <Text style={styles.detailText}>
                    {cfg.investedLabel} ฿
                    {formatMoney(item.summary.totalInvested)}
                  </Text>
                  {!isBusiness && item.summary.outstanding > 0 && (
                    <Text style={styles.detailText}>
                      {cfg.outstandingLabel} ฿
                      {formatMoney(item.summary.outstanding)}
                    </Text>
                  )}
                  <Text style={styles.detailText}>
                    {cfg.returnedLabel} ฿
                    {formatMoney(item.summary.totalReturned)}
                  </Text>
                  {item.summary.totalExpenses > 0 && (
                    <Text style={styles.detailText}>
                      {cfg.expensesLabel} ฿
                      {formatMoney(item.summary.totalExpenses)}
                    </Text>
                  )}
                </View>

                <View style={styles.actions}>
                  <Text style={styles.openHint}>{cfg.openHintLabel}</Text>

                  <View style={styles.actionButtons}>
                    <Pressable
                      onPress={(event) => {
                        event.stopPropagation();
                        openEditForm(item);
                      }}
                      style={styles.editButton}
                    >
                      <Text style={styles.editButtonText}>แก้ไข</Text>
                    </Pressable>

                    <Pressable
                      onPress={(event) => {
                        event.stopPropagation();
                        setDeleteTarget(item);
                      }}
                      style={styles.deleteButton}
                    >
                      <Text style={styles.deleteButtonText}>ลบ</Text>
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editingItem ? 'แก้ไขการลงทุน' : 'เพิ่มการลงทุนใหม่'}
                </Text>
                <Pressable onPress={closeModal} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>ประเภทการลงทุน *</Text>
              <Pressable
                onPress={() => setTypeDropdownOpen((prev) => !prev)}
                style={[
                  styles.dropdownTrigger,
                  typeDropdownOpen && styles.dropdownTriggerOpen,
                ]}
              >
                <Text style={styles.dropdownTriggerText}>
                  {selectedTypeConfig.label}
                </Text>
                <Text style={styles.dropdownChevron}>
                  {typeDropdownOpen ? '▴' : '▾'}
                </Text>
              </Pressable>

              <Text style={styles.typeDescription}>
                {selectedTypeConfig.description}
              </Text>

              {typeDropdownOpen && (
                <View style={styles.dropdownMenu}>
                  {(editingItem?.type === 'lending'
                    ? INVESTMENT_TYPE_LIST
                    : ACTIVE_INVESTMENT_TYPE_LIST
                  ).map((option, idx, list) => {
                    const active = type === option.value;
                    const disabledOption =
                      editingItem !== null &&
                      editingLocksBusinessSwitch &&
                      (editingItem.type === 'business') !==
                        (option.value === 'business');

                    return (
                      <Pressable
                        key={option.value}
                        disabled={disabledOption}
                        onPress={() => handleSelectType(option.value)}
                        style={[
                          styles.dropdownItem,
                          idx === list.length - 1 && styles.dropdownItemLast,
                          active && styles.dropdownItemActive,
                          disabledOption && { opacity: 0.4 },
                        ]}
                      >
                        <Text
                          style={[
                            styles.dropdownItemText,
                            active && styles.dropdownItemTextActive,
                          ]}
                        >
                          {option.label}
                        </Text>
                        {active && <Text style={styles.dropdownCheck}>✓</Text>}
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {editingLocksBusinessSwitch && (
                <Text style={styles.helperText}>
                  มีรายการย่อยบันทึกไว้แล้ว จึงไม่สามารถสลับข้ามระหว่างประเภทธุรกิจกับประเภทอื่นได้
                </Text>
              )}

              <Text style={styles.fieldLabel}>
                {selectedTypeConfig.nameLabel}
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={selectedTypeConfig.namePlaceholder}
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />

              {editingItem === null ? (
                <>
                  <Text style={styles.fieldLabel}>
                    {selectedTypeConfig.initialAmountLabel}
                  </Text>
                  <TextInput
                    value={initialAmount}
                    onChangeText={setInitialAmount}
                    placeholder="0.00"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />

                  {type === 'business' ? (
                    <>
                      <Text style={styles.fieldLabel}>
                        รายรับเริ่มต้น (บาท) (ไม่บังคับ)
                      </Text>
                      <TextInput
                        value={initialRevenue}
                        onChangeText={setInitialRevenue}
                        placeholder="0.00"
                        placeholderTextColor={COLORS.muted}
                        keyboardType="decimal-pad"
                        style={styles.input}
                      />
                    </>
                  ) : selectedTypeConfig.showInitialExpenses ? (
                    <>
                      <Text style={styles.fieldLabel}>
                        {selectedTypeConfig.initialExpensesLabel}
                      </Text>
                      <TextInput
                        value={initialExpenses}
                        onChangeText={setInitialExpenses}
                        placeholder={
                          selectedTypeConfig.initialExpensesPlaceholder
                        }
                        placeholderTextColor={COLORS.muted}
                        keyboardType="decimal-pad"
                        style={styles.input}
                      />
                    </>
                  ) : null}

                  <View style={styles.dateLabelRow}>
                    <Text style={styles.fieldLabelInline}>
                      {selectedTypeConfig.initialDateLabel}
                    </Text>
                    <Pressable
                      onPress={() => setInitialDate(getToday())}
                      style={styles.clearDateButton}
                    >
                      <Text style={styles.todayShortcutText}>วันนี้</Text>
                    </Pressable>
                  </View>

                  {Platform.OS === 'web' ? (
                    React.createElement('input', {
                      type: 'date',
                      value: initialDate,
                      onChange: (event: { target: { value: string } }) => {
                        if (event.target.value) {
                          setInitialDate(event.target.value);
                        }
                      },
                      style: {
                        width: '100%',
                        boxSizing: 'border-box',
                        backgroundColor: COLORS.input,
                        color: COLORS.text,
                        border: `1px solid ${COLORS.border}`,
                        borderRadius: 10,
                        padding: '12px 13px',
                        fontSize: 14,
                        fontFamily: 'inherit',
                        outline: 'none',
                        colorScheme: 'dark',
                        cursor: 'pointer',
                      },
                    })
                  ) : (
                    <TextInput
                      value={initialDate}
                      onChangeText={setInitialDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={COLORS.muted}
                      style={styles.input}
                    />
                  )}
                </>
              ) : (
                <Text style={styles.editAmountHint}>
                  * หากต้องการเพิ่มหรือแก้ไขยอดเงินลงทุน / รอบธุรกิจ ให้แตะที่การ์ดรายการเพื่อเข้าไปจัดการในหน้ารายละเอียด
                </Text>
              )}

              {selectedTypeConfig.showCounterparty && (
                <>
                  <Text style={styles.fieldLabel}>
                    {selectedTypeConfig.counterpartyLabel}
                  </Text>
                  <TextInput
                    value={counterparty}
                    onChangeText={setCounterparty}
                    placeholder={selectedTypeConfig.counterpartyPlaceholder}
                    placeholderTextColor={COLORS.muted}
                    style={styles.input}
                  />
                </>
              )}

              {selectedTypeConfig.showCollateral && (
                <>
                  <Text style={styles.fieldLabel}>
                    {selectedTypeConfig.collateralLabel}
                  </Text>
                  <TextInput
                    value={collateral}
                    onChangeText={setCollateral}
                    placeholder={selectedTypeConfig.collateralPlaceholder}
                    placeholderTextColor={COLORS.muted}
                    style={styles.input}
                  />
                </>
              )}

              {selectedTypeConfig.showInterest && (
                <>
                  <Text style={styles.fieldLabel}>รูปแบบการคิดผลตอบแทน</Text>
                  <View style={styles.lendingModeRow}>
                    {interestModeOptions.map((option) => {
                      const active = lendingMode === option.value;
                      return (
                        <Pressable
                          key={option.value}
                          onPress={() => {
                            setLendingMode(option.value);
                            setModalError(null);
                          }}
                          style={[
                            styles.lendingModeButton,
                            active && styles.lendingModeButtonActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.lendingModeText,
                              active && styles.lendingModeTextActive,
                            ]}
                          >
                            {option.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={styles.typeDescription}>
                    {
                      interestModeOptions.find((o) => o.value === lendingMode)
                        ?.hint
                    }
                  </Text>

                  {lendingMode === 'percent' && (
                    <>
                      <View style={styles.twoColRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.fieldLabel}>
                            {selectedTypeConfig.interestRateLabel}
                          </Text>
                          <TextInput
                            value={interestRate}
                            onChangeText={setInterestRate}
                            placeholder={
                              selectedTypeConfig.interestRatePlaceholder
                            }
                            placeholderTextColor={COLORS.muted}
                            keyboardType="decimal-pad"
                            style={styles.input}
                          />
                        </View>

                        <View style={{ flex: 1 }}>
                          <Text style={styles.fieldLabel}>
                            {selectedTypeConfig.interestMethodLabel}
                          </Text>
                          <TextInput
                            value={interestMethod}
                            onChangeText={setInterestMethod}
                            placeholder={
                              selectedTypeConfig.interestMethodPlaceholder
                            }
                            placeholderTextColor={COLORS.muted}
                            style={styles.input}
                          />
                        </View>
                      </View>

                      {selectedTypeConfig.interestMethodPresets.length > 0 && (
                        <View style={styles.presetRow}>
                          {selectedTypeConfig.interestMethodPresets.map(
                            (preset) => (
                              <Pressable
                                key={preset}
                                onPress={() => setInterestMethod(preset)}
                                style={[
                                  styles.presetChip,
                                  interestMethod === preset &&
                                    styles.presetChipActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.presetChipText,
                                    interestMethod === preset &&
                                      styles.presetChipTextActive,
                                  ]}
                                >
                                  {preset}
                                </Text>
                              </Pressable>
                            ),
                          )}
                        </View>
                      )}

                      {(() => {
                        const rawRate = interestRate.trim();
                        if (!rawRate) return null;
                        const numericRate = Number(rawRate.replace(/,/g, ''));
                        const baseSatang =
                          editingItem === null
                            ? parsePositiveMoney(initialAmount)
                            : editingItem.summary.totalInvested > 0
                              ? editingItem.summary.totalInvested
                              : null;
                        if (baseSatang === null) return null;
                        const extraFeeSatang =
                          type === 'pawn'
                            ? editingItem === null
                              ? (parseNonNegativeMoney(initialExpenses) ?? 0)
                              : editingItem.summary.totalExpenses
                            : 0;
                        const preview = buildPercentInterestPreview(
                          baseSatang,
                          numericRate,
                          interestMethod,
                          selectedTypeConfig.repaymentVerb,
                          extraFeeSatang,
                        );
                        if (!preview) return null;
                        return (
                          <View style={styles.lendingSummaryBox}>
                            <Text style={styles.lendingSummaryTitle}>
                              {preview.title}
                            </Text>
                            <Text style={styles.lendingSummaryText}>
                              {preview.detail}
                            </Text>
                          </View>
                        );
                      })()}
                    </>
                  )}

                  {lendingMode === 'none' && (
                    <View style={styles.lendingSummaryBox}>
                      <Text style={styles.lendingSummaryTitle}>
                        {type === 'pawn'
                          ? 'ไม่คิดเพิ่ม (รับจำนำเท่าไหร่ไถ่เท่านั้น)'
                          : 'ไม่คิดเพิ่ม (ยืมเท่าไหร่คืนเท่านั้น)'}
                      </Text>
                      <Text style={styles.lendingSummaryText}>
                        {(() => {
                          const baseSatang =
                            editingItem === null
                              ? parsePositiveMoney(initialAmount)
                              : editingItem.summary.totalInvested > 0
                                ? editingItem.summary.totalInvested
                                : null;
                          const extraFeeSatang =
                            type === 'pawn'
                              ? editingItem === null
                                ? (parseNonNegativeMoney(initialExpenses) ?? 0)
                                : editingItem.summary.totalExpenses
                              : 0;

                          if (baseSatang !== null) {
                            const totalSatang = baseSatang + extraFeeSatang;
                            if (extraFeeSatang > 0) {
                              return `ยอด${selectedTypeConfig.repaymentVerb}รวมทั้งหมด: ฿${formatMoney(totalSatang)} (เงินต้น ฿${formatMoney(baseSatang)} + ค่าใช้จ่ายอื่น ฿${formatMoney(extraFeeSatang)})`;
                            }
                            return `ยอด${selectedTypeConfig.repaymentVerb}ทั้งหมด: ฿${formatMoney(baseSatang)} (ดอกเบี้ย ฿0.00)`;
                          }
                          return type === 'pawn'
                            ? 'ไม่คิดดอกเบี้ยรับจำนำเพิ่มเติม ไถ่ถอนเฉพาะเงินต้น (รวมค่าใช้จ่ายอื่นหากมี)'
                            : 'ไม่คิดดอกเบี้ยหรือค่าตอบแทนเพิ่มเติม ผู้กู้คืนเฉพาะเงินต้นตามจำนวนที่ยืม';
                        })()}
                      </Text>
                    </View>
                  )}

                  {lendingMode === 'fixed_amount' && (
                    <>
                      <Text style={styles.fieldLabel}>
                        {selectedTypeConfig.fixedRepaymentLabel}
                      </Text>
                      <TextInput
                        value={fixedRepaymentAmount}
                        onChangeText={setFixedRepaymentAmount}
                        placeholder={
                          selectedTypeConfig.fixedRepaymentPlaceholder
                        }
                        placeholderTextColor={COLORS.muted}
                        keyboardType="decimal-pad"
                        style={styles.input}
                      />

                      {(() => {
                        const repaymentSatang =
                          parsePositiveMoney(fixedRepaymentAmount);
                        const baseSatang =
                          editingItem === null
                            ? parsePositiveMoney(initialAmount)
                            : editingItem.summary.totalInvested > 0
                              ? editingItem.summary.totalInvested
                              : null;
                        const extraFeeSatang =
                          type === 'pawn'
                            ? editingItem === null
                              ? (parseNonNegativeMoney(initialExpenses) ?? 0)
                              : editingItem.summary.totalExpenses
                            : 0;

                        if (repaymentSatang === null) return null;

                        const diffSatang =
                          baseSatang !== null
                            ? repaymentSatang - baseSatang
                            : null;
                        const isUnder = diffSatang !== null && diffSatang < 0;
                        const grandTotalSatang =
                          repaymentSatang + extraFeeSatang;

                        return (
                          <View style={styles.lendingSummaryBox}>
                            <Text style={styles.lendingSummaryTitle}>
                              สรุปยอด{selectedTypeConfig.repaymentVerb}ที่กำหนด
                            </Text>
                            <Text
                              style={[
                                styles.lendingSummaryText,
                                isUnder && { color: COLORS.red },
                              ]}
                            >
                              {baseSatang !== null
                                ? `เงินต้น ฿${formatMoney(baseSatang)} → ${selectedTypeConfig.repaymentVerb} ฿${formatMoney(repaymentSatang)}${
                                    diffSatang !== null && diffSatang >= 0
                                      ? ` (คิดเพิ่ม +฿${formatMoney(diffSatang)})`
                                      : ' (น้อยกว่ายอดเงินต้น)'
                                  }${
                                    extraFeeSatang > 0
                                      ? ` + ค่าใช้จ่ายอื่น ฿${formatMoney(extraFeeSatang)} = รวมต้องจ่าย ฿${formatMoney(grandTotalSatang)}`
                                      : ''
                                  }`
                                : `ยอด${selectedTypeConfig.repaymentVerb}ที่กำหนดทั้งหมด: ฿${formatMoney(grandTotalSatang)}${
                                    extraFeeSatang > 0
                                      ? ` (รวมค่าใช้จ่ายอื่น ฿${formatMoney(extraFeeSatang)})`
                                      : ''
                                  }`}
                            </Text>
                          </View>
                        );
                      })()}
                    </>
                  )}
                </>
              )}

              {selectedTypeConfig.showDueAt && (
                <>
                  <View style={styles.dateLabelRow}>
                    <Text style={styles.fieldLabelInline}>
                      {selectedTypeConfig.dueAtLabel}
                    </Text>
                    {!!dueAt && (
                      <Pressable
                        onPress={() => setDueAt('')}
                        style={styles.clearDateButton}
                      >
                        <Text style={styles.clearDateText}>ล้างวันที่</Text>
                      </Pressable>
                    )}
                  </View>

                  {Platform.OS === 'web' ? (
                    React.createElement('input', {
                      type: 'date',
                      value: dueAt,
                      onChange: (event: { target: { value: string } }) => {
                        setDueAt(event.target.value);
                      },
                      style: {
                        width: '100%',
                        boxSizing: 'border-box',
                        backgroundColor: COLORS.input,
                        color: COLORS.text,
                        border: `1px solid ${COLORS.border}`,
                        borderRadius: 10,
                        padding: '12px 13px',
                        fontSize: 14,
                        fontFamily: 'inherit',
                        outline: 'none',
                        colorScheme: 'dark',
                        cursor: 'pointer',
                      },
                    })
                  ) : (
                    <TextInput
                      value={dueAt}
                      onChangeText={setDueAt}
                      placeholder="YYYY-MM-DD (ไม่บังคับ)"
                      placeholderTextColor={COLORS.muted}
                      style={styles.input}
                    />
                  )}
                </>
              )}

              {selectedTypeConfig.showDetails && (
                <>
                  <Text style={styles.fieldLabel}>
                    {selectedTypeConfig.detailsLabel}
                  </Text>
                  <TextInput
                    value={details}
                    onChangeText={setDetails}
                    placeholder={selectedTypeConfig.detailsPlaceholder}
                    placeholderTextColor={COLORS.muted}
                    multiline
                    style={[styles.input, styles.noteInput]}
                  />
                </>
              )}

              {type === 'pawn' && (
                <View style={styles.contractSection}>
                  <View style={styles.contractHeader}>
                    <Text style={styles.fieldLabelInline}>
                      หนังสือสัญญาจำนำ (รูปภาพ / PDF)
                    </Text>
                    <Pressable
                      onPress={handlePickContractFiles}
                      disabled={saving}
                      style={styles.contractPickButton}
                    >
                      <Text style={styles.contractPickButtonText}>
                        + แนบหนังสือสัญญา
                      </Text>
                    </Pressable>
                  </View>

                  {existingContracts.length === 0 &&
                  pendingContracts.length === 0 ? (
                    <Text style={styles.contractEmptyHint}>
                      สามารถแนบรูปถ่ายหนังสือสัญญาหรือไฟล์ PDF ได้หลายไฟล์
                    </Text>
                  ) : (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.contractThumbRow}
                    >
                      {existingContracts.map((item) => {
                        const isImage = item.mimeType.startsWith('image/');
                        return (
                          <View
                            key={`saved-${item.id}`}
                            style={styles.contractThumbCard}
                          >
                            {isImage && item.previewUrl ? (
                              <Image
                                source={{ uri: item.previewUrl }}
                                style={styles.contractThumbImage}
                                resizeMode="cover"
                              />
                            ) : (
                              <View style={styles.contractPdfThumb}>
                                <Text style={styles.contractPdfLabel}>PDF</Text>
                                <Text style={styles.contractPdfSize}>
                                  {formatFileSize(item.size)}
                                </Text>
                              </View>
                            )}
                            <Pressable
                              onPress={() =>
                                void handleRemoveExistingContract(item.id)
                              }
                              style={styles.contractRemoveBadge}
                            >
                              <Text style={styles.contractRemoveText}>×</Text>
                            </Pressable>
                            <Text
                              style={styles.contractThumbName}
                              numberOfLines={1}
                            >
                              {item.fileName}
                            </Text>
                          </View>
                        );
                      })}

                      {pendingContracts.map((item) => {
                        const isImage = item.mimeType.startsWith('image/');
                        return (
                          <View
                            key={item.tempId}
                            style={styles.contractThumbCard}
                          >
                            {isImage && item.previewUrl ? (
                              <Image
                                source={{ uri: item.previewUrl }}
                                style={styles.contractThumbImage}
                                resizeMode="cover"
                              />
                            ) : (
                              <View style={styles.contractPdfThumb}>
                                <Text style={styles.contractPdfLabel}>PDF</Text>
                                <Text style={styles.contractPdfSize}>
                                  {formatFileSize(item.size)}
                                </Text>
                              </View>
                            )}
                            <Pressable
                              onPress={() => removePendingContract(item.tempId)}
                              style={styles.contractRemoveBadge}
                            >
                              <Text style={styles.contractRemoveText}>×</Text>
                            </Pressable>
                            <Text
                              style={styles.contractThumbName}
                              numberOfLines={1}
                            >
                              {item.fileName}
                            </Text>
                          </View>
                        );
                      })}
                    </ScrollView>
                  )}
                </View>
              )}

              <Text style={styles.fieldLabel}>หมายเหตุ</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="บันทึกช่วยจำ (ไม่บังคับ)"
                placeholderTextColor={COLORS.muted}
                multiline
                style={[styles.input, styles.noteInput]}
              />

              {editingItem === null && (
                <SyncTransactionToggle
                  value={syncToTransactions}
                  onChange={setSyncToTransactions}
                  disabled={saving}
                  hint={
                    type === 'business'
                      ? 'บันทึกต้นทุนเป็นรายจ่ายและรายรับเริ่มต้นเป็นรายรับในหน้ารายรับ-รายจ่าย (ปิดได้หากบันทึกยอดเก่า)'
                      : 'บันทึกยอดเงินลงทุนเริ่มต้นเป็นรายจ่ายในหน้ารายรับ-รายจ่าย (ปิดได้หากบันทึกยอดเก่า)'
                  }
                />
              )}

              {!!modalError && (
                <Text style={styles.errorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={closeModal}
                  disabled={saving}
                  style={styles.cancelButton}
                >
                  <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleSave()}
                  disabled={saving}
                  style={styles.saveButton}
                >
                  <Text style={styles.saveButtonText}>
                    {saving ? 'กำลังบันทึก...' : 'บันทึก'}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={deleteTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saving) setDeleteTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>ยืนยันการลบการลงทุน</Text>
            <Text style={styles.confirmText}>
              ต้องการลบรายการ "{deleteTarget?.name}" หรือไม่?
            </Text>
            <Text style={styles.confirmWarning}>
              ประวัติเงินลงทุนย่อยและรอบธุรกิจทั้งหมดของรายการนี้จะถูกลบไปด้วย
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeleteTarget(null)}
                disabled={saving}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleConfirmDelete()}
                disabled={saving}
                style={styles.deleteConfirmButton}
              >
                <Text style={styles.deleteConfirmText}>
                  {saving ? 'กำลังลบ...' : 'ยืนยันลบ'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: '10%',
    paddingBottom: 60,
  },
  backText: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 14,
  },
  eyebrow: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.2,
    marginBottom: 6,
  },
  title: {
    color: COLORS.text,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 5,
    marginBottom: 22,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#160A0D',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 16,
  },
  errorBannerText: {
    color: '#FECACA',
    fontSize: 13,
    flex: 1,
  },
  dismissErrorText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '700',
  },
  summaryCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
    marginBottom: 26,
  },
  summaryLabel: {
    color: COLORS.muted,
    fontSize: 12,
  },
  summaryMain: {
    color: COLORS.text,
    fontSize: 32,
    fontWeight: '600',
    marginTop: 8,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  profitBadgeRow: {
    marginTop: 8,
  },
  profitBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  summaryDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 18,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  summaryItem: {
    flex: 1,
    minWidth: 110,
  },
  summarySmallLabel: {
    color: COLORS.muted,
    fontSize: 12,
  },
  summaryValue: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 5,
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 12,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
  },
  addButton: {
    backgroundColor: COLORS.gold,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  addButtonText: {
    color: '#000000',
    fontWeight: '700',
    fontSize: 12,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 16,
  },
  filterButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterButtonActive: {
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    borderColor: 'rgba(212, 175, 55, 0.38)',
  },
  filterText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  filterTextActive: {
    color: COLORS.gold,
    fontWeight: '700',
  },
  loader: {
    marginTop: 40,
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 32,
    alignItems: 'center',
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '600',
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center',
  },
  investmentCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  cardInfo: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  investmentName: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
  },
  typeBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    backgroundColor: COLORS.input,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusPillOverdue: {
    borderColor: 'rgba(244, 63, 94, 0.45)',
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
  },
  statusPillSoon: {
    borderColor: 'rgba(245, 158, 11, 0.45)',
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
  },
  statusPillSettled: {
    borderColor: 'rgba(52, 211, 153, 0.4)',
    backgroundColor: 'rgba(52, 211, 153, 0.12)',
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  metaText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 6,
    lineHeight: 18,
  },
  noteText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 4,
  },
  valueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: 14,
    gap: 12,
  },
  metricLabel: {
    color: COLORS.muted,
    fontSize: 11,
  },
  currentValue: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 4,
  },
  profitLossValue: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  returnPctText: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  cardDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  detailText: {
    color: COLORS.muted,
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  openHint: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '600',
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  editButton: {
    borderColor: COLORS.border,
    borderWidth: 1,
    backgroundColor: COLORS.input,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 14,
  },
  editButtonText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '600',
  },
  deleteButton: {
    borderColor: 'rgba(244, 63, 94, 0.35)',
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 14,
  },
  deleteButtonText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    backgroundColor: '#0D0D11',
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  confirmCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#0D0D11',
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
  },
  closeButton: {
    color: COLORS.muted,
    fontSize: 18,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  fieldLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 7,
    marginTop: 14,
  },
  fieldLabelInline: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  typeDescription: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 6,
  },
  editAmountHint: {
    color: COLORS.blue,
    fontSize: 11,
    marginTop: 12,
    lineHeight: 17,
  },
  input: {
    backgroundColor: COLORS.input,
    color: COLORS.text,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  noteInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  contractSection: {
    marginTop: 14,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
  },
  contractHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  contractPickButton: {
    backgroundColor: 'rgba(232, 204, 111, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 111, 0.4)',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  contractPickButtonText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
  },
  contractEmptyHint: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 8,
  },
  contractThumbRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  contractThumbCard: {
    width: 82,
    position: 'relative',
  },
  contractThumbImage: {
    width: 82,
    height: 82,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  contractPdfThumb: {
    width: 82,
    height: 82,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 111, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  contractPdfLabel: {
    color: COLORS.gold,
    fontSize: 14,
    fontWeight: '800',
  },
  contractPdfSize: {
    color: COLORS.muted,
    fontSize: 10,
  },
  contractRemoveBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderWidth: 1,
    borderColor: COLORS.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contractRemoveText: {
    color: COLORS.red,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 15,
  },
  contractThumbName: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  lendingModeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  lendingModeButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lendingModeButtonActive: {
    backgroundColor: 'rgba(212, 175, 55, 0.14)',
    borderColor: 'rgba(212, 175, 55, 0.45)',
  },
  lendingModeText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  lendingModeTextActive: {
    color: COLORS.gold,
    fontWeight: '700',
  },
  lendingSummaryBox: {
    marginTop: 10,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.28)',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 4,
  },
  lendingSummaryTitle: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '700',
  },
  lendingSummaryText: {
    color: COLORS.text,
    fontSize: 12,
    lineHeight: 18,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  presetChip: {
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  presetChipActive: {
    borderColor: COLORS.green,
    backgroundColor: '#34D39918',
  },
  presetChipText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  presetChipTextActive: {
    color: COLORS.green,
    fontWeight: '700',
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  dropdownTriggerOpen: {
    borderColor: COLORS.green,
  },
  dropdownTriggerText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '600',
  },
  dropdownChevron: {
    color: COLORS.muted,
    fontSize: 14,
  },
  dropdownMenu: {
    marginTop: 6,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  dropdownItemLast: {
    borderBottomWidth: 0,
  },
  dropdownItemActive: {
    backgroundColor: '#34D39918',
  },
  dropdownItemText: {
    color: COLORS.text,
    fontSize: 14,
  },
  dropdownItemTextActive: {
    color: COLORS.green,
    fontWeight: '700',
  },
  dropdownCheck: {
    color: COLORS.green,
    fontSize: 14,
    fontWeight: '800',
  },
  helperText: {
    color: COLORS.amber,
    fontSize: 11,
    marginTop: 6,
    lineHeight: 16,
  },
  dateLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 7,
  },
  clearDateButton: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  clearDateText: {
    color: COLORS.muted,
    fontSize: 11,
  },
  todayShortcutText: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 22,
  },
  cancelButton: {
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 16,
  },
  cancelButtonText: {
    color: COLORS.text,
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: COLORS.gold,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 20,
  },
  saveButtonText: {
    color: '#000000',
    fontWeight: '700',
  },
  deleteConfirmButton: {
    backgroundColor: '#BE123C',
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 18,
  },
  deleteConfirmText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  confirmText: {
    color: COLORS.text,
    fontSize: 14,
    lineHeight: 22,
    marginTop: 14,
  },
  confirmWarning: {
    color: COLORS.red,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 8,
  },
  errorText: {
    color: COLORS.red,
    fontSize: 12,
    marginTop: 12,
  },
});

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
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

import { SyncTransactionToggle } from '../../../src/components/SyncTransactionToggle';
import { hasLinkedTransaction } from '../../../src/services/transaction-links';
import {
  addAttachment,
  createAttachmentUrl,
  getAttachmentsForOwner,
  removeAttachment,
  revokeAttachmentUrl,
} from '../../../src/services/attachments';

import {
  addInvestmentBusinessRound,
  addInvestmentContribution,
  editInvestmentBusinessRound,
  editInvestmentContribution,
  getInvestment,
  getInvestmentBusinessRoundHistory,
  getInvestmentContributionHistory,
  getInvestmentSummary,
  removeInvestmentBusinessRound,
  removeInvestmentContribution,
  type InvestmentSummary,
} from '../../../src/services/investments';

import {
  buildPercentInterestPreview,
  getDueStatusInfo,
  getInvestmentTypeConfig,
  getLendingInterestDisplayInfo,
  getRepaymentSuggestions,
} from '../../../src/constants/investment-types';

import type { Investment } from '../../../src/db/repositories/investments';
import type { InvestmentContribution } from '../../../src/db/repositories/investment-contributions';
import type { InvestmentBusinessRound } from '../../../src/db/repositories/investment-business-rounds';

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
    month: 'long',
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

function shiftDateString(dateStr: string, deltaDays: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? new Date(`${dateStr}T12:00:00`)
    : new Date();

  if (Number.isNaN(base.getTime())) {
    return getToday();
  }

  base.setDate(base.getDate() + deltaDays);

  const year = base.getFullYear();
  const month = String(base.getMonth() + 1).padStart(2, '0');
  const day = String(base.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function toDateInput(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return getToday();
  }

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

interface ContractFileItem {
  id: number;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  previewUrl: string | null;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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

export default function InvestmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const investmentId = Number(id);

  const [investment, setInvestment] = useState<Investment | null>(null);
  const [summary, setSummary] = useState<InvestmentSummary | null>(null);
  const [contributions, setContributions] = useState<InvestmentContribution[]>(
    [],
  );
  const [rounds, setRounds] = useState<InvestmentBusinessRound[]>([]);
  const [contracts, setContracts] = useState<ContractFileItem[]>([]);
  const [uploadingContract, setUploadingContract] = useState(false);
  const [previewContract, setPreviewContract] =
    useState<ContractFileItem | null>(null);
  const [deleteContractTarget, setDeleteContractTarget] =
    useState<ContractFileItem | null>(null);

  const contractUrlsRef = useRef<string[]>([]);

  const revokeContractUrls = useCallback(() => {
    for (const url of contractUrlsRef.current) {
      revokeAttachmentUrl(url);
    }
    contractUrlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      revokeContractUrls();
    };
  }, [revokeContractUrls]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [screenError, setScreenError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [contribModalVisible, setContribModalVisible] = useState(false);
  const [contribModalMode, setContribModalMode] = useState<
    'add' | 'edit' | 'close' | 'repayment' | 'income' | 'expense'
  >('add');
  const [editingContribution, setEditingContribution] =
    useState<InvestmentContribution | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribSaleAmount, setContribSaleAmount] = useState('');
  const [contribOtherExpenses, setContribOtherExpenses] = useState('');
  const [contribDate, setContribDate] = useState(getToday());
  const [contribNote, setContribNote] = useState('');
  const [contribSyncTx, setContribSyncTx] = useState(true);

  const [roundModalVisible, setRoundModalVisible] = useState(false);
  const [editingRound, setEditingRound] =
    useState<InvestmentBusinessRound | null>(null);
  const [roundName, setRoundName] = useState('');
  const [roundDate, setRoundDate] = useState(getToday());
  const [roundCost, setRoundCost] = useState('');
  const [roundRevenue, setRoundRevenue] = useState('');
  const [roundOtherExpenses, setRoundOtherExpenses] = useState('');
  const [roundNote, setRoundNote] = useState('');
  const [roundSyncTx, setRoundSyncTx] = useState(true);

  const [deleteContribTarget, setDeleteContribTarget] =
    useState<InvestmentContribution | null>(null);
  const [deleteRoundTarget, setDeleteRoundTarget] =
    useState<InvestmentBusinessRound | null>(null);

  const loadData = useCallback(async () => {
    if (!Number.isSafeInteger(investmentId) || investmentId <= 0) {
      setInvestment(null);
      setSummary(null);
      setContributions([]);
      setRounds([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setScreenError(null);

    try {
      const record = await getInvestment(investmentId);

      if (!record) {
        setInvestment(null);
        setSummary(null);
        setContributions([]);
        setRounds([]);
        return;
      }

      if (record.type === 'business') {
        const [summaryData, roundRecords] = await Promise.all([
          getInvestmentSummary(investmentId),
          getInvestmentBusinessRoundHistory(investmentId),
        ]);

        revokeContractUrls();
        setInvestment(record);
        setSummary(summaryData);
        setRounds(roundRecords);
        setContributions([]);
        setContracts([]);
      } else {
        const [summaryData, contributionRecords, attachmentRecords] =
          await Promise.all([
            getInvestmentSummary(investmentId),
            getInvestmentContributionHistory(investmentId),
            record.type === 'pawn'
              ? getAttachmentsForOwner('investment', investmentId)
              : Promise.resolve([]),
          ]);

        const nextUrls: string[] = [];
        const mappedContracts: ContractFileItem[] = attachmentRecords
          .filter((att) => att.id != null)
          .map((att) => {
            let previewUrl: string | null = null;
            if (att.blob instanceof Blob && att.blob.size > 0) {
              try {
                previewUrl = createAttachmentUrl(att.blob);
                nextUrls.push(previewUrl);
              } catch {
                previewUrl = null;
              }
            }
            return {
              id: att.id!,
              fileName: att.fileName,
              mimeType: att.mimeType,
              size: att.size,
              createdAt: att.createdAt,
              previewUrl,
            };
          });

        revokeContractUrls();
        contractUrlsRef.current = nextUrls;

        setInvestment(record);
        setSummary(summaryData);
        setContributions(contributionRecords);
        setRounds([]);
        setContracts(mappedContracts);
      }
    } catch (err) {
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลการลงทุนได้',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [investmentId, revokeContractUrls]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openAddContribution() {
    setContribModalMode('add');
    setEditingContribution(null);
    setContribAmount('');
    setContribSaleAmount('');
    setContribOtherExpenses('');
    setContribDate(getToday());
    setContribNote('');
    setContribSyncTx(true);
    setModalError(null);
    setContribModalVisible(true);
  }

  function openAddRepayment() {
    setContribModalMode('repayment');
    setEditingContribution(null);
    setContribAmount('');
    setContribSaleAmount('');
    setContribOtherExpenses('');
    setContribDate(getToday());
    setContribNote('');
    setContribSyncTx(true);
    setModalError(null);
    setContribModalVisible(true);
  }

  function handleAttachContractFiles() {
    if (uploadingContract || !Number.isSafeInteger(investmentId)) return;
    setScreenError(null);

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
        setScreenError(
          validFiles.length > 0
            ? `ข้าม ${skipped} ไฟล์ (รองรับเฉพาะรูปภาพและไฟล์ PDF)`
            : 'รองรับเฉพาะไฟล์รูปภาพหรือไฟล์ PDF สำหรับหนังสือสัญญาเท่านั้น',
        );
      }

      if (validFiles.length === 0) return;

      void (async () => {
        setUploadingContract(true);
        try {
          for (const file of validFiles) {
            const mimeType =
              file.type ||
              (file.name.toLowerCase().endsWith('.pdf')
                ? 'application/pdf'
                : 'image/jpeg');
            await addAttachment({
              ownerType: 'investment',
              ownerId: investmentId,
              fileName: file.name?.trim() || `contract-${Date.now()}`,
              mimeType,
              blob: file,
            });
          }
          await loadData();
        } catch (err) {
          setScreenError(
            err instanceof Error
              ? err.message
              : 'ไม่สามารถบันทึกไฟล์หนังสือสัญญาได้',
          );
          await loadData();
        } finally {
          setUploadingContract(false);
        }
      })();
    });

    if (!opened) {
      setScreenError('การแนบไฟล์รองรับการใช้งานบนเบราว์เซอร์ PWA');
    }
  }

  async function handleConfirmDeleteContract() {
    if (!deleteContractTarget || deleting) return;

    setDeleting(true);
    setScreenError(null);

    try {
      const deletedId = deleteContractTarget.id;
      await removeAttachment(deletedId);
      setDeleteContractTarget(null);
      if (previewContract?.id === deletedId) {
        setPreviewContract(null);
      }
      await loadData();
    } catch (err) {
      setDeleteContractTarget(null);
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถลบไฟล์หนังสือสัญญาได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  function openAddIncome() {
    setContribModalMode('income');
    setEditingContribution(null);
    setContribAmount('');
    setContribSaleAmount('');
    setContribOtherExpenses('');
    setContribDate(getToday());
    setContribNote('');
    setContribSyncTx(true);
    setModalError(null);
    setContribModalVisible(true);
  }

  function openAddExpense() {
    setContribModalMode('expense');
    setEditingContribution(null);
    setContribAmount('');
    setContribSaleAmount('');
    setContribOtherExpenses('');
    setContribDate(getToday());
    setContribNote('');
    setContribSyncTx(true);
    setModalError(null);
    setContribModalVisible(true);
  }

  function openEditContribution(item: InvestmentContribution) {
    const entryType = item.entryType ?? 'principal';
    setContribModalMode(
      entryType === 'repayment'
        ? 'repayment'
        : entryType === 'income'
          ? 'income'
          : entryType === 'expense'
            ? 'expense'
            : 'edit',
    );
    setEditingContribution(item);
    setContribAmount(item.amount > 0 ? (item.amount / 100).toFixed(2) : '');
    setContribSaleAmount(
      item.saleAmount !== null ? (item.saleAmount / 100).toFixed(2) : '',
    );
    setContribOtherExpenses(
      item.otherExpenses > 0 ? (item.otherExpenses / 100).toFixed(2) : '',
    );
    setContribDate(toDateInput(item.investedAt));
    setContribNote(item.note ?? '');
    setContribSyncTx(false);
    setModalError(null);
    setContribModalVisible(true);

    if (item.id != null) {
      void hasLinkedTransaction('investment_contribution', item.id)
        .then((linked) => setContribSyncTx(linked))
        .catch(() => {});
    }
  }

  function openCloseContribution(item: InvestmentContribution) {
    setContribModalMode('close');
    setEditingContribution(item);
    setContribAmount((item.amount / 100).toFixed(2));
    setContribSaleAmount(
      item.saleAmount !== null ? (item.saleAmount / 100).toFixed(2) : '',
    );
    setContribOtherExpenses(
      item.otherExpenses > 0 ? (item.otherExpenses / 100).toFixed(2) : '',
    );
    setContribDate(toDateInput(item.investedAt));
    setContribNote(item.note ?? '');
    setContribSyncTx(true);
    setModalError(null);
    setContribModalVisible(true);
  }

  function closeContribModal() {
    if (saving) return;
    setContribModalVisible(false);
    setModalError(null);
  }

  async function handleSaveContribution() {
    if (saving) return;
    setModalError(null);

    const investedAtIso = validateIsoDateInput(contribDate);
    if (!investedAtIso) {
      setModalError('กรุณาเลือกวันที่ให้ถูกต้อง');
      return;
    }

    let entryType: 'principal' | 'repayment' | 'income' | 'expense' =
      'principal';
    let amountSatang = 0;
    let saleAmountSatang: number | null = null;
    let otherExpensesSatang = 0;

    if (contribModalMode === 'repayment') {
      entryType = 'repayment';
      const parsedRepay = parsePositiveMoney(contribSaleAmount);
      if (parsedRepay === null) {
        setModalError('กรุณากรอกยอดไถ่ถอน/ผ่อนชำระให้ถูกต้อง (มากกว่า 0)');
        return;
      }
      saleAmountSatang = parsedRepay;
    } else if (contribModalMode === 'income') {
      entryType = 'income';
      const parsedIncome = parsePositiveMoney(contribSaleAmount);
      if (parsedIncome === null) {
        setModalError('กรุณากรอกจำนวนผลตอบแทนให้ถูกต้อง (มากกว่า 0)');
        return;
      }
      saleAmountSatang = parsedIncome;
    } else if (contribModalMode === 'expense') {
      entryType = 'expense';
      const parsedExp = parsePositiveMoney(contribOtherExpenses);
      if (parsedExp === null) {
        setModalError('กรุณากรอกจำนวนค่าใช้จ่ายให้ถูกต้อง (มากกว่า 0)');
        return;
      }
      otherExpensesSatang = parsedExp;
    } else {
      entryType = 'principal';
      const parsedAmt = parsePositiveMoney(contribAmount);
      if (parsedAmt === null) {
        setModalError('กรุณากรอกจำนวนเงินให้ถูกต้อง (มากกว่า 0)');
        return;
      }
      amountSatang = parsedAmt;

      if (investment?.type === 'pawn') {
        saleAmountSatang = null;
      } else {
        if (contribModalMode === 'close' && contribSaleAmount.trim() === '') {
          setModalError('กรุณากรอกยอดที่ได้รับคืน/ขายเพื่อปิดรายการ');
          return;
        }
        if (contribSaleAmount.trim() !== '') {
          const parsedSale = parsePositiveMoney(contribSaleAmount);
          if (parsedSale === null) {
            setModalError('ยอดที่ได้รับคืน/ขายต้องเป็นตัวเลขที่มากกว่า 0');
            return;
          }
          saleAmountSatang = parsedSale;
        }
      }

      const parsedOtherExp = parseNonNegativeMoney(contribOtherExpenses);
      if (parsedOtherExp === null) {
        setModalError('ค่าใช้จ่ายอื่นต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
        return;
      }
      otherExpensesSatang = parsedOtherExp;
    }

    setSaving(true);

    try {
      const payload = {
        entryType,
        amount: amountSatang,
        saleAmount: saleAmountSatang,
        otherExpenses: otherExpensesSatang,
        investedAt: investedAtIso,
        note: contribNote.trim() || null,
      };

      if (editingContribution?.id != null) {
        await editInvestmentContribution(editingContribution.id, payload, {
          syncToTransactions: contribSyncTx,
        });
      } else {
        await addInvestmentContribution(
          {
            investmentId,
            ...payload,
          },
          { syncToTransactions: contribSyncTx },
        );
      }

      setContribModalVisible(false);
      await loadData();
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกรายการได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDeleteContribution() {
    if (deleteContribTarget?.id == null || deleting) return;

    setDeleting(true);
    setScreenError(null);

    try {
      await removeInvestmentContribution(deleteContribTarget.id);
      setDeleteContribTarget(null);
      await loadData();
    } catch (err) {
      setDeleteContribTarget(null);
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถลบรายการได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  function openAddRound() {
    setEditingRound(null);
    setRoundName('');
    setRoundDate(getToday());
    setRoundCost('');
    setRoundRevenue('');
    setRoundOtherExpenses('');
    setRoundNote('');
    setRoundSyncTx(true);
    setModalError(null);
    setRoundModalVisible(true);
  }

  function openEditRound(item: InvestmentBusinessRound) {
    setEditingRound(item);
    setRoundName(item.roundName ?? '');
    setRoundDate(toDateInput(item.occurredAt));
    setRoundCost((item.costAmount / 100).toFixed(2));
    setRoundRevenue((item.revenueAmount / 100).toFixed(2));
    setRoundOtherExpenses(
      item.otherExpenses > 0 ? (item.otherExpenses / 100).toFixed(2) : '',
    );
    setRoundNote(item.note ?? '');
    setRoundSyncTx(false);
    setModalError(null);
    setRoundModalVisible(true);

    if (item.id != null) {
      void hasLinkedTransaction('investment_business_round', item.id)
        .then((linked) => setRoundSyncTx(linked))
        .catch(() => {});
    }
  }

  function closeRoundModal() {
    if (saving) return;
    setRoundModalVisible(false);
    setModalError(null);
  }

  async function handleSaveRound() {
    if (saving) return;
    setModalError(null);

    const occurredAtIso = validateIsoDateInput(roundDate);
    if (!occurredAtIso) {
      setModalError('กรุณาเลือกวันที่ให้ถูกต้อง');
      return;
    }

    if (roundCost.trim() === '') {
      setModalError('กรุณากรอกต้นทุน (ระบุ 0 หากไม่มีต้นทุน)');
      return;
    }

    const costSatang = parseNonNegativeMoney(roundCost);
    if (costSatang === null) {
      setModalError('ต้นทุนต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    if (roundRevenue.trim() === '') {
      setModalError('กรุณากรอกรายรับ (ระบุ 0 หากยังไม่มีรายรับ)');
      return;
    }

    const revenueSatang = parseNonNegativeMoney(roundRevenue);
    if (revenueSatang === null) {
      setModalError('รายรับต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    const otherExpensesSatang = parseNonNegativeMoney(roundOtherExpenses);
    if (otherExpensesSatang === null) {
      setModalError('ค่าใช้จ่ายอื่นต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        roundName: roundName.trim() || null,
        occurredAt: occurredAtIso,
        costAmount: costSatang,
        revenueAmount: revenueSatang,
        otherExpenses: otherExpensesSatang,
        note: roundNote.trim() || null,
      };

      if (editingRound?.id != null) {
        await editInvestmentBusinessRound(editingRound.id, payload, {
          syncToTransactions: roundSyncTx,
        });
      } else {
        await addInvestmentBusinessRound(
          {
            investmentId,
            ...payload,
          },
          { syncToTransactions: roundSyncTx },
        );
      }

      setRoundModalVisible(false);
      await loadData();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกรอบธุรกิจได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDeleteRound() {
    if (deleteRoundTarget?.id == null || deleting) return;

    setDeleting(true);
    setScreenError(null);

    try {
      await removeInvestmentBusinessRound(deleteRoundTarget.id);
      setDeleteRoundTarget(null);
      await loadData();
    } catch (err) {
      setDeleteRoundTarget(null);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถลบรอบธุรกิจได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  function renderDatePicker(
    label: string,
    value: string,
    onChange: (next: string) => void,
  ) {
    return (
      <>
        <View style={styles.dateLabelRow}>
          <Text style={styles.fieldLabelInline}>{label}</Text>
          <View style={styles.dateShortcutRow}>
            <Pressable
              onPress={() => onChange(getToday())}
              style={styles.dateShortcutButton}
            >
              <Text style={styles.dateShortcutText}>วันนี้</Text>
            </Pressable>
            <Pressable
              onPress={() => onChange(shiftDateString(getToday(), -1))}
              style={styles.dateShortcutButton}
            >
              <Text style={styles.dateShortcutText}>เมื่อวาน</Text>
            </Pressable>
          </View>
        </View>

        {Platform.OS === 'web' ? (
          <View style={styles.webDateWrapper}>
            {React.createElement('input', {
              type: 'date',
              value,
              onChange: (event: { target: { value: string } }) => {
                if (event.target.value) {
                  onChange(event.target.value);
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
            })}
            <Text style={styles.datePreviewText}>
              วันที่ที่เลือก: {formatDate(`${value}T12:00:00`)}
            </Text>
          </View>
        ) : (
          <View style={styles.nativeDateRow}>
            <Pressable
              onPress={() => onChange(shiftDateString(value, -1))}
              style={styles.dateStepButton}
            >
              <Text style={styles.dateStepText}>‹</Text>
            </Pressable>
            <Text style={styles.nativeDateText}>
              {formatDate(`${value}T12:00:00`)}
            </Text>
            <Pressable
              onPress={() => onChange(shiftDateString(value, 1))}
              style={styles.dateStepButton}
            >
              <Text style={styles.dateStepText}>›</Text>
            </Pressable>
          </View>
        )}
      </>
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.green} />
        <Text style={styles.muted}>กำลังโหลดข้อมูลการลงทุน...</Text>
      </View>
    );
  }

  if (!investment || !summary) {
    return (
      <View style={styles.center}>
        <Text style={styles.heading}>ไม่พบข้อมูลการลงทุน</Text>
        <Pressable
          style={styles.primaryButton}
          onPress={() => router.navigate('/investments' as never)}
        >
          <Text style={styles.primaryButtonText}>ย้อนกลับ</Text>
        </Pressable>
      </View>
    );
  }

  const isBusiness = investment.type === 'business';
  const cfg = getInvestmentTypeConfig(investment.type);
  const isPositive = summary.profitLoss >= 0;
  const dueStatus = cfg.showDueAt
    ? getDueStatusInfo(investment.dueAt, summary.outstanding)
    : null;
  const isSettled =
    !isBusiness && summary.totalInvested > 0 && summary.outstanding === 0;

  const metaEntries: Array<{ label: string; value: string }> = [];
  if (cfg.showCounterparty && investment.counterparty) {
    metaEntries.push({
      label: cfg.counterpartyLabel,
      value: investment.counterparty,
    });
  }
  if (cfg.showCollateral && investment.collateral) {
    metaEntries.push({
      label: cfg.collateralLabel,
      value: investment.collateral,
    });
  }
  const interestInfo = cfg.showInterest
    ? getLendingInterestDisplayInfo(
        investment.interestRate,
        investment.interestMethod,
        summary.totalInvested,
        investment.type,
      )
    : null;

  if (cfg.showInterest && interestInfo?.value) {
    metaEntries.push({
      label: interestInfo.label,
      value: interestInfo.value,
    });

    if (
      interestInfo.mode === 'percent' &&
      summary.outstanding > 0 &&
      investment.interestRate !== null &&
      investment.interestRate > 0
    ) {
      const baseForPercent =
        investment.type === 'pawn'
          ? Math.max(0, summary.outstanding - summary.totalExpenses) ||
            summary.totalInvested
          : summary.outstanding;
      const percentPreview = buildPercentInterestPreview(
        baseForPercent,
        investment.interestRate,
        investment.interestMethod,
        cfg.repaymentVerb,
        investment.type === 'pawn' ? summary.totalExpenses : 0,
      );
      if (percentPreview) {
        metaEntries.push({
          label: 'ประมาณการยอดไถ่ถอน',
          value: percentPreview.detail,
        });
      }
    }
  }
  if (cfg.showDueAt && investment.dueAt) {
    metaEntries.push({
      label: cfg.dueAtLabel,
      value: formatDate(investment.dueAt),
    });
  }
  if (cfg.showDetails && investment.details) {
    metaEntries.push({
      label: cfg.detailsLabel,
      value: investment.details,
    });
  }
  if (investment.note) {
    metaEntries.push({
      label: 'หมายเหตุ',
      value: investment.note,
    });
  }

  const isPawn = investment.type === 'pawn';
  const contribPrincipalSatang =
    contribModalMode === 'repayment'
      ? summary.totalInvested
      : parsePositiveMoney(contribAmount);
  const contribRepaymentSuggestions =
    cfg.showInterest &&
    contribPrincipalSatang !== null &&
    contribPrincipalSatang > 0
      ? getRepaymentSuggestions(
          investment.type,
          investment.interestRate,
          investment.interestMethod,
          contribPrincipalSatang,
          editingContribution?.investedAt ??
            (validateIsoDateInput(contribDate) ?? undefined),
          isPawn ? summary.totalExpenses : 0,
        )
      : [];

  const pawnTargetSatang = isPawn
    ? summary.outstanding + summary.totalReturned
    : summary.totalInvested;
  const pawnProgress =
    isPawn && pawnTargetSatang > 0
      ? Math.min(100, (summary.totalReturned / pawnTargetSatang) * 100)
      : 0;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadData();
            }}
            tintColor={COLORS.green}
          />
        }
      >
        <View style={styles.titleRow}>
          <Text style={styles.heading}>{investment.name}</Text>
          <View style={[styles.typeBadge, { borderColor: cfg.color }]}>
            <Text style={[styles.typeBadgeText, { color: cfg.color }]}>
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
                      dueStatus.tone === 'overdue' ? COLORS.red : COLORS.amber,
                  },
                ]}
              >
                {dueStatus.text}
              </Text>
            </View>
          ) : isSettled && cfg.settledBadgeLabel ? (
            <View style={[styles.statusPill, styles.statusPillSettled]}>
              <Text style={[styles.statusPillText, { color: COLORS.green }]}>
                {cfg.settledBadgeLabel}
              </Text>
            </View>
          ) : null}
        </View>

        {metaEntries.length > 0 && (
          <View style={styles.metaCard}>
            {metaEntries.map((entry) => (
              <Text key={entry.label} style={styles.metaRowText}>
                <Text style={styles.metaRowLabel}>{entry.label}: </Text>
                {entry.value}
              </Text>
            ))}
          </View>
        )}

        {isPawn && (
          <View style={styles.contractCard}>
            <View style={styles.contractHeader}>
              <Text style={styles.contractTitle}>
                หนังสือสัญญาจำนำ ({contracts.length} ไฟล์)
              </Text>
              <Pressable
                onPress={handleAttachContractFiles}
                disabled={uploadingContract}
                style={[
                  styles.contractAddBtn,
                  uploadingContract && { opacity: 0.5 },
                ]}
              >
                {uploadingContract ? (
                  <ActivityIndicator size="small" color={COLORS.gold} />
                ) : (
                  <Text style={styles.contractAddBtnText}>
                    + แนบหนังสือสัญญา
                  </Text>
                )}
              </Pressable>
            </View>

            {contracts.length === 0 ? (
              <Text style={styles.contractEmptyText}>
                ยังไม่ได้แนบหนังสือสัญญา (รองรับรูปภาพและไฟล์ PDF)
              </Text>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.contractThumbRow}
              >
                {contracts.map((file) => {
                  const isImage = file.mimeType.startsWith('image/');
                  return (
                    <View key={file.id} style={styles.contractThumbCard}>
                      <Pressable
                        onPress={() => {
                          if (!file.previewUrl) return;
                          if (isImage) {
                            setPreviewContract(file);
                          } else if (
                            Platform.OS === 'web' &&
                            typeof window !== 'undefined'
                          ) {
                            window.open(file.previewUrl, '_blank', 'noopener');
                          }
                        }}
                      >
                        {isImage && file.previewUrl ? (
                          <Image
                            source={{ uri: file.previewUrl }}
                            style={styles.contractThumbImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={styles.contractPdfThumb}>
                            <Text style={styles.contractPdfLabel}>PDF</Text>
                            <Text style={styles.contractPdfSize}>
                              {formatFileSize(file.size)}
                            </Text>
                          </View>
                        )}
                      </Pressable>

                      <Pressable
                        onPress={() => setDeleteContractTarget(file)}
                        style={styles.contractDeleteBadge}
                      >
                        <Text style={styles.contractDeleteText}>×</Text>
                      </Pressable>

                      <Text style={styles.contractFileName} numberOfLines={1}>
                        {file.fileName}
                      </Text>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        )}

        {!!screenError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{screenError}</Text>
            <Pressable onPress={() => setScreenError(null)}>
              <Text style={styles.dismissErrorText}>ปิด</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>มูลค่าปัจจุบัน</Text>
          <Text style={styles.currentValue}>
            ฿{formatMoney(summary.currentValue)}
          </Text>

          <Text
            style={[
              styles.profitHeadline,
              { color: isPositive ? COLORS.green : COLORS.red },
            ]}
          >
            กำไร / ขาดทุนสุทธิ {formatSignedMoney(summary.profitLoss)} (
            {summary.returnPercentage >= 0 ? '+' : ''}
            {summary.returnPercentage.toFixed(1)}%)
          </Text>

          <View style={styles.divider} />

          <View style={styles.summaryRow}>
            <Text style={styles.muted}>{cfg.investedLabel}</Text>
            <Text style={styles.value}>
              ฿{formatMoney(summary.totalInvested)}
            </Text>
          </View>

          {!isBusiness && (
            <View style={styles.summaryRow}>
              <Text style={styles.muted}>{cfg.outstandingLabel}</Text>
              <Text style={styles.value}>
                ฿{formatMoney(summary.outstanding)}
              </Text>
            </View>
          )}

          <View style={styles.summaryRow}>
            <Text style={styles.muted}>{cfg.returnedLabel}</Text>
            <Text style={styles.green}>
              ฿{formatMoney(summary.totalReturned)}
            </Text>
          </View>

          {cfg.showContributionExpenses || summary.totalExpenses > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={styles.muted}>{cfg.expensesLabel}</Text>
              <Text style={styles.amber}>
                ฿{formatMoney(summary.totalExpenses)}
              </Text>
            </View>
          ) : null}

          {isPawn && pawnTargetSatang > 0 && (
            <>
              <View style={styles.progressTrack}>
                <View
                  style={[styles.progressFill, { width: `${pawnProgress}%` }]}
                />
              </View>
              <Text style={styles.progressText}>
                ไถ่ถอนแล้ว {pawnProgress.toFixed(1)}%
              </Text>
            </>
          )}
        </View>

        {isBusiness ? (
          <>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>
                  {cfg.historySectionTitle}
                </Text>
                <Text style={styles.muted}>{rounds.length} รอบ</Text>
              </View>

              <Pressable
                style={styles.primaryButton}
                onPress={openAddRound}
              >
                <Text style={styles.primaryButtonText}>
                  {cfg.addRecordButtonLabel}
                </Text>
              </Pressable>
            </View>

            {rounds.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.muted}>{cfg.emptyHistoryText}</Text>
              </View>
            ) : (
              rounds.map((round) => {
                const roundProfit =
                  round.revenueAmount -
                  round.costAmount -
                  (round.otherExpenses ?? 0);

                return (
                  <View key={round.id} style={styles.recordCard}>
                    <View style={styles.recordTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.recordTitle}>
                          {round.roundName || `รอบธุรกิจ #${round.id}`}
                        </Text>
                        <Text style={styles.muted}>
                          {formatDate(round.occurredAt)}
                        </Text>
                      </View>

                      <View style={styles.actionRow}>
                        <Pressable
                          onPress={() => openEditRound(round)}
                          style={styles.smallButton}
                        >
                          <Text style={styles.editText}>แก้ไข</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => setDeleteRoundTarget(round)}
                          style={styles.smallButton}
                        >
                          <Text style={styles.deleteText}>ลบ</Text>
                        </Pressable>
                      </View>
                    </View>

                    <View style={styles.metricsGrid}>
                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>ต้นทุน</Text>
                        <Text style={styles.metricValue}>
                          ฿{formatMoney(round.costAmount)}
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>รายรับ</Text>
                        <Text
                          style={[styles.metricValue, { color: COLORS.green }]}
                        >
                          ฿{formatMoney(round.revenueAmount)}
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>
                          ค่าใช้จ่ายดำเนินงาน
                        </Text>
                        <Text
                          style={[styles.metricValue, { color: COLORS.amber }]}
                        >
                          ฿{formatMoney(round.otherExpenses)}
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>กำไร/ขาดทุน</Text>
                        <Text
                          style={[
                            styles.metricValue,
                            {
                              color:
                                roundProfit >= 0 ? COLORS.green : COLORS.red,
                            },
                          ]}
                        >
                          {formatSignedMoney(roundProfit)}
                        </Text>
                      </View>
                    </View>

                    {!!round.note && (
                      <Text style={styles.recordNote}>{round.note}</Text>
                    )}
                  </View>
                );
              })
            )}
          </>
        ) : (
          <>
            <View style={styles.sectionHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>
                  {cfg.historySectionTitle}
                </Text>
                <Text style={styles.muted}>{contributions.length} รายการ</Text>
              </View>

              {isPawn ? (
                <Pressable
                  style={styles.primaryButton}
                  onPress={openAddRepayment}
                >
                  <Text style={styles.primaryButtonText}>
                    + บันทึกไถ่ถอน / ผ่อนชำระ
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  style={styles.primaryButton}
                  onPress={openAddContribution}
                >
                  <Text style={styles.primaryButtonText}>
                    {cfg.addRecordButtonLabel}
                  </Text>
                </Pressable>
              )}
            </View>

            {isPawn && (
              <View style={styles.secondaryActionRow}>
                <Pressable
                  onPress={openAddContribution}
                  style={styles.secondaryPawnPrincipalBtn}
                >
                  <Text style={styles.secondaryPawnPrincipalText}>
                    {cfg.addRecordButtonLabel}
                  </Text>
                </Pressable>
              </View>
            )}

            {!isPawn && (cfg.incomeActionLabel || cfg.expenseActionLabel) && (
              <View style={styles.secondaryActionRow}>
                {!!cfg.incomeActionLabel && (
                  <Pressable
                    onPress={openAddIncome}
                    style={styles.incomeActionButton}
                  >
                    <Text style={styles.incomeActionButtonText}>
                      {cfg.incomeActionLabel}
                    </Text>
                  </Pressable>
                )}

                {!!cfg.expenseActionLabel && (
                  <Pressable
                    onPress={openAddExpense}
                    style={styles.expenseActionButton}
                  >
                    <Text style={styles.expenseActionButtonText}>
                      {cfg.expenseActionLabel}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {contributions.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.muted}>{cfg.emptyHistoryText}</Text>
              </View>
            ) : (
              contributions.map((item) => {
                const entryType = item.entryType ?? 'principal';

                if (entryType === 'repayment') {
                  const received = item.saleAmount ?? 0;
                  const repaymentList = contributions.filter(
                    (c) => c.entryType === 'repayment',
                  );
                  const repayIdx = repaymentList.findIndex(
                    (c) => c.id === item.id,
                  );
                  const installmentNo =
                    repayIdx >= 0 ? repaymentList.length - repayIdx : null;

                  return (
                    <View key={item.id} style={styles.recordCard}>
                      <View style={styles.recordTop}>
                        <View style={{ flex: 1 }}>
                          <View style={styles.statusRow}>
                            {installmentNo !== null && (
                              <View style={styles.roundBadge}>
                                <Text style={styles.roundBadgeText}>
                                  งวดที่ {installmentNo}
                                </Text>
                              </View>
                            )}
                            <Text
                              style={[
                                styles.recordTitle,
                                { color: COLORS.green },
                              ]}
                            >
                              +฿{formatMoney(received)}
                            </Text>
                            <View
                              style={[
                                styles.statusBadge,
                                styles.statusBadgeClosed,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusBadgeText,
                                  { color: COLORS.green },
                                ]}
                              >
                                ไถ่ถอน / ผ่อนชำระ
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.muted}>
                            {formatDate(item.investedAt)}
                          </Text>
                        </View>

                        <View style={styles.actionRow}>
                          <Pressable
                            onPress={() => openEditContribution(item)}
                            style={styles.smallButton}
                          >
                            <Text style={styles.editText}>แก้ไข</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => setDeleteContribTarget(item)}
                            style={styles.smallButton}
                          >
                            <Text style={styles.deleteText}>ลบ</Text>
                          </Pressable>
                        </View>
                      </View>

                      {!!item.note && (
                        <Text style={styles.recordNote}>{item.note}</Text>
                      )}
                    </View>
                  );
                }

                if (entryType === 'income') {
                  const received = item.saleAmount ?? 0;
                  return (
                    <View key={item.id} style={styles.recordCard}>
                      <View style={styles.recordTop}>
                        <View style={{ flex: 1 }}>
                          <View style={styles.statusRow}>
                            <Text
                              style={[
                                styles.recordTitle,
                                { color: COLORS.green },
                              ]}
                            >
                              +฿{formatMoney(received)}
                            </Text>
                            <View
                              style={[
                                styles.statusBadge,
                                styles.statusBadgeClosed,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusBadgeText,
                                  { color: COLORS.green },
                                ]}
                              >
                                {cfg.incomeBadgeLabel || 'ผลตอบแทน'}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.muted}>
                            {formatDate(item.investedAt)}
                          </Text>
                        </View>

                        <View style={styles.actionRow}>
                          <Pressable
                            onPress={() => openEditContribution(item)}
                            style={styles.smallButton}
                          >
                            <Text style={styles.editText}>แก้ไข</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => setDeleteContribTarget(item)}
                            style={styles.smallButton}
                          >
                            <Text style={styles.deleteText}>ลบ</Text>
                          </Pressable>
                        </View>
                      </View>

                      {!!item.note && (
                        <Text style={styles.recordNote}>{item.note}</Text>
                      )}
                    </View>
                  );
                }

                if (entryType === 'expense') {
                  return (
                    <View key={item.id} style={styles.recordCard}>
                      <View style={styles.recordTop}>
                        <View style={{ flex: 1 }}>
                          <View style={styles.statusRow}>
                            <Text
                              style={[
                                styles.recordTitle,
                                { color: COLORS.amber },
                              ]}
                            >
                              −฿{formatMoney(item.otherExpenses)}
                            </Text>
                            <View
                              style={[
                                styles.statusBadge,
                                styles.statusBadgeExpense,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusBadgeText,
                                  { color: COLORS.amber },
                                ]}
                              >
                                {cfg.expenseBadgeLabel || 'ค่าใช้จ่าย'}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.muted}>
                            {formatDate(item.investedAt)}
                          </Text>
                        </View>

                        <View style={styles.actionRow}>
                          <Pressable
                            onPress={() => openEditContribution(item)}
                            style={styles.smallButton}
                          >
                            <Text style={styles.editText}>แก้ไข</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => setDeleteContribTarget(item)}
                            style={styles.smallButton}
                          >
                            <Text style={styles.deleteText}>ลบ</Text>
                          </Pressable>
                        </View>
                      </View>

                      {!!item.note && (
                        <Text style={styles.recordNote}>{item.note}</Text>
                      )}
                    </View>
                  );
                }

                const isClosed = isPawn
                  ? summary.outstanding <= 0 && summary.totalReturned > 0
                  : item.saleAmount !== null;
                const itemCurrentValue = isClosed
                  ? (item.saleAmount ?? item.amount)
                  : item.amount;
                const itemProfit = isPawn
                  ? summary.profitLoss
                  : itemCurrentValue - item.amount - (item.otherExpenses ?? 0);

                const isStocks = investment.type === 'stocks';
                const principalItems = contributions.filter(
                  (c) => (c.entryType ?? 'principal') === 'principal',
                );
                const principalIdx = principalItems.findIndex(
                  (c) => c.id === item.id,
                );
                const roundNumber =
                  principalIdx >= 0 ? principalItems.length - principalIdx : null;

                return (
                  <View key={item.id} style={styles.recordCard}>
                    <View style={styles.recordTop}>
                      <View style={{ flex: 1 }}>
                        <View style={styles.statusRow}>
                          {isStocks && roundNumber !== null && (
                            <View style={styles.roundBadge}>
                              <Text style={styles.roundBadgeText}>
                                รอบที่ {roundNumber}
                              </Text>
                            </View>
                          )}
                          <Text style={styles.recordTitle}>
                            ฿{formatMoney(item.amount)}
                          </Text>
                          <View
                            style={[
                              styles.statusBadge,
                              isClosed
                                ? styles.statusBadgeClosed
                                : styles.statusBadgeOpen,
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusBadgeText,
                                {
                                  color: isClosed ? COLORS.green : COLORS.blue,
                                },
                              ]}
                            >
                              {isClosed
                                ? cfg.statusClosedLabel
                                : cfg.statusOpenLabel}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.muted}>
                          {formatDate(item.investedAt)}
                        </Text>
                      </View>

                      <View style={styles.actionRow}>
                        <Pressable
                          onPress={() => openEditContribution(item)}
                          style={styles.smallButton}
                        >
                          <Text style={styles.editText}>แก้ไข</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => setDeleteContribTarget(item)}
                          style={styles.smallButton}
                        >
                          <Text style={styles.deleteText}>ลบ</Text>
                        </Pressable>
                      </View>
                    </View>

                    {(!isStocks || isClosed || item.otherExpenses > 0) && (
                      <View style={styles.metricsGrid}>
                        <View style={styles.metricCell}>
                          <Text style={styles.metricLabel}>
                            {isStocks ? 'ยอดซื้อ' : cfg.investedLabel}
                          </Text>
                          <Text style={styles.metricValue}>
                            ฿{formatMoney(item.amount)}
                          </Text>
                        </View>

                        <View style={styles.metricCell}>
                          <Text style={styles.metricLabel}>
                            {isStocks ? 'ยอดขาย' : cfg.returnedLabel}
                          </Text>
                          <Text
                            style={[
                              styles.metricValue,
                              {
                                color: isPawn
                                  ? summary.totalReturned > 0
                                    ? COLORS.green
                                    : COLORS.muted
                                  : isClosed
                                    ? COLORS.green
                                    : COLORS.muted,
                              },
                            ]}
                          >
                            {isPawn
                              ? summary.totalReturned > 0
                                ? `฿${formatMoney(summary.totalReturned)}`
                                : '฿0.00'
                              : isClosed
                                ? `฿${formatMoney(item.saleAmount!)}`
                                : cfg.unsoldValueLabel}
                          </Text>
                        </View>

                        {(cfg.showContributionExpenses ||
                          item.otherExpenses > 0) && (
                          <View style={styles.metricCell}>
                            <Text style={styles.metricLabel}>
                              {cfg.expensesLabel}
                            </Text>
                            <Text
                              style={[
                                styles.metricValue,
                                { color: COLORS.amber },
                              ]}
                            >
                              ฿{formatMoney(item.otherExpenses)}
                            </Text>
                          </View>
                        )}

                        {!isPawn && (isClosed || item.otherExpenses > 0) && (
                          <View style={styles.metricCell}>
                            <Text style={styles.metricLabel}>กำไร/ขาดทุน</Text>
                            <Text
                              style={[
                                styles.metricValue,
                                {
                                  color:
                                    itemProfit >= 0 ? COLORS.green : COLORS.red,
                                },
                              ]}
                            >
                              {formatSignedMoney(itemProfit)}
                            </Text>
                          </View>
                        )}
                      </View>
                    )}

                    {!!item.note && (
                      <Text style={styles.recordNote}>{item.note}</Text>
                    )}

                    {!isPawn && !isClosed && !!cfg.quickCloseButtonLabel && (
                      <Pressable
                        onPress={() => openCloseContribution(item)}
                        style={styles.quickCloseButton}
                      >
                        <Text style={styles.quickCloseButtonText}>
                          {cfg.quickCloseButtonLabel}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      <Modal
        visible={contribModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeContribModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.modalHeader}>
                <Text style={styles.sectionTitle}>
                  {contribModalMode === 'repayment'
                    ? editingContribution
                      ? 'แก้ไขงวดไถ่ถอน / ผ่อนชำระ'
                      : 'บันทึกยอดไถ่ถอน / ผ่อนชำระ'
                    : contribModalMode === 'income'
                      ? editingContribution
                        ? `แก้ไข${cfg.incomeBadgeLabel || 'ผลตอบแทน'}`
                        : cfg.incomeModalTitle || 'บันทึกรับผลตอบแทน'
                      : contribModalMode === 'expense'
                        ? editingContribution
                          ? `แก้ไข${cfg.expenseBadgeLabel || 'ค่าใช้จ่าย'}`
                          : cfg.expenseModalTitle || 'บันทึกค่าใช้จ่าย'
                        : contribModalMode === 'close'
                          ? cfg.contributionModalCloseTitle
                          : editingContribution
                            ? cfg.contributionModalEditTitle
                            : cfg.contributionModalAddTitle}
                </Text>
                <Pressable onPress={closeContribModal} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              {contribModalMode === 'repayment' ? (
                <>
                  <Text style={styles.label}>
                    ยอดที่ได้รับไถ่ถอน / ผ่อนงวดนี้ (บาท) *
                  </Text>
                  <TextInput
                    value={contribSaleAmount}
                    onChangeText={setContribSaleAmount}
                    placeholder="0.00 (กรอกยอดที่รับในงวดนี้ หรือยอดปิดไถ่ถอน)"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />

                  {(() => {
                    const quickChips: Array<{ label: string; satang: number }> =
                      [];
                    const remainingTarget = Math.max(
                      0,
                      pawnTargetSatang - summary.totalReturned,
                    );
                    if (remainingTarget > 0) {
                      quickChips.push({
                        label: `ปิดยอดคงเหลือ (฿${formatMoney(remainingTarget)})`,
                        satang: remainingTarget,
                      });
                    }
                    for (const suggestion of contribRepaymentSuggestions) {
                      if (
                        !quickChips.some(
                          (c) => c.satang === suggestion.amountSatang,
                        )
                      ) {
                        quickChips.push({
                          label: suggestion.label,
                          satang: suggestion.amountSatang,
                        });
                      }
                    }

                    if (quickChips.length === 0) return null;

                    return (
                      <View style={styles.repaymentShortcutRow}>
                        {quickChips.map((chip) => (
                          <Pressable
                            key={chip.label}
                            onPress={() =>
                              setContribSaleAmount(
                                (chip.satang / 100).toFixed(2),
                              )
                            }
                            style={styles.repaymentShortcutChip}
                          >
                            <Text style={styles.repaymentShortcutText}>
                              {chip.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    );
                  })()}

                  {renderDatePicker(
                    'วันที่รับเงิน *',
                    contribDate,
                    setContribDate,
                  )}

                  <Text style={styles.label}>หมายเหตุ</Text>
                  <TextInput
                    value={contribNote}
                    onChangeText={setContribNote}
                    placeholder="เช่น ผ่อนงวดที่ 1, จ่ายประจำเดือน, ไถ่ถอนปิดยอด"
                    placeholderTextColor={COLORS.muted}
                    multiline
                    style={[styles.input, styles.noteInput]}
                  />
                </>
              ) : contribModalMode === 'income' ? (
                <>
                  <Text style={styles.label}>
                    {cfg.incomeAmountLabel || 'จำนวนผลตอบแทนที่ได้รับ (บาท) *'}
                  </Text>
                  <TextInput
                    value={contribSaleAmount}
                    onChangeText={setContribSaleAmount}
                    placeholder="0.00"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />

                  {renderDatePicker('วันที่ได้รับ *', contribDate, setContribDate)}

                  <Text style={styles.label}>หมายเหตุ</Text>
                  <TextInput
                    value={contribNote}
                    onChangeText={setContribNote}
                    placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"
                    placeholderTextColor={COLORS.muted}
                    multiline
                    style={[styles.input, styles.noteInput]}
                  />
                </>
              ) : contribModalMode === 'expense' ? (
                <>
                  <Text style={styles.label}>
                    {cfg.expenseAmountLabel || 'จำนวนค่าใช้จ่าย (บาท) *'}
                  </Text>
                  <TextInput
                    value={contribOtherExpenses}
                    onChangeText={setContribOtherExpenses}
                    placeholder="0.00"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />

                  {renderDatePicker('วันที่จ่าย *', contribDate, setContribDate)}

                  <Text style={styles.label}>หมายเหตุ</Text>
                  <TextInput
                    value={contribNote}
                    onChangeText={setContribNote}
                    placeholder="เช่น ค่าซ่อมแอร์ ค่าส่วนกลาง ค่าธรรมเนียม"
                    placeholderTextColor={COLORS.muted}
                    multiline
                    style={[styles.input, styles.noteInput]}
                  />
                </>
              ) : (
                <>
                  {contribModalMode === 'close' && editingContribution ? (
                    <View style={styles.closeContextBox}>
                      <Text style={styles.closeContextLabel}>
                        {cfg.investedLabel}ต้นทาง
                      </Text>
                      <Text style={styles.closeContextValue}>
                        ฿{formatMoney(editingContribution.amount)} ·{' '}
                        {formatDate(editingContribution.investedAt)}
                      </Text>
                    </View>
                  ) : (
                    <>
                      <Text style={styles.label}>
                        {cfg.contributionAmountLabel}
                      </Text>
                      <TextInput
                        value={contribAmount}
                        onChangeText={setContribAmount}
                        placeholder="0.00"
                        placeholderTextColor={COLORS.muted}
                        keyboardType="decimal-pad"
                        style={styles.input}
                      />
                    </>
                  )}

                  {!isPawn &&
                    !(
                      investment.type === 'stocks' && contribModalMode === 'add'
                    ) && (
                    <>
                      <Text style={styles.label}>
                        {contribModalMode === 'close'
                          ? `${cfg.returnedLabel} (บาท) *`
                          : cfg.contributionSaleLabel}
                      </Text>
                      <TextInput
                        value={contribSaleAmount}
                        onChangeText={setContribSaleAmount}
                        placeholder={cfg.contributionSalePlaceholder}
                        placeholderTextColor={COLORS.muted}
                        keyboardType="decimal-pad"
                        style={styles.input}
                      />

                      {contribRepaymentSuggestions.length > 0 && (
                        <View style={styles.repaymentShortcutRow}>
                          {contribRepaymentSuggestions.map((suggestion) => (
                            <Pressable
                              key={suggestion.label}
                              onPress={() =>
                                setContribSaleAmount(
                                  (suggestion.amountSatang / 100).toFixed(2),
                                )
                              }
                              style={styles.repaymentShortcutChip}
                            >
                              <Text style={styles.repaymentShortcutText}>
                                {suggestion.label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      )}

                      {(() => {
                        const amt = parsePositiveMoney(contribAmount);
                        const sale = parsePositiveMoney(contribSaleAmount);
                        const exp = parseNonNegativeMoney(contribOtherExpenses);
                        if (amt === null || sale === null || exp === null) {
                          return null;
                        }

                        const profit = isPawn
                          ? sale - amt
                          : sale - amt - exp;
                        const pct = amt > 0 ? (profit / amt) * 100 : 0;

                        return (
                          <View style={styles.livePreviewBox}>
                            <Text style={styles.livePreviewTitle}>
                              สรุปผลตอบแทนรายการนี้
                            </Text>
                            <Text
                              style={[
                                styles.livePreviewValue,
                                {
                                  color:
                                    profit >= 0 ? COLORS.green : COLORS.red,
                                },
                              ]}
                            >
                              กำไร/ขาดทุนสุทธิ {formatSignedMoney(profit)} (
                              {pct >= 0 ? '+' : ''}
                              {pct.toFixed(1)}%)
                            </Text>
                            {!isPawn && exp > 0 && (
                              <Text style={styles.livePreviewSub}>
                                คำนวณจาก ฿{formatMoney(sale)} − ฿
                                {formatMoney(amt)} − ค่าใช้จ่าย ฿
                                {formatMoney(exp)}
                              </Text>
                            )}
                          </View>
                        );
                      })()}
                    </>
                  )}

                  {cfg.showContributionExpenses && (
                    <>
                      <Text style={styles.label}>
                        {cfg.contributionExpensesLabel}
                      </Text>
                      <TextInput
                        value={contribOtherExpenses}
                        onChangeText={setContribOtherExpenses}
                        placeholder={cfg.contributionExpensesPlaceholder}
                        placeholderTextColor={COLORS.muted}
                        keyboardType="decimal-pad"
                        style={styles.input}
                      />
                    </>
                  )}

                  {contribModalMode !== 'close' &&
                    renderDatePicker(
                      cfg.contributionDateLabel,
                      contribDate,
                      setContribDate,
                    )}

                  <Text style={styles.label}>หมายเหตุ</Text>
                  <TextInput
                    value={contribNote}
                    onChangeText={setContribNote}
                    placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"
                    placeholderTextColor={COLORS.muted}
                    multiline
                    style={[styles.input, styles.noteInput]}
                  />
                </>
              )}

              <SyncTransactionToggle
                value={contribSyncTx}
                onChange={setContribSyncTx}
                disabled={saving}
                hint={
                  contribModalMode === 'repayment' ||
                  contribModalMode === 'income' ||
                  contribModalMode === 'close'
                    ? 'บันทึกยอดที่ได้รับคืน/ขาย/ผลตอบแทนนี้เป็นรายรับในหน้ารายรับ-รายจ่าย'
                    : contribModalMode === 'expense'
                      ? 'บันทึกค่าใช้จ่ายนี้เป็นรายจ่ายในหน้ารายรับ-รายจ่าย'
                      : 'บันทึกยอดลงทุนนี้เป็นรายจ่ายในหน้ารายรับ-รายจ่าย (ปิดได้หากบันทึกยอดเก่า)'
                }
              />

              {!!modalError && (
                <Text style={styles.modalErrorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  style={styles.cancelButton}
                  onPress={closeContribModal}
                  disabled={saving}
                >
                  <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                </Pressable>

                <Pressable
                  style={styles.primaryButton}
                  onPress={() => void handleSaveContribution()}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color="#000000" />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {contribModalMode === 'close' ? 'ยืนยันบันทึก' : 'บันทึก'}
                    </Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={roundModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeRoundModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.modalHeader}>
                <Text style={styles.sectionTitle}>
                  {editingRound ? 'แก้ไขรอบธุรกิจ' : 'เพิ่มรอบธุรกิจ'}
                </Text>
                <Pressable onPress={closeRoundModal} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.label}>ชื่อรอบธุรกิจ (ไม่บังคับ)</Text>
              <TextInput
                value={roundName}
                onChangeText={setRoundName}
                placeholder="เช่น รอบที่ 1, เดือน ม.ค. 2569, ล็อตที่ 1"
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />

              {renderDatePicker(
                'วันที่ของรอบธุรกิจ *',
                roundDate,
                setRoundDate,
              )}

              <Text style={styles.label}>ต้นทุนสินค้า / การผลิต (บาท) *</Text>
              <TextInput
                value={roundCost}
                onChangeText={setRoundCost}
                placeholder="0.00"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              <Text style={styles.label}>ยอดขาย / รายรับรวม (บาท) *</Text>
              <TextInput
                value={roundRevenue}
                onChangeText={setRoundRevenue}
                placeholder="0.00"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              <Text style={styles.label}>ค่าใช้จ่ายดำเนินงานอื่น (บาท)</Text>
              <TextInput
                value={roundOtherExpenses}
                onChangeText={setRoundOtherExpenses}
                placeholder="0.00 (เช่น ค่าเช่า ค่าขนส่ง ค่าโฆษณา)"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              <Text style={styles.label}>หมายเหตุ</Text>
              <TextInput
                value={roundNote}
                onChangeText={setRoundNote}
                placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"
                placeholderTextColor={COLORS.muted}
                multiline
                style={[styles.input, styles.noteInput]}
              />

              <SyncTransactionToggle
                value={roundSyncTx}
                onChange={setRoundSyncTx}
                disabled={saving}
                hint="บันทึกต้นทุน+ค่าใช้จ่ายเป็นรายจ่าย และบันทึกรายรับของรอบนี้เป็นรายรับในหน้ารายรับ-รายจ่าย"
              />

              {!!modalError && (
                <Text style={styles.modalErrorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  style={styles.cancelButton}
                  onPress={closeRoundModal}
                  disabled={saving}
                >
                  <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                </Pressable>

                <Pressable
                  style={styles.primaryButton}
                  onPress={() => void handleSaveRound()}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color="#000000" />
                  ) : (
                    <Text style={styles.primaryButtonText}>บันทึก</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={deleteContribTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteContribTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.sectionTitle}>ยืนยันการลบรายการ</Text>
            <Text style={styles.confirmText}>
              ต้องการลบรายการยอด{' '}
              {deleteContribTarget
                ? `฿${formatMoney(
                    deleteContribTarget.entryType === 'repayment' ||
                      deleteContribTarget.entryType === 'income'
                      ? (deleteContribTarget.saleAmount ?? 0)
                      : deleteContribTarget.entryType === 'expense'
                        ? deleteContribTarget.otherExpenses
                        : deleteContribTarget.amount,
                  )}`
                : ''}{' '}
              หรือไม่?
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setDeleteContribTarget(null)}
                disabled={deleting}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                style={styles.deleteConfirmButton}
                onPress={() => void handleConfirmDeleteContribution()}
                disabled={deleting}
              >
                {deleting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.deleteConfirmText}>ยืนยันลบ</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={deleteRoundTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteRoundTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.sectionTitle}>ยืนยันการลบรอบธุรกิจ</Text>
            <Text style={styles.confirmText}>
              ต้องการลบรอบธุรกิจ "
              {deleteRoundTarget?.roundName ||
                `#${deleteRoundTarget?.id ?? ''}`}
              " หรือไม่?
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setDeleteRoundTarget(null)}
                disabled={deleting}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                style={styles.deleteConfirmButton}
                onPress={() => void handleConfirmDeleteRound()}
                disabled={deleting}
              >
                {deleting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.deleteConfirmText}>ยืนยันลบ</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        visible={previewContract !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewContract(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.contractPreviewCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle} numberOfLines={1}>
                  {previewContract?.fileName}
                </Text>
                <Text style={styles.muted}>
                  {previewContract ? formatFileSize(previewContract.size) : ''}
                  {previewContract?.createdAt
                    ? ` · ${formatDate(previewContract.createdAt)}`
                    : ''}
                </Text>
              </View>
              <Pressable onPress={() => setPreviewContract(null)}>
                <Text style={styles.closeButton}>✕</Text>
              </Pressable>
            </View>

            {previewContract?.previewUrl ? (
              <View style={styles.contractPreviewImageBox}>
                <Image
                  source={{ uri: previewContract.previewUrl }}
                  style={styles.contractPreviewImage}
                  resizeMode="contain"
                />
              </View>
            ) : null}

            {previewContract && (
              <View style={styles.modalActions}>
                <Pressable
                  style={styles.cancelButton}
                  onPress={() => setPreviewContract(null)}
                >
                  <Text style={styles.cancelButtonText}>ปิด</Text>
                </Pressable>
                <Pressable
                  style={styles.deleteConfirmButton}
                  onPress={() => setDeleteContractTarget(previewContract)}
                >
                  <Text style={styles.deleteConfirmText}>ลบไฟล์นี้</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={deleteContractTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteContractTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.sectionTitle}>ยืนยันการลบหนังสือสัญญา</Text>
            <Text style={styles.confirmText}>
              ต้องการลบไฟล์ "{deleteContractTarget?.fileName}" หรือไม่?
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setDeleteContractTarget(null)}
                disabled={deleting}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                style={styles.deleteConfirmButton}
                onPress={() => void handleConfirmDeleteContract()}
                disabled={deleting}
              >
                {deleting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.deleteConfirmText}>ยืนยันลบ</Text>
                )}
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
    maxWidth: 880,
    alignSelf: 'center',
    padding: 20,
    paddingTop: '10%',
    paddingBottom: 56,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.background,
    padding: 24,
  },
  backText: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  heading: {
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '800',
  },
  typeBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: COLORS.card,
  },
  typeBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  statusPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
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
  metaCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
    gap: 6,
    marginBottom: 14,
  },
  metaRowText: {
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 20,
  },
  metaRowLabel: {
    color: COLORS.muted,
    fontWeight: '700',
  },
  muted: {
    color: COLORS.muted,
    fontSize: 13,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#3B1520',
    borderWidth: 1,
    borderColor: '#7F1D1D',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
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
    borderRadius: 24,
    padding: 22,
    marginTop: 8,
    marginBottom: 26,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryLabel: {
    color: COLORS.muted,
    fontSize: 12,
  },
  currentValue: {
    color: COLORS.text,
    fontSize: 32,
    fontWeight: '600',
    marginTop: 6,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  profitHeadline: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 12,
  },
  value: {
    color: COLORS.text,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  green: {
    color: COLORS.green,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  amber: {
    color: COLORS.amber,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    gap: 12,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
  },
  primaryButton: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#000000',
    fontWeight: '700',
    fontSize: 12,
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
  },
  recordCard: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  recordTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  recordTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
  },
  roundBadge: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 111, 0.4)',
    backgroundColor: 'rgba(232, 204, 111, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  roundBadgeText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
  },
  statusBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusBadgeOpen: {
    borderColor: '#60A5FA55',
    backgroundColor: '#60A5FA18',
  },
  statusBadgeClosed: {
    borderColor: '#34D39955',
    backgroundColor: '#34D39918',
  },
  statusBadgeExpense: {
    borderColor: 'rgba(245, 158, 11, 0.45)',
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
  },
  secondaryActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  incomeActionButton: {
    backgroundColor: 'rgba(52, 211, 153, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  incomeActionButtonText: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: '700',
  },
  expenseActionButton: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  expenseActionButtonText: {
    color: COLORS.amber,
    fontSize: 12,
    fontWeight: '700',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  smallButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.input,
  },
  editText: {
    color: COLORS.blue,
    fontSize: 12,
    fontWeight: '600',
  },
  deleteText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '600',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  metricCell: {
    minWidth: 120,
    flex: 1,
  },
  metricLabel: {
    color: COLORS.muted,
    fontSize: 11,
  },
  metricValue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 3,
  },
  recordNote: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 10,
    lineHeight: 18,
  },
  quickCloseButton: {
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickCloseButtonText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '700',
  },
  closeContextBox: {
    marginTop: 10,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 3,
  },
  closeContextLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  closeContextValue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  livePreviewBox: {
    marginTop: 12,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.28)',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 4,
  },
  livePreviewTitle: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
  },
  livePreviewValue: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  livePreviewSub: {
    color: COLORS.muted,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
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
    maxWidth: 500,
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
  closeButton: {
    color: COLORS.muted,
    fontSize: 18,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  label: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 7,
  },
  fieldLabelInline: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    backgroundColor: COLORS.input,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  noteInput: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  repaymentShortcutRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  repaymentShortcutChip: {
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  repaymentShortcutText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
  },
  dateLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 7,
  },
  dateShortcutRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dateShortcutButton: {
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dateShortcutText: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: '700',
  },
  webDateWrapper: {
    gap: 5,
  },
  datePreviewText: {
    color: COLORS.muted,
    fontSize: 11,
  },
  nativeDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  dateStepButton: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateStepText: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  nativeDateText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '600',
  },
  modalErrorText: {
    color: COLORS.red,
    fontSize: 12,
    marginTop: 12,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 22,
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    color: COLORS.text,
    fontWeight: '600',
  },
  deleteConfirmButton: {
    backgroundColor: '#BE123C',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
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
  contractCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  contractHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  contractTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  contractAddBtn: {
    backgroundColor: 'rgba(232, 204, 111, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 111, 0.4)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minWidth: 100,
    alignItems: 'center',
  },
  contractAddBtnText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
  },
  contractEmptyText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 10,
  },
  contractThumbRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  contractThumbCard: {
    width: 92,
    position: 'relative',
  },
  contractThumbImage: {
    width: 92,
    height: 92,
    borderRadius: 10,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  contractPdfThumb: {
    width: 92,
    height: 92,
    borderRadius: 10,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 111, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  contractPdfLabel: {
    color: COLORS.gold,
    fontSize: 15,
    fontWeight: '800',
  },
  contractPdfSize: {
    color: COLORS.muted,
    fontSize: 10,
  },
  contractDeleteBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderWidth: 1,
    borderColor: COLORS.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contractDeleteText: {
    color: COLORS.red,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 16,
  },
  contractFileName: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 5,
  },
  contractPreviewCard: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '92%',
    backgroundColor: '#0D0D11',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  contractPreviewImageBox: {
    width: '100%',
    height: 400,
    backgroundColor: COLORS.input,
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contractPreviewImage: {
    width: '100%',
    height: '100%',
  },
  progressTrack: {
    height: 5,
    borderRadius: 999,
    backgroundColor: COLORS.input,
    overflow: 'hidden',
    marginTop: 8,
  },
  progressFill: {
    height: 5,
    borderRadius: 999,
    backgroundColor: COLORS.green,
  },
  progressText: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'right',
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  secondaryPawnPrincipalBtn: {
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  secondaryPawnPrincipalText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },
});

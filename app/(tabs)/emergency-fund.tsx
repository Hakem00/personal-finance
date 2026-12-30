import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  ActivityIndicator,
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

import { SyncTransactionToggle } from '../../src/components/SyncTransactionToggle';
import { hasLinkedTransaction } from '../../src/services/transaction-links';
import {
  addEmergencyFund,
  addEmergencyFundTransaction,
  editEmergencyFund,
  editEmergencyFundTransaction,
  getEmergencyFundDisplayName,
  getEmergencyFundHistory,
  getEmergencyFundsWithSummary,
  removeEmergencyFund,
  removeEmergencyFundTransaction,
  type EmergencyFundTransaction,
  type EmergencyFundWithSummary,
} from '../../src/services/emergency-fund';

type TxType = 'deposit' | 'withdrawal';
type FilterType = 'all' | TxType;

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

function parsePositiveMoney(value: string): number | null {
  const normalized = value.replace(/,/g, '').trim();

  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) {
    return null;
  }

  const amount = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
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

export default function EmergencyFundScreen() {
  const [funds, setFunds] = useState<EmergencyFundWithSummary[]>([]);
  const [transactions, setTransactions] = useState<EmergencyFundTransaction[]>(
    [],
  );
  const [selectedFundFilter, setSelectedFundFilter] = useState<number | 'all'>(
    'all',
  );
  const [filter, setFilter] = useState<FilterType>('all');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [screenError, setScreenError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Topic (Add / Edit) modal
  const [topicModalVisible, setTopicModalVisible] = useState(false);
  const [editingFund, setEditingFund] =
    useState<EmergencyFundWithSummary | null>(null);
  const [topicNameInput, setTopicNameInput] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [initialDepositInput, setInitialDepositInput] = useState('');
  const [initialDateInput, setInitialDateInput] = useState(getToday());
  const [initialSyncTx, setInitialSyncTx] = useState(true);

  // Deposit / Withdrawal modal
  const [txModalVisible, setTxModalVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<EmergencyFundTransaction | null>(
    null,
  );
  const [txFundId, setTxFundId] = useState<number | null>(null);
  const [txType, setTxType] = useState<TxType>('deposit');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(getToday());
  const [txNote, setTxNote] = useState('');
  const [txSyncToTransactions, setTxSyncToTransactions] = useState(true);

  // Delete targets
  const [deleteTxTarget, setDeleteTxTarget] =
    useState<EmergencyFundTransaction | null>(null);
  const [deleteFundTarget, setDeleteFundTarget] =
    useState<EmergencyFundWithSummary | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const loadData = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }

    setScreenError(null);

    try {
      const [fundList, history] = await Promise.all([
        getEmergencyFundsWithSummary(),
        getEmergencyFundHistory(),
      ]);

      setFunds(fundList);
      setTransactions(history);
      setSelectedFundFilter((prev) => {
        if (prev === 'all') return 'all';
        return fundList.some((f) => f.id === prev) ? prev : 'all';
      });
      hasLoadedOnceRef.current = true;
    } catch (err) {
      console.error('Load emergency fund error:', err);
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลกองทุนฉุกเฉินได้',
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

  const fundById = useMemo(() => {
    const map = new Map<number, EmergencyFundWithSummary>();
    for (const f of funds) {
      if (f.id != null) {
        map.set(f.id, f);
      }
    }
    return map;
  }, [funds]);

  const combinedSummary = useMemo(() => {
    const targetAmount = funds.reduce(
      (sum, f) => sum + f.summary.targetAmount,
      0,
    );
    const totalDeposits = funds.reduce(
      (sum, f) => sum + f.summary.totalDeposits,
      0,
    );
    const totalWithdrawals = funds.reduce(
      (sum, f) => sum + f.summary.totalWithdrawals,
      0,
    );
    const currentBalance = totalDeposits - totalWithdrawals;
    const remainingAmount = Math.max(targetAmount - currentBalance, 0);
    const progressPercentage =
      targetAmount > 0 ? (currentBalance / targetAmount) * 100 : 0;

    return {
      targetAmount,
      totalDeposits,
      totalWithdrawals,
      currentBalance,
      remainingAmount,
      progressPercentage,
    };
  }, [funds]);

  const topicScopedTransactions = useMemo(() => {
    if (selectedFundFilter === 'all') return transactions;
    return transactions.filter((t) => t.emergencyFundId === selectedFundFilter);
  }, [transactions, selectedFundFilter]);

  const filteredTransactions = useMemo(() => {
    if (filter === 'all') return topicScopedTransactions;
    return topicScopedTransactions.filter((item) => item.type === filter);
  }, [topicScopedTransactions, filter]);

  const depositCount = useMemo(
    () =>
      topicScopedTransactions.filter((item) => item.type === 'deposit').length,
    [topicScopedTransactions],
  );
  const withdrawalCount = useMemo(
    () =>
      topicScopedTransactions.filter((item) => item.type === 'withdrawal')
        .length,
    [topicScopedTransactions],
  );

  // Topic modal helpers
  function openAddTopicModal() {
    setEditingFund(null);
    setTopicNameInput('');
    setTargetInput('');
    setInitialDepositInput('');
    setInitialDateInput(getToday());
    setInitialSyncTx(true);
    setModalError(null);
    setTopicModalVisible(true);
  }

  function openEditTopicModal(fund: EmergencyFundWithSummary) {
    setEditingFund(fund);
    setTopicNameInput(getEmergencyFundDisplayName(fund));
    setTargetInput((fund.targetAmount / 100).toFixed(2));
    setInitialDepositInput('');
    setInitialDateInput(getToday());
    setInitialSyncTx(true);
    setModalError(null);
    setTopicModalVisible(true);
  }

  function closeTopicModal() {
    if (saving) return;
    setTopicModalVisible(false);
    setModalError(null);
  }

  async function handleSaveTopic() {
    if (saving) return;
    setModalError(null);

    const cleanName = topicNameInput.trim();
    if (!cleanName) {
      setModalError('กรุณาระบุหัวข้อการสำรองฉุกเฉิน');
      return;
    }

    const targetSatang = parsePositiveMoney(targetInput);
    if (targetSatang === null) {
      setModalError('กรุณาระบุยอดเป้าหมายให้ถูกต้อง (มากกว่า 0)');
      return;
    }

    let initialDepositSatang: number | null = null;
    let initialDateIso: string | null = null;

    if (!editingFund && initialDepositInput.trim() !== '') {
      const parsedInitial = parsePositiveMoney(initialDepositInput);
      if (parsedInitial === null) {
        setModalError('ยอดเงินสำรองตั้งต้นต้องเป็นตัวเลขที่มากกว่า 0');
        return;
      }
      initialDepositSatang = parsedInitial;

      initialDateIso = validateIsoDateInput(initialDateInput);
      if (!initialDateIso) {
        setModalError('กรุณาเลือกวันที่ตั้งต้นให้ถูกต้อง');
        return;
      }
    }

    setSaving(true);

    try {
      if (editingFund?.id != null) {
        await editEmergencyFund(editingFund.id, {
          name: cleanName,
          targetAmount: targetSatang,
        });
      } else {
        const createdId = await addEmergencyFund({
          name: cleanName,
          targetAmount: targetSatang,
        });

        if (initialDepositSatang !== null && initialDateIso) {
          try {
            await addEmergencyFundTransaction(
              {
                emergencyFundId: createdId,
                type: 'deposit',
                amount: initialDepositSatang,
                occurredAt: initialDateIso,
                note: 'ยอดเงินสำรองตั้งต้น',
              },
              { syncToTransactions: initialSyncTx },
            );
          } catch (subErr) {
            setTopicModalVisible(false);
            await loadData(true);
            setScreenError(
              subErr instanceof Error
                ? `สร้างหัวข้อสำรองแล้ว แต่บันทึกยอดตั้งต้นไม่สำเร็จ: ${subErr.message}`
                : 'สร้างหัวข้อสำรองแล้ว แต่บันทึกยอดตั้งต้นไม่สำเร็จ',
            );
            return;
          }
        }
      }

      setTopicModalVisible(false);
      await loadData(true);
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกหัวข้อกองทุนฉุกเฉินได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDeleteFund() {
    if (deleteFundTarget?.id == null || deleting) return;

    setDeleting(true);
    setScreenError(null);

    try {
      await removeEmergencyFund(deleteFundTarget.id);
      setDeleteFundTarget(null);
      await loadData(true);
    } catch (err) {
      setDeleteFundTarget(null);
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถลบหัวข้อกองทุนฉุกเฉินได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  // Transaction modal helpers
  function openAddTransactionModal(
    initialType: TxType,
    preferredFundId?: number,
  ) {
    const defaultId =
      preferredFundId ??
      (selectedFundFilter !== 'all' ? selectedFundFilter : funds[0]?.id ?? null);

    setEditingTx(null);
    setTxFundId(defaultId);
    setTxType(initialType);
    setTxAmount('');
    setTxDate(getToday());
    setTxNote('');
    setTxSyncToTransactions(true);
    setModalError(null);
    setTxModalVisible(true);
  }

  function openEditTransactionModal(item: EmergencyFundTransaction) {
    setEditingTx(item);
    setTxFundId(item.emergencyFundId);
    setTxType(item.type);
    setTxAmount((item.amount / 100).toFixed(2));
    setTxDate(toDateInput(item.occurredAt));
    setTxNote(item.note ?? '');
    setTxSyncToTransactions(false);
    setModalError(null);
    setTxModalVisible(true);

    if (item.id != null) {
      void hasLinkedTransaction('emergency_fund', item.id)
        .then((linked) => setTxSyncToTransactions(linked))
        .catch(() => {});
    }
  }

  function closeTxModal() {
    if (saving) return;
    setTxModalVisible(false);
    setModalError(null);
  }

  const activeTxFund = txFundId != null ? fundById.get(txFundId) ?? null : null;

  const balanceExcludingEditing = useMemo(() => {
    const currentFundBalance = activeTxFund?.summary.currentBalance ?? 0;
    if (!editingTx || editingTx.emergencyFundId !== txFundId) {
      return currentFundBalance;
    }

    return editingTx.type === 'deposit'
      ? currentFundBalance - editingTx.amount
      : currentFundBalance + editingTx.amount;
  }, [activeTxFund, editingTx, txFundId]);

  async function handleSaveTransaction() {
    if (saving || txFundId == null) return;
    setModalError(null);

    const amountSatang = parsePositiveMoney(txAmount);
    if (amountSatang === null) {
      setModalError('กรุณากรอกจำนวนเงินให้ถูกต้อง (มากกว่า 0)');
      return;
    }

    const occurredAtIso = validateIsoDateInput(txDate);
    if (!occurredAtIso) {
      setModalError('กรุณาเลือกวันที่ทำรายการให้ถูกต้อง');
      return;
    }

    const simulatedBalance =
      txType === 'deposit'
        ? balanceExcludingEditing + amountSatang
        : balanceExcludingEditing - amountSatang;

    if (simulatedBalance < 0) {
      if (txType === 'withdrawal') {
        const available = Math.max(balanceExcludingEditing, 0);
        setModalError(
          `ยอดถอนเกินยอดเงินคงเหลือของหัวข้อนี้ (ถอนได้สูงสุด ฿${formatMoney(available)})`,
        );
      } else {
        setModalError(
          'ไม่สามารถลดยอดฝากรายการนี้ได้ เนื่องจากจะทำให้ยอดคงเหลือของหัวข้อนี้ติดลบ',
        );
      }
      return;
    }

    setSaving(true);

    try {
      const payload = {
        type: txType,
        amount: amountSatang,
        occurredAt: occurredAtIso,
        note: txNote.trim() || null,
      };

      if (editingTx?.id != null) {
        await editEmergencyFundTransaction(editingTx.id, payload, {
          syncToTransactions: txSyncToTransactions,
        });
      } else {
        await addEmergencyFundTransaction(
          {
            emergencyFundId: txFundId,
            ...payload,
          },
          { syncToTransactions: txSyncToTransactions },
        );
      }

      setTxModalVisible(false);
      await loadData(true);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกรายการได้',
      );
    } finally {
      setSaving(false);
    }
  }

  const deleteWouldCauseNegativeBalance = useMemo(() => {
    if (!deleteTxTarget) return false;
    const parentFund = fundById.get(deleteTxTarget.emergencyFundId);
    if (!parentFund) return false;
    const simulated =
      deleteTxTarget.type === 'deposit'
        ? parentFund.summary.currentBalance - deleteTxTarget.amount
        : parentFund.summary.currentBalance + deleteTxTarget.amount;
    return simulated < 0;
  }, [deleteTxTarget, fundById]);

  async function handleConfirmDeleteTx() {
    if (deleteTxTarget?.id == null || deleting) return;

    if (deleteWouldCauseNegativeBalance) {
      setDeleteTxTarget(null);
      setScreenError(
        'ไม่สามารถลบรายการฝากนี้ได้ เนื่องจากจะทำให้ยอดคงเหลือของหัวข้อนี้ติดลบ',
      );
      return;
    }

    setDeleting(true);
    setScreenError(null);

    try {
      await removeEmergencyFundTransaction(deleteTxTarget.id);
      setDeleteTxTarget(null);
      await loadData(true);
    } catch (err) {
      setDeleteTxTarget(null);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถลบรายการได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  const barWidthPct = Math.min(
    Math.max(combinedSummary.progressPercentage, 0),
    100,
  );
  const isGoalReached =
    funds.length > 0 &&
    combinedSummary.currentBalance >= combinedSummary.targetAmount;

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
        <Text style={styles.eyebrow}>EMERGENCY FUND</Text>
        <Text style={styles.title}>กองทุนฉุกเฉิน</Text>
        <Text style={styles.subtitle}>
          ตั้งหัวข้อการสำรองฉุกเฉินแยกตามวัตถุประสงค์ ฝาก-ถอน และติดตามความคืบหน้า
        </Text>

        {!!screenError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{screenError}</Text>
            <Pressable onPress={() => setScreenError(null)}>
              <Text style={styles.dismissErrorText}>ปิด</Text>
            </Pressable>
          </View>
        )}

        {loading ? (
          <ActivityIndicator
            color={COLORS.green}
            size="large"
            style={styles.loader}
          />
        ) : funds.length === 0 ? (
          <View style={styles.setupCard}>
            <Text style={styles.setupIcon}>◌</Text>
            <Text style={styles.setupTitle}>ยังไม่มีหัวข้อกองทุนฉุกเฉิน</Text>
            <Text style={styles.setupDescription}>
              สามารถแยกหัวข้อสำรองได้หลายรายการ เช่น ค่ารักษาพยาบาล, สำรองตกงาน,
              หรือค่าซ่อมรถฉุกเฉิน เพื่อจัดการเป้าหมายได้ชัดเจน
            </Text>
            <Pressable onPress={openAddTopicModal} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>
                + เพิ่มหัวข้อสำรองฉุกเฉิน
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Combined Overview Card */}
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>
                ยอดคงเหลือกองทุนฉุกเฉินรวม ({funds.length} หัวข้อ)
              </Text>

              <Text style={styles.summaryMain}>
                ฿{formatMoney(combinedSummary.currentBalance)}
              </Text>

              <View style={styles.progressTrack}>
                <View
                  style={[styles.progressFill, { width: `${barWidthPct}%` }]}
                />
              </View>

              <View style={styles.progressMetaRow}>
                <Text style={styles.progressMetaText}>
                  ความคืบหน้ารวม {combinedSummary.progressPercentage.toFixed(1)}%
                </Text>
                <Text
                  style={[
                    styles.progressMetaText,
                    { color: isGoalReached ? COLORS.green : COLORS.amber },
                  ]}
                >
                  {isGoalReached
                    ? 'ครบตามเป้าหมายรวมแล้ว'
                    : `ยังต้องเติมอีก ฿${formatMoney(combinedSummary.remainingAmount)}`}
                </Text>
              </View>

              <View style={styles.summaryDivider} />

              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summarySmallLabel}>เป้าหมายรวม</Text>
                  <Text style={styles.summaryValue}>
                    ฿{formatMoney(combinedSummary.targetAmount)}
                  </Text>
                </View>

                <View style={styles.summaryItem}>
                  <Text style={styles.summarySmallLabel}>ยอดฝากรวม</Text>
                  <Text style={[styles.summaryValue, { color: COLORS.green }]}>
                    +฿{formatMoney(combinedSummary.totalDeposits)}
                  </Text>
                </View>

                <View style={styles.summaryItem}>
                  <Text style={styles.summarySmallLabel}>ยอดถอนรวม</Text>
                  <Text style={[styles.summaryValue, { color: COLORS.red }]}>
                    −฿{formatMoney(combinedSummary.totalWithdrawals)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Topics Section */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                หัวข้อการสำรอง ({funds.length})
              </Text>
              <Pressable
                onPress={openAddTopicModal}
                style={styles.addTopicButton}
              >
                <Text style={styles.addTopicButtonText}>+ เพิ่มหัวข้อสำรอง</Text>
              </Pressable>
            </View>

            {funds.map((fund) => {
              const isSelected = selectedFundFilter === fund.id;
              const topicName = getEmergencyFundDisplayName(fund);
              const topicBalance = fund.summary.currentBalance;
              const topicPct = fund.summary.progressPercentage;
              const topicBar = Math.min(Math.max(topicPct, 0), 100);
              const reached = topicBalance >= fund.targetAmount;

              return (
                <Pressable
                  key={fund.id}
                  onPress={() =>
                    setSelectedFundFilter((prev) =>
                      prev === fund.id ? 'all' : fund.id ?? 'all',
                    )
                  }
                  style={[
                    styles.topicCard,
                    isSelected && styles.topicCardSelected,
                  ]}
                >
                  <View style={styles.topicHeader}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.topicTitleRow}>
                        <Text style={styles.topicName}>{topicName}</Text>
                        <View
                          style={[
                            styles.topicStatusBadge,
                            reached
                              ? styles.topicStatusReached
                              : styles.topicStatusSaving,
                          ]}
                        >
                          <Text
                            style={[
                              styles.topicStatusText,
                              { color: reached ? COLORS.green : COLORS.gold },
                            ]}
                          >
                            {reached
                              ? 'ครบเป้าแล้ว'
                              : `${topicPct.toFixed(0)}%`}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.topicMeta}>
                        เป้าหมาย ฿{formatMoney(fund.targetAmount)} · คงเหลือ ฿
                        {formatMoney(topicBalance)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.topicProgressTrack}>
                    <View
                      style={[
                        styles.topicProgressFill,
                        { width: `${topicBar}%` },
                      ]}
                    />
                  </View>

                  <View style={styles.topicActionRow}>
                    <View style={styles.topicPrimaryActions}>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          openAddTransactionModal('deposit', fund.id);
                        }}
                        style={styles.topicDepositBtn}
                      >
                        <Text style={styles.topicDepositText}>+ ฝาก</Text>
                      </Pressable>

                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          openAddTransactionModal('withdrawal', fund.id);
                        }}
                        disabled={topicBalance <= 0}
                        style={[
                          styles.topicWithdrawBtn,
                          topicBalance <= 0 && styles.disabledButton,
                        ]}
                      >
                        <Text style={styles.topicWithdrawText}>− ถอน</Text>
                      </Pressable>
                    </View>

                    <View style={styles.actionRow}>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          openEditTopicModal(fund);
                        }}
                        style={styles.smallButton}
                      >
                        <Text style={styles.editText}>แก้ไข</Text>
                      </Pressable>

                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          setDeleteFundTarget(fund);
                        }}
                        style={styles.smallButton}
                      >
                        <Text style={styles.deleteText}>ลบ</Text>
                      </Pressable>
                    </View>
                  </View>
                </Pressable>
              );
            })}

            {/* History Section */}
            <View style={[styles.sectionHeader, { marginTop: 14 }]}>
              <Text style={styles.sectionTitle}>
                ประวัติการฝาก - ถอน ({filteredTransactions.length})
              </Text>
              {selectedFundFilter !== 'all' && (
                <Pressable onPress={() => setSelectedFundFilter('all')}>
                  <Text style={styles.clearFilterText}>แสดงทุกหัวข้อ</Text>
                </Pressable>
              )}
            </View>

            <View style={styles.filterRow}>
              {(
                [
                  {
                    value: 'all',
                    label: `ทั้งหมด (${topicScopedTransactions.length})`,
                  },
                  { value: 'deposit', label: `ฝาก (${depositCount})` },
                  { value: 'withdrawal', label: `ถอน (${withdrawalCount})` },
                ] as const
              ).map((item) => {
                const active = filter === item.value;
                return (
                  <Pressable
                    key={item.value}
                    onPress={() => setFilter(item.value)}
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
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {filteredTransactions.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>ยังไม่มีรายการฝาก-ถอน</Text>
                <Text style={styles.emptyText}>
                  กดปุ่ม "+ ฝาก" บนหัวข้อที่ต้องการเพื่อเริ่มสะสมเงินสำรอง
                </Text>
              </View>
            ) : (
              filteredTransactions.map((item) => {
                const isDeposit = item.type === 'deposit';
                const parentFund = fundById.get(item.emergencyFundId);
                const topicLabel = getEmergencyFundDisplayName(parentFund);

                return (
                  <View key={item.id} style={styles.txCard}>
                    <View
                      style={[
                        styles.typeBadgeIcon,
                        {
                          backgroundColor: isDeposit
                            ? '#34D39920'
                            : '#FB718520',
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: isDeposit ? COLORS.green : COLORS.red,
                          fontSize: 20,
                          fontWeight: '800',
                        }}
                      >
                        {isDeposit ? '+' : '−'}
                      </Text>
                    </View>

                    <View style={styles.txInfo}>
                      <Text style={styles.txTitle}>
                        {isDeposit ? 'ฝากเงินสำรอง' : 'ถอนเงินสำรอง'}
                      </Text>
                      <View style={styles.txTopicPill}>
                        <Text style={styles.txTopicPillText}>{topicLabel}</Text>
                      </View>
                      <Text style={styles.txDate}>
                        {formatDate(item.occurredAt)}
                      </Text>
                      {!!item.note && (
                        <Text style={styles.txNote}>{item.note}</Text>
                      )}
                    </View>

                    <View style={styles.txRight}>
                      <Text
                        style={[
                          styles.txAmount,
                          { color: isDeposit ? COLORS.green : COLORS.red },
                        ]}
                      >
                        {isDeposit ? '+' : '−'}฿{formatMoney(item.amount)}
                      </Text>

                      <View style={styles.actionRow}>
                        <Pressable
                          onPress={() => openEditTransactionModal(item)}
                          style={styles.smallButton}
                        >
                          <Text style={styles.editText}>แก้ไข</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => setDeleteTxTarget(item)}
                          style={styles.smallButton}
                        >
                          <Text style={styles.deleteText}>ลบ</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* Add / Edit Emergency Fund Topic Modal */}
      <Modal
        visible={topicModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeTopicModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editingFund
                    ? 'แก้ไขหัวข้อกองทุนฉุกเฉิน'
                    : 'เพิ่มหัวข้อการสำรองฉุกเฉิน'}
                </Text>
                <Pressable onPress={closeTopicModal} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>หัวข้อการสำรองฉุกเฉิน *</Text>
              <TextInput
                value={topicNameInput}
                onChangeText={setTopicNameInput}
                placeholder="เช่น สำรองฉุกเฉินค่ารักษาพยาบาล, ฉุกเฉินตกงาน, ฉุกเฉินรถเสีย"
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>ยอดเป้าหมายเงินสำรอง (บาท) *</Text>
              <TextInput
                value={targetInput}
                onChangeText={setTargetInput}
                placeholder="เช่น 100000"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              {!editingFund && (
                <>
                  <Text style={styles.fieldLabel}>
                    ยอดเงินสำรองตั้งต้น (บาท) (ไม่บังคับ)
                  </Text>
                  <TextInput
                    value={initialDepositInput}
                    onChangeText={setInitialDepositInput}
                    placeholder="เว้นว่างหากเริ่มจาก 0.00"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />

                  {initialDepositInput.trim() !== '' && (
                    <>
                      <View style={styles.dateLabelRow}>
                        <Text style={styles.fieldLabelInline}>
                          วันที่ตั้งต้น *
                        </Text>
                        <Pressable
                          onPress={() => setInitialDateInput(getToday())}
                          style={styles.shortcutButton}
                        >
                          <Text style={styles.shortcutText}>วันนี้</Text>
                        </Pressable>
                      </View>

                      {Platform.OS === 'web' ? (
                        React.createElement('input', {
                          type: 'date',
                          value: initialDateInput,
                          onChange: (event: { target: { value: string } }) => {
                            if (event.target.value) {
                              setInitialDateInput(event.target.value);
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
                          value={initialDateInput}
                          onChangeText={setInitialDateInput}
                          placeholder="YYYY-MM-DD"
                          placeholderTextColor={COLORS.muted}
                          style={styles.input}
                        />
                      )}

                      <SyncTransactionToggle
                        value={initialSyncTx}
                        onChange={setInitialSyncTx}
                        disabled={saving}
                        hint="บันทึกยอดตั้งต้นนี้เป็นรายจ่ายในหน้ารายรับ-รายจ่าย (ปิดได้หากเป็นยอดเงินเก่า)"
                      />
                    </>
                  )}
                </>
              )}

              {!!modalError && (
                <Text style={styles.modalErrorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={closeTopicModal}
                  disabled={saving}
                  style={styles.cancelButton}
                >
                  <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleSaveTopic()}
                  disabled={saving}
                  style={styles.primaryButton}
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

      {/* Add / Edit Deposit / Withdrawal Modal */}
      <Modal
        visible={txModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeTxModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editingTx
                    ? 'แก้ไขรายการฝาก-ถอน'
                    : 'บันทึกรายการกองทุนฉุกเฉิน'}
                </Text>
                <Pressable onPress={closeTxModal} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              {!editingTx && funds.length > 1 && (
                <>
                  <Text style={styles.fieldLabel}>เลือกหัวข้อการสำรอง *</Text>
                  <View style={styles.topicChipWrap}>
                    {funds.map((f) => {
                      const active = txFundId === f.id;
                      return (
                        <Pressable
                          key={f.id}
                          onPress={() => {
                            setTxFundId(f.id ?? null);
                            setModalError(null);
                          }}
                          style={[
                            styles.topicSelectChip,
                            active && styles.topicSelectChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.topicSelectChipText,
                              active && styles.topicSelectChipTextActive,
                            ]}
                          >
                            {getEmergencyFundDisplayName(f)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}

              <Text style={styles.balanceHint}>
                หัวข้อ: {getEmergencyFundDisplayName(activeTxFund)} · คงเหลือ ฿
                {formatMoney(activeTxFund?.summary.currentBalance ?? 0)}
                {editingTx
                  ? ` (หลังไม่นับรายการเดิม: ฿${formatMoney(Math.max(balanceExcludingEditing, 0))})`
                  : ''}
              </Text>

              <Text style={styles.fieldLabel}>ประเภทรายการ</Text>
              <View style={styles.typeRow}>
                <Pressable
                  onPress={() => {
                    setTxType('deposit');
                    setModalError(null);
                  }}
                  style={[
                    styles.typeButton,
                    txType === 'deposit' && styles.depositTypeActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.typeButtonText,
                      txType === 'deposit' && { color: COLORS.green },
                    ]}
                  >
                    + ฝากเงิน
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setTxType('withdrawal');
                    setModalError(null);
                  }}
                  style={[
                    styles.typeButton,
                    txType === 'withdrawal' && styles.withdrawTypeActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.typeButtonText,
                      txType === 'withdrawal' && { color: COLORS.red },
                    ]}
                  >
                    − ถอนเงิน
                  </Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>จำนวนเงิน (บาท) *</Text>
              <TextInput
                value={txAmount}
                onChangeText={setTxAmount}
                placeholder="0.00"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              <View style={styles.dateLabelRow}>
                <Text style={styles.fieldLabelInline}>วันที่ทำรายการ *</Text>
                <View style={styles.dateShortcutRow}>
                  <Pressable
                    onPress={() => setTxDate(getToday())}
                    style={styles.shortcutButton}
                  >
                    <Text style={styles.shortcutText}>วันนี้</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setTxDate(shiftDateString(getToday(), -1))}
                    style={styles.shortcutButton}
                  >
                    <Text style={styles.shortcutText}>เมื่อวาน</Text>
                  </Pressable>
                </View>
              </View>

              {Platform.OS === 'web' ? (
                <View style={styles.webDateWrapper}>
                  {React.createElement('input', {
                    type: 'date',
                    value: txDate,
                    onChange: (event: { target: { value: string } }) => {
                      if (event.target.value) {
                        setTxDate(event.target.value);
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
                    วันที่ที่เลือก: {formatDate(`${txDate}T12:00:00`)}
                  </Text>
                </View>
              ) : (
                <View style={styles.nativeDateRow}>
                  <Pressable
                    onPress={() =>
                      setTxDate((prev) => shiftDateString(prev, -1))
                    }
                    style={styles.dateStepButton}
                  >
                    <Text style={styles.dateStepText}>‹</Text>
                  </Pressable>
                  <Text style={styles.nativeDateText}>
                    {formatDate(`${txDate}T12:00:00`)}
                  </Text>
                  <Pressable
                    onPress={() =>
                      setTxDate((prev) => shiftDateString(prev, 1))
                    }
                    style={styles.dateStepButton}
                  >
                    <Text style={styles.dateStepText}>›</Text>
                  </Pressable>
                </View>
              )}

              <Text style={styles.fieldLabel}>หมายเหตุ</Text>
              <TextInput
                value={txNote}
                onChangeText={setTxNote}
                placeholder="เช่น ออมรายเดือน, ถอนค่ารักษาพยาบาล (ไม่บังคับ)"
                placeholderTextColor={COLORS.muted}
                multiline
                style={[styles.input, styles.noteInput]}
              />

              <SyncTransactionToggle
                value={txSyncToTransactions}
                onChange={setTxSyncToTransactions}
                disabled={saving}
                hint={
                  txType === 'deposit'
                    ? 'บันทึกการฝากกองทุนฉุกเฉินเป็นรายจ่ายในหน้ารายรับ-รายจ่าย'
                    : 'บันทึกการถอนกองทุนฉุกเฉินเป็นรายรับกลับเข้ากระเป๋าหลัก'
                }
              />

              {!!modalError && (
                <Text style={styles.modalErrorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={closeTxModal}
                  disabled={saving}
                  style={styles.cancelButton}
                >
                  <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleSaveTransaction()}
                  disabled={saving}
                  style={styles.primaryButton}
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

      {/* Delete Transaction Confirmation Modal */}
      <Modal
        visible={deleteTxTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteTxTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>ยืนยันการลบรายการ</Text>
            <Text style={styles.confirmText}>
              ต้องการลบรายการ
              {deleteTxTarget?.type === 'deposit' ? 'ฝากเงิน' : 'ถอนเงิน'}{' '}
              {deleteTxTarget ? `฿${formatMoney(deleteTxTarget.amount)}` : ''}{' '}
              หรือไม่?
            </Text>

            {deleteWouldCauseNegativeBalance && (
              <Text style={styles.confirmWarning}>
                ไม่สามารถลบรายการฝากนี้ได้ เพราะจะทำให้ยอดคงเหลือของหัวข้อนี้ติดลบ
              </Text>
            )}

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeleteTxTarget(null)}
                disabled={deleting}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleConfirmDeleteTx()}
                disabled={deleting || deleteWouldCauseNegativeBalance}
                style={[
                  styles.deleteConfirmButton,
                  deleteWouldCauseNegativeBalance && styles.disabledButton,
                ]}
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

      {/* Delete Topic Confirmation Modal */}
      <Modal
        visible={deleteFundTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteFundTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>ยืนยันการลบหัวข้อสำรอง</Text>
            <Text style={styles.confirmText}>
              ต้องการลบหัวข้อ "{getEmergencyFundDisplayName(deleteFundTarget)}"
              หรือไม่?
            </Text>
            <Text style={styles.confirmWarning}>
              ประวัติการฝาก-ถอนทั้งหมดในหัวข้อนี้และรายการที่เชื่อมไว้ในหน้ารายรับ-รายจ่ายจะถูกลบไปด้วย
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeleteFundTarget(null)}
                disabled={deleting}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleConfirmDeleteFund()}
                disabled={deleting}
                style={styles.deleteConfirmButton}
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
    maxWidth: 780,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: '10%',
    paddingBottom: 60,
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
    lineHeight: 19,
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
  loader: {
    marginTop: 40,
  },
  setupCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
  },
  setupIcon: {
    color: COLORS.gold,
    fontSize: 40,
    marginBottom: 12,
  },
  setupTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  setupDescription: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 22,
  },
  summaryCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
    marginBottom: 22,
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
  progressTrack: {
    height: 5,
    backgroundColor: COLORS.input,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 14,
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.green,
    borderRadius: 999,
  },
  progressMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  progressMetaText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  summaryDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  summaryItem: {
    flex: 1,
    minWidth: 100,
  },
  summarySmallLabel: {
    color: COLORS.muted,
    fontSize: 11,
  },
  summaryValue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 10,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
  },
  addTopicButton: {
    backgroundColor: COLORS.gold,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  addTopicButtonText: {
    color: '#000000',
    fontSize: 12,
    fontWeight: '700',
  },
  clearFilterText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '600',
  },
  topicCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
  },
  topicCardSelected: {
    borderColor: 'rgba(232, 204, 111, 0.5)',
  },
  topicHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  topicTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  topicName: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
  },
  topicStatusBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  topicStatusReached: {
    borderColor: 'rgba(52, 211, 153, 0.4)',
    backgroundColor: 'rgba(52, 211, 153, 0.12)',
  },
  topicStatusSaving: {
    borderColor: 'rgba(232, 204, 111, 0.35)',
    backgroundColor: 'rgba(232, 204, 111, 0.1)',
  },
  topicStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  topicMeta: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  topicProgressTrack: {
    height: 5,
    backgroundColor: COLORS.input,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 12,
  },
  topicProgressFill: {
    height: '100%',
    backgroundColor: COLORS.green,
    borderRadius: 999,
  },
  topicActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  topicPrimaryActions: {
    flexDirection: 'row',
    gap: 8,
  },
  topicDepositBtn: {
    backgroundColor: 'rgba(52, 211, 153, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 13,
  },
  topicDepositText: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: '700',
  },
  topicWithdrawBtn: {
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 13,
  },
  topicWithdrawText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.4,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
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
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 15,
    marginBottom: 10,
  },
  typeBadgeIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txInfo: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  txTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  txTopicPill: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 111, 0.3)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 1,
  },
  txTopicPillText: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '700',
  },
  txDate: {
    color: COLORS.muted,
    fontSize: 11,
  },
  txNote: {
    color: COLORS.muted,
    fontSize: 12,
  },
  txRight: {
    alignItems: 'flex-end',
    gap: 8,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  smallButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.input,
  },
  editText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '600',
  },
  deleteText: {
    color: COLORS.red,
    fontSize: 11,
    fontWeight: '600',
  },
  primaryButton: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#000000',
    fontWeight: '700',
    fontSize: 13,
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
    maxWidth: 480,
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
    fontSize: 18,
    fontWeight: '700',
  },
  closeButton: {
    color: COLORS.muted,
    fontSize: 18,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  balanceHint: {
    color: COLORS.gold,
    fontSize: 12,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  topicChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  topicSelectChip: {
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  topicSelectChipActive: {
    backgroundColor: 'rgba(232, 204, 111, 0.14)',
    borderColor: 'rgba(232, 204, 111, 0.45)',
  },
  topicSelectChipText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  topicSelectChipTextActive: {
    color: COLORS.gold,
    fontWeight: '700',
  },
  fieldLabel: {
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
  typeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typeButton: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  depositTypeActive: {
    borderColor: 'rgba(52, 211, 153, 0.5)',
    backgroundColor: 'rgba(52, 211, 153, 0.12)',
  },
  withdrawTypeActive: {
    borderColor: 'rgba(244, 63, 94, 0.5)',
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
  },
  typeButtonText: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '700',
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
  shortcutButton: {
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  shortcutText: {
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
    marginTop: 12,
  },
  confirmWarning: {
    color: COLORS.red,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 8,
  },
});

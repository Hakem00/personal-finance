import React, { useCallback, useMemo, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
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

import {
  addEmergencyFund,
  addEmergencyFundTransaction,
  editEmergencyFund,
  editEmergencyFundTransaction,
  getEmergencyFundHistory,
  getEmergencyFundWithSummary,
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
  const [fund, setFund] = useState<EmergencyFundWithSummary | null>(null);
  const [transactions, setTransactions] = useState<EmergencyFundTransaction[]>(
    [],
  );
  const [filter, setFilter] = useState<FilterType>('all');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Target modal state
  const [targetModalVisible, setTargetModalVisible] = useState(false);
  const [targetInput, setTargetInput] = useState('');
  const [initialDepositInput, setInitialDepositInput] = useState('');
  const [initialDateInput, setInitialDateInput] = useState(getToday());

  // Transaction modal state
  const [txModalVisible, setTxModalVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<EmergencyFundTransaction | null>(
    null,
  );
  const [txType, setTxType] = useState<TxType>('deposit');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(getToday());
  const [txNote, setTxNote] = useState('');

  // Delete confirm modal state
  const [deleteTarget, setDeleteTarget] =
    useState<EmergencyFundTransaction | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const loadData = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }

    setScreenError(null);

    try {
      const fundData = await getEmergencyFundWithSummary();

      if (!fundData || fundData.id == null) {
        setFund(null);
        setTransactions([]);
      } else {
        const history = await getEmergencyFundHistory(fundData.id);
        setFund(fundData);
        setTransactions(history);
      }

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

  const filteredTransactions = useMemo(() => {
    if (filter === 'all') return transactions;
    return transactions.filter((item) => item.type === filter);
  }, [transactions, filter]);

  const depositCount = useMemo(
    () => transactions.filter((item) => item.type === 'deposit').length,
    [transactions],
  );

  const withdrawalCount = useMemo(
    () => transactions.filter((item) => item.type === 'withdrawal').length,
    [transactions],
  );

  function handleBack() {
    router.navigate('/finance' as never);
  }

  // Target modal helpers
  function openTargetModal() {
    setTargetInput(
      fund ? (fund.targetAmount / 100).toFixed(2) : '',
    );
    setInitialDepositInput('');
    setInitialDateInput(getToday());
    setModalError(null);
    setTargetModalVisible(true);
  }

  function closeTargetModal() {
    if (saving) return;
    setTargetModalVisible(false);
    setModalError(null);
  }

  async function handleSaveTarget() {
    if (saving) return;
    setModalError(null);

    const targetSatang = parsePositiveMoney(targetInput);
    if (targetSatang === null) {
      setModalError('กรุณาระบุยอดเป้าหมายให้ถูกต้อง (มากกว่า 0)');
      return;
    }

    let initialDepositSatang: number | null = null;
    let initialDateIso: string | null = null;

    if (!fund && initialDepositInput.trim() !== '') {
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
      if (fund?.id != null) {
        await editEmergencyFund(fund.id, { targetAmount: targetSatang });
      } else {
        const createdId = await addEmergencyFund({
          targetAmount: targetSatang,
        });

        if (initialDepositSatang !== null && initialDateIso) {
          try {
            await addEmergencyFundTransaction({
              emergencyFundId: createdId,
              type: 'deposit',
              amount: initialDepositSatang,
              occurredAt: initialDateIso,
              note: 'ยอดเงินสำรองตั้งต้น',
            });
          } catch (subErr) {
            setTargetModalVisible(false);
            await loadData(true);
            setScreenError(
              subErr instanceof Error
                ? `ตั้งเป้าหมายแล้ว แต่บันทึกยอดตั้งต้นไม่สำเร็จ: ${subErr.message}`
                : 'ตั้งเป้าหมายแล้ว แต่บันทึกยอดตั้งต้นไม่สำเร็จ',
            );
            return;
          }
        }
      }

      setTargetModalVisible(false);
      await loadData(true);
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกเป้าหมายกองทุนฉุกเฉินได้',
      );
    } finally {
      setSaving(false);
    }
  }

  // Transaction modal helpers
  function openAddTransactionModal(initialType: TxType) {
    setEditingTx(null);
    setTxType(initialType);
    setTxAmount('');
    setTxDate(getToday());
    setTxNote('');
    setModalError(null);
    setTxModalVisible(true);
  }

  function openEditTransactionModal(item: EmergencyFundTransaction) {
    setEditingTx(item);
    setTxType(item.type);
    setTxAmount((item.amount / 100).toFixed(2));
    setTxDate(toDateInput(item.occurredAt));
    setTxNote(item.note ?? '');
    setModalError(null);
    setTxModalVisible(true);
  }

  function closeTxModal() {
    if (saving) return;
    setTxModalVisible(false);
    setModalError(null);
  }

  // Available balance excluding the transaction currently being edited
  const balanceExcludingEditing = useMemo(() => {
    const currentBalance = fund?.summary.currentBalance ?? 0;
    if (!editingTx) return currentBalance;

    return editingTx.type === 'deposit'
      ? currentBalance - editingTx.amount
      : currentBalance + editingTx.amount;
  }, [fund, editingTx]);

  async function handleSaveTransaction() {
    if (saving || fund?.id == null) return;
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

    // Balance validation (prevents negative balance on withdrawal OR deposit edit)
    const simulatedBalance =
      txType === 'deposit'
        ? balanceExcludingEditing + amountSatang
        : balanceExcludingEditing - amountSatang;

    if (simulatedBalance < 0) {
      if (txType === 'withdrawal') {
        const available = Math.max(balanceExcludingEditing, 0);
        setModalError(
          `ยอดถอนเกินยอดเงินคงเหลือ (สามารถถอนได้สูงสุด ฿${formatMoney(available)})`,
        );
      } else {
        setModalError(
          'ไม่สามารถลดยอดฝากรายการนี้ได้ เนื่องจากจะทำให้ยอดคงเหลือกองทุนฉุกเฉินติดลบ',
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
        await editEmergencyFundTransaction(editingTx.id, payload);
      } else {
        await addEmergencyFundTransaction({
          emergencyFundId: fund.id,
          ...payload,
        });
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
    if (!deleteTarget || !fund) return false;
    const simulated =
      deleteTarget.type === 'deposit'
        ? fund.summary.currentBalance - deleteTarget.amount
        : fund.summary.currentBalance + deleteTarget.amount;
    return simulated < 0;
  }, [deleteTarget, fund]);

  async function handleConfirmDelete() {
    if (deleteTarget?.id == null || deleting) return;

    if (deleteWouldCauseNegativeBalance) {
      setDeleteTarget(null);
      setScreenError(
        'ไม่สามารถลบรายการฝากนี้ได้ เนื่องจากจะทำให้ยอดคงเหลือกองทุนฉุกเฉินติดลบ',
      );
      return;
    }

    setDeleting(true);
    setScreenError(null);

    try {
      await removeEmergencyFundTransaction(deleteTarget.id);
      setDeleteTarget(null);
      await loadData(true);
    } catch (err) {
      setDeleteTarget(null);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถลบรายการได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  const currentBalance = fund?.summary.currentBalance ?? 0;
  const progressPercentage = fund?.summary.progressPercentage ?? 0;
  const barWidthPct = Math.min(Math.max(progressPercentage, 0), 100);
  const isGoalReached = fund !== null && currentBalance >= fund.targetAmount;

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
        <Pressable onPress={handleBack} style={styles.backButton}>
          <Text style={styles.backText}>‹ กลับไปหน้าการเงิน</Text>
        </Pressable>

        <Text style={styles.eyebrow}>EMERGENCY FUND</Text>
        <Text style={styles.title}>กองทุนฉุกเฉิน</Text>
        <Text style={styles.subtitle}>
          ตั้งเป้าหมายเงินสำรอง ฝาก-ถอน และตรวจสอบยอดคงเหลือ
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
        ) : !fund ? (
          <View style={styles.setupCard}>
            <Text style={styles.setupIcon}>◌</Text>
            <Text style={styles.setupTitle}>ยังไม่ได้ตั้งเป้าหมายกองทุนฉุกเฉิน</Text>
            <Text style={styles.setupDescription}>
              แนะนำให้สำรองเงินไว้ใช้จ่ายอย่างน้อย 3–6 เดือนสำหรับเหตุการณ์ไม่คาดฝัน
              กดปุ่มด้านล่างเพื่อกำหนดยอดเป้าหมายและเริ่มสะสมเงินสำรอง
            </Text>
            <Pressable onPress={openTargetModal} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>
                + ตั้งเป้าหมายกองทุนฉุกเฉิน
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.summaryCard}>
              <View style={styles.summaryHeaderRow}>
                <Text style={styles.summaryLabel}>ยอดคงเหลือกองทุนฉุกเฉิน</Text>
                <Pressable
                  onPress={openTargetModal}
                  style={styles.editTargetButton}
                >
                  <Text style={styles.editTargetText}>แก้ไขเป้าหมาย</Text>
                </Pressable>
              </View>

              <Text style={styles.summaryMain}>
                ฿{formatMoney(currentBalance)}
              </Text>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${barWidthPct}%` },
                  ]}
                />
              </View>

              <View style={styles.progressMetaRow}>
                <Text style={styles.progressMetaText}>
                  ความคืบหน้า {progressPercentage.toFixed(1)}%
                </Text>
                <Text
                  style={[
                    styles.progressMetaText,
                    { color: isGoalReached ? COLORS.green : COLORS.amber },
                  ]}
                >
                  {isGoalReached
                    ? 'ครบตามเป้าหมายแล้ว'
                    : `ยังต้องเติมอีก ฿${formatMoney(fund.summary.remainingAmount)}`}
                </Text>
              </View>

              <View style={styles.summaryDivider} />

              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summarySmallLabel}>เป้าหมายเงินสำรอง</Text>
                  <Text style={styles.summaryValue}>
                    ฿{formatMoney(fund.summary.targetAmount)}
                  </Text>
                </View>

                <View style={styles.summaryItem}>
                  <Text style={styles.summarySmallLabel}>ยอดฝากรวม</Text>
                  <Text style={[styles.summaryValue, { color: COLORS.green }]}>
                    +฿{formatMoney(fund.summary.totalDeposits)}
                  </Text>
                </View>

                <View style={styles.summaryItem}>
                  <Text style={styles.summarySmallLabel}>ยอดถอนรวม</Text>
                  <Text style={[styles.summaryValue, { color: COLORS.red }]}>
                    −฿{formatMoney(fund.summary.totalWithdrawals)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.quickActionRow}>
              <Pressable
                onPress={() => openAddTransactionModal('deposit')}
                style={[styles.quickButton, styles.depositButton]}
              >
                <Text style={styles.depositButtonText}>+ ฝากเงินสำรอง</Text>
              </Pressable>

              <Pressable
                onPress={() => openAddTransactionModal('withdrawal')}
                disabled={currentBalance <= 0}
                style={[
                  styles.quickButton,
                  styles.withdrawButton,
                  currentBalance <= 0 && styles.disabledButton,
                ]}
              >
                <Text style={styles.withdrawButtonText}>− ถอนเงินสำรอง</Text>
              </Pressable>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                ประวัติการฝาก - ถอน ({filteredTransactions.length})
              </Text>
            </View>

            <View style={styles.filterRow}>
              {(
                [
                  { value: 'all', label: `ทั้งหมด (${transactions.length})` },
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
                  กดปุ่ม "+ ฝากเงินสำรอง" เพื่อเริ่มสะสมเงินในกองทุนฉุกเฉิน
                </Text>
              </View>
            ) : (
              filteredTransactions.map((item) => {
                const isDeposit = item.type === 'deposit';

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
                          onPress={() => setDeleteTarget(item)}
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

      {/* Set / Edit Target Modal */}
      <Modal
        visible={targetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeTargetModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {fund ? 'แก้ไขเป้าหมายกองทุนฉุกเฉิน' : 'ตั้งเป้าหมายกองทุนฉุกเฉิน'}
                </Text>
                <Pressable onPress={closeTargetModal} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>ยอดเป้าหมายเงินสำรอง (บาท) *</Text>
              <TextInput
                value={targetInput}
                onChangeText={setTargetInput}
                placeholder="เช่น 100000"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              {!fund && (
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
                    </>
                  )}
                </>
              )}

              {!!modalError && (
                <Text style={styles.modalErrorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={closeTargetModal}
                  disabled={saving}
                  style={styles.cancelButton}
                >
                  <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleSaveTarget()}
                  disabled={saving}
                  style={styles.primaryButton}
                >
                  {saving ? (
                    <ActivityIndicator color="#052E24" />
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
                  {editingTx ? 'แก้ไขรายการฝาก-ถอน' : 'บันทึกรายการกองทุนฉุกเฉิน'}
                </Text>
                <Pressable onPress={closeTxModal} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.balanceHint}>
                ยอดคงเหลือปัจจุบัน: ฿{formatMoney(currentBalance)}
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
                    <ActivityIndicator color="#052E24" />
                  ) : (
                    <Text style={styles.primaryButtonText}>บันทึก</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        visible={deleteTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>ยืนยันการลบรายการ</Text>
            <Text style={styles.confirmText}>
              ต้องการลบรายการ
              {deleteTarget?.type === 'deposit' ? 'ฝากเงิน' : 'ถอนเงิน'}{' '}
              {deleteTarget ? `฿${formatMoney(deleteTarget.amount)}` : ''}{' '}
              หรือไม่?
            </Text>

            {deleteWouldCauseNegativeBalance && (
              <Text style={styles.confirmWarning}>
                ไม่สามารถลบรายการฝากนี้ได้ เพราะจะทำให้ยอดคงเหลือกองทุนฉุกเฉินติดลบ
                กรุณาลบหรือแก้ไขรายการถอนก่อน
              </Text>
            )}

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeleteTarget(null)}
                disabled={deleting}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleConfirmDelete()}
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
    paddingTop: 26,
    paddingBottom: 60,
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    marginBottom: 14,
  },
  backText: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '600',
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
    backgroundColor: '#3B1520',
    borderWidth: 1,
    borderColor: '#7F1D1D',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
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
    marginTop: 48,
  },
  setupCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    gap: 12,
  },
  setupIcon: {
    color: COLORS.green,
    fontSize: 40,
  },
  setupTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  setupDescription: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 460,
    marginBottom: 6,
  },
  summaryCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
    marginBottom: 16,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  summaryLabel: {
    color: COLORS.muted,
    fontSize: 12,
  },
  editTargetButton: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.input,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  editTargetText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '600',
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
  },
  summaryDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 16,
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
    fontWeight: '700',
    marginTop: 5,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 24,
  },
  quickButton: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  depositButton: {
    backgroundColor: COLORS.gold,
  },
  depositButtonText: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '700',
  },
  withdrawButton: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
  },
  withdrawButtonText: {
    color: COLORS.red,
    fontSize: 13,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.45,
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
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
    padding: 16,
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
    fontSize: 15,
    fontWeight: '700',
  },
  txDate: {
    color: COLORS.muted,
    fontSize: 12,
  },
  txNote: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 2,
  },
  txRight: {
    alignItems: 'flex-end',
    gap: 8,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '800',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  smallButton: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: COLORS.input,
  },
  editText: {
    color: COLORS.blue,
    fontSize: 11,
    fontWeight: '700',
  },
  deleteText: {
    color: COLORS.red,
    fontSize: 11,
    fontWeight: '700',
  },
  primaryButton: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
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
    maxWidth: 490,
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
  balanceHint: {
    color: COLORS.blue,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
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
  typeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typeButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
  },
  depositTypeActive: {
    borderColor: COLORS.green,
    backgroundColor: '#34D39918',
  },
  withdrawTypeActive: {
    borderColor: COLORS.red,
    backgroundColor: '#FB718518',
  },
  typeButtonText: {
    color: COLORS.muted,
    fontWeight: '700',
    fontSize: 14,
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
    marginTop: 14,
  },
  confirmWarning: {
    color: COLORS.red,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 10,
  },
});

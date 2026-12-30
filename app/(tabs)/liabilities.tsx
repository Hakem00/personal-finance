import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import type { LiabilityDirection } from '../../src/db/schema';
import { SyncTransactionToggle } from '../../src/components/SyncTransactionToggle';
import {
  addLiability,
  editLiability,
  getLiabilitiesWithSummary,
  removeLiability,
  type LiabilityWithSummary,
} from '../../src/services/liabilities';
import { hasLinkedTransaction } from '../../src/services/transaction-links';

type FilterTab = 'all' | LiabilityDirection;
type LendingRepaymentMode = 'same_amount' | 'custom_repayment' | 'percent';

const COLORS = {
  background: '#000000',
  card: '#0B0B0E',
  border: 'rgba(255, 255, 255, 0.07)',
  text: '#F5F5F7',
  muted: '#8E8E98',
  green: '#34D399',
  red: '#F43F5E',
  input: '#111115',
  gold: '#E8CC6F',
};

function formatMoney(amount: number) {
  return (amount / 100).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parseMoney(value: string) {
  const normalized = value.replace(/,/g, '').trim();
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) {
    return null;
  }

  const satang = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(satang) && satang > 0 ? satang : null;
}

function getDirection(item: LiabilityWithSummary): LiabilityDirection {
  return item.direction === 'owed_to_me' ? 'owed_to_me' : 'owed_by_me';
}

export default function LiabilitiesScreen() {
  const [items, setItems] = useState<LiabilityWithSummary[]>([]);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');

  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<LiabilityWithSummary | null>(
    null,
  );
  const [direction, setDirection] = useState<LiabilityDirection>('owed_by_me');
  const [lendingMode, setLendingMode] =
    useState<LendingRepaymentMode>('same_amount');
  const [creditor, setCreditor] = useState('');
  const [amount, setAmount] = useState('');
  const [repaymentAmount, setRepaymentAmount] = useState('');
  const [interestPercent, setInterestPercent] = useState('');
  const [note, setNote] = useState('');
  const [syncToTransactions, setSyncToTransactions] = useState(true);

  const [deleteTarget, setDeleteTarget] =
    useState<LiabilityWithSummary | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }

    try {
      setError('');
      const result = await getLiabilitiesWithSummary();
      setItems(result);
      hasLoadedOnceRef.current = true;
    } catch (err) {
      console.error('Load liabilities error:', err);
      setError('ไม่สามารถโหลดข้อมูลหนี้สินได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData(hasLoadedOnceRef.current);
    }, [loadData]),
  );

  function handleBack() {
    router.navigate('/finance' as never);
  }

  const debtItems = useMemo(
    () => items.filter((item) => getDirection(item) === 'owed_by_me'),
    [items],
  );

  const lendingItems = useMemo(
    () => items.filter((item) => getDirection(item) === 'owed_to_me'),
    [items],
  );

  const filteredItems = useMemo(() => {
    if (filter === 'owed_by_me') return debtItems;
    if (filter === 'owed_to_me') return lendingItems;
    return items;
  }, [filter, items, debtItems, lendingItems]);

  const debtSummary = useMemo(
    () => ({
      totalInitial: debtItems.reduce((sum, i) => sum + i.initialAmount, 0),
      totalPaid: debtItems.reduce((sum, i) => sum + i.totalPaid, 0),
      totalRemaining: debtItems.reduce((sum, i) => sum + i.remainingAmount, 0),
    }),
    [debtItems],
  );

  const lendingSummary = useMemo(() => {
    const totalPrincipal = lendingItems.reduce(
      (sum, i) => sum + (i.principalAmount ?? i.initialAmount),
      0,
    );
    const totalExpected = lendingItems.reduce(
      (sum, i) => sum + i.initialAmount,
      0,
    );
    const totalReceived = lendingItems.reduce((sum, i) => sum + i.totalPaid, 0);
    const totalRemaining = lendingItems.reduce(
      (sum, i) => sum + i.remainingAmount,
      0,
    );
    return {
      totalPrincipal,
      totalExpected,
      totalReceived,
      totalRemaining,
      totalExtra: Math.max(0, totalExpected - totalPrincipal),
    };
  }, [lendingItems]);

  function resetForm(defaultDirection: LiabilityDirection = 'owed_by_me') {
    setEditingItem(null);
    setDirection(defaultDirection);
    setLendingMode('same_amount');
    setCreditor('');
    setAmount('');
    setRepaymentAmount('');
    setInterestPercent('');
    setNote('');
    setSyncToTransactions(true);
    setModalError('');
  }

  function openAddForm() {
    const defaultDir: LiabilityDirection =
      filter === 'owed_to_me' ? 'owed_to_me' : 'owed_by_me';
    resetForm(defaultDir);
    setModalVisible(true);
  }

  function openEditForm(item: LiabilityWithSummary) {
    if (item.id === undefined) return;

    const itemDir = getDirection(item);
    setEditingItem(item);
    setDirection(itemDir);
    setCreditor(item.creditor);
    setNote(item.note ?? '');
    setModalError('');

    if (itemDir === 'owed_to_me') {
      const principal = item.principalAmount ?? item.initialAmount;
      const hasRate =
        typeof item.interestRate === 'number' &&
        Number.isFinite(item.interestRate) &&
        item.interestRate > 0;
      const isCustom = !hasRate && item.initialAmount > principal;

      setLendingMode(
        hasRate ? 'percent' : isCustom ? 'custom_repayment' : 'same_amount',
      );
      setAmount((principal / 100).toString());
      setRepaymentAmount(isCustom ? (item.initialAmount / 100).toString() : '');
      setInterestPercent(hasRate ? String(item.interestRate) : '');
    } else {
      setLendingMode('same_amount');
      setAmount((item.initialAmount / 100).toString());
      setRepaymentAmount('');
      setInterestPercent('');
    }

    setModalVisible(true);

    if (itemDir === 'owed_to_me' && item.id != null) {
      setSyncToTransactions(false);
      void hasLinkedTransaction('lending_principal', item.id)
        .then((linked) => setSyncToTransactions(linked))
        .catch(() => {});
    } else {
      setSyncToTransactions(true);
    }
  }

  const editingLocksDirection =
    editingItem !== null && editingItem.paymentCount > 0;

  async function handleSave() {
    const cleanCreditor = creditor.trim();
    const primarySatang = parseMoney(amount);

    if (!cleanCreditor) {
      setModalError(
        direction === 'owed_to_me'
          ? 'กรุณาระบุชื่อผู้ยืม / ลูกหนี้'
          : 'กรุณาระบุชื่อเจ้าหนี้',
      );
      return;
    }

    if (primarySatang === null) {
      setModalError(
        direction === 'owed_to_me'
          ? 'กรุณาระบุยอดเงินที่ให้ยืมให้ถูกต้องและมากกว่า 0'
          : 'กรุณาระบุยอดหนี้ที่ถูกต้องและมากกว่า 0',
      );
      return;
    }

    let finalInitialAmount = primarySatang;
    let finalPrincipalAmount: number | null = null;
    let finalInterestRate: number | null = null;

    if (direction === 'owed_to_me') {
      finalPrincipalAmount = primarySatang;

      if (lendingMode === 'percent') {
        const rawRate = interestPercent.replace(/,/g, '').trim();
        const numericRate = Number(rawRate);
        if (
          rawRate === '' ||
          !Number.isFinite(numericRate) ||
          numericRate <= 0
        ) {
          setModalError('กรุณาระบุอัตราดอกเบี้ย (%) ให้ถูกต้องและมากกว่า 0');
          return;
        }
        const interestSatang = Math.round((primarySatang * numericRate) / 100);
        finalInitialAmount = primarySatang + interestSatang;
        finalInterestRate = numericRate;
      } else if (lendingMode === 'custom_repayment') {
        const parsedRepayment = parseMoney(repaymentAmount);
        if (parsedRepayment === null) {
          setModalError(
            'กรุณาระบุยอดที่ต้องการให้คืนทั้งหมดให้ถูกต้องและมากกว่า 0',
          );
          return;
        }
        if (parsedRepayment < primarySatang) {
          setModalError(
            'ยอดที่ต้องการให้คืนต้องไม่น้อยกว่ายอดเงินที่ให้ยืม',
          );
          return;
        }
        finalInitialAmount = parsedRepayment;
        finalInterestRate = null;
      } else {
        finalInitialAmount = primarySatang;
        finalInterestRate = null;
      }
    }

    if (editingItem && finalInitialAmount < editingItem.totalPaid) {
      setModalError(
        direction === 'owed_to_me'
          ? 'ยอดที่ต้องคืนทั้งหมดต้องไม่น้อยกว่ายอดที่ได้รับคืนไปแล้ว'
          : 'ยอดหนี้เริ่มต้นต้องไม่น้อยกว่ายอดที่ชำระไปแล้ว',
      );
      return;
    }

    try {
      setSaving(true);
      setModalError('');

      const input = {
        creditor: cleanCreditor,
        initialAmount: finalInitialAmount,
        direction,
        principalAmount: finalPrincipalAmount,
        interestRate: finalInterestRate,
        note: note.trim() || null,
      };

      if (editingItem?.id !== undefined) {
        await editLiability(editingItem.id, input, {
          syncToTransactions:
            direction === 'owed_to_me' ? syncToTransactions : false,
        });
      } else {
        await addLiability(input, {
          syncToTransactions:
            direction === 'owed_to_me' ? syncToTransactions : false,
        });
      }

      setModalVisible(false);
      resetForm();
      await loadData(true);
    } catch (err) {
      console.error('Save liability error:', err);
      setModalError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget?.id) return;

    try {
      setSaving(true);
      await removeLiability(deleteTarget.id);
      setDeleteTarget(null);
      await loadData(true);
    } catch (err) {
      console.error('Delete liability error:', err);
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถลบข้อมูลหนี้สินได้',
      );
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.eyebrow}>LIABILITIES &amp; LENDING</Text>
        <Text style={styles.title}>หนี้สิน &amp; ให้ยืมเงิน</Text>
        <Text style={styles.subtitle}>
          จัดการทั้งหนี้ที่เราติดคนอื่น และการให้ยืมเงิน
          พร้อมประวัติรับ-จ่ายและหลักฐานสลิป
        </Text>

        {filter === 'owed_by_me' ? (
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>
              ยอดหนี้ที่เราค้างจ่ายทั้งหมด
            </Text>
            <Text style={[styles.summaryMain, { color: COLORS.red }]}>
              ฿{formatMoney(debtSummary.totalRemaining)}
            </Text>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryRow}>
              <View style={styles.summaryItem}>
                <Text style={styles.summarySmallLabel}>ยอดหนี้เริ่มต้น</Text>
                <Text style={styles.summaryValue}>
                  ฿{formatMoney(debtSummary.totalInitial)}
                </Text>
              </View>

              <View style={styles.summaryItem}>
                <Text style={styles.summarySmallLabel}>ชำระแล้ว</Text>
                <Text style={[styles.summaryValue, { color: COLORS.green }]}>
                  ฿{formatMoney(debtSummary.totalPaid)}
                </Text>
              </View>
            </View>
          </View>
        ) : filter === 'owed_to_me' ? (
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>
              ยอดให้ยืมที่รอรับคืนทั้งหมด
            </Text>
            <Text style={[styles.summaryMain, { color: COLORS.gold }]}>
              ฿{formatMoney(lendingSummary.totalRemaining)}
            </Text>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryRow}>
              <View style={styles.summaryItem}>
                <Text style={styles.summarySmallLabel}>เงินต้นที่ให้ยืม</Text>
                <Text style={styles.summaryValue}>
                  ฿{formatMoney(lendingSummary.totalPrincipal)}
                </Text>
              </View>

              <View style={styles.summaryItem}>
                <Text style={styles.summarySmallLabel}>ยอดที่ต้องคืนรวม</Text>
                <Text style={styles.summaryValue}>
                  ฿{formatMoney(lendingSummary.totalExpected)}
                </Text>
              </View>

              <View style={styles.summaryItem}>
                <Text style={styles.summarySmallLabel}>ได้รับคืนแล้ว</Text>
                <Text style={[styles.summaryValue, { color: COLORS.green }]}>
                  ฿{formatMoney(lendingSummary.totalReceived)}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.summaryCard}>
            <View style={styles.dualSummaryBlock}>
              <View style={styles.dualSummaryHeader}>
                <Text style={styles.summaryLabel}>
                  หนี้สิน (คงเหลือ)
                </Text>
                <Text style={styles.dualSummaryCount}>
                  {debtItems.length} รายการ
                </Text>
              </View>
              <Text style={[styles.summaryMainCompact, { color: COLORS.red }]}>
                ฿{formatMoney(debtSummary.totalRemaining)}
              </Text>
              <Text style={styles.dualSummaryMeta}>
                ยอดเริ่มต้น ฿{formatMoney(debtSummary.totalInitial)} · ชำระแล้ว
                ฿{formatMoney(debtSummary.totalPaid)}
              </Text>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.dualSummaryBlock}>
              <View style={styles.dualSummaryHeader}>
                <Text style={styles.summaryLabel}>
                  ให้ยืม (รอรับคืน)
                </Text>
                <Text style={styles.dualSummaryCount}>
                  {lendingItems.length} รายการ
                </Text>
              </View>
              <Text style={[styles.summaryMainCompact, { color: COLORS.gold }]}>
                ฿{formatMoney(lendingSummary.totalRemaining)}
              </Text>
              <Text style={styles.dualSummaryMeta}>
                ให้ยืม ฿{formatMoney(lendingSummary.totalPrincipal)} · ต้องคืน
                ฿{formatMoney(lendingSummary.totalExpected)} · รับคืนแล้ว ฿
                {formatMoney(lendingSummary.totalReceived)}
              </Text>
            </View>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            รายการทั้งหมด ({filteredItems.length})
          </Text>

          <Pressable onPress={openAddForm} style={styles.addButton}>
            <Text style={styles.addButtonText}>
              {filter === 'owed_to_me' ? '+ เพิ่มการให้ยืม' : '+ เพิ่มรายการ'}
            </Text>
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

          <Pressable
            onPress={() => setFilter('owed_by_me')}
            style={[
              styles.filterButton,
              filter === 'owed_by_me' && styles.filterButtonActive,
            ]}
          >
            <Text
              style={[
                styles.filterText,
                filter === 'owed_by_me' && styles.filterTextActive,
              ]}
            >
              หนี้สิน ({debtItems.length})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setFilter('owed_to_me')}
            style={[
              styles.filterButton,
              filter === 'owed_to_me' && styles.filterButtonActive,
            ]}
          >
            <Text
              style={[
                styles.filterText,
                filter === 'owed_to_me' && styles.filterTextActive,
              ]}
            >
              ให้ยืม ({lendingItems.length})
            </Text>
          </Pressable>
        </ScrollView>

        {loading ? (
          <ActivityIndicator
            color={COLORS.green}
            size="large"
            style={styles.loader}
          />
        ) : filteredItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              {filter === 'owed_to_me'
                ? 'ยังไม่มีรายการให้ยืมเงิน'
                : filter === 'owed_by_me'
                  ? 'ยังไม่มีรายการหนี้สิน'
                  : 'ยังไม่มีรายการหนี้สินหรือการให้ยืม'}
            </Text>
            <Text style={styles.emptyText}>
              กดปุ่มด้านบนเพื่อเริ่มบันทึกข้อมูล
            </Text>
          </View>
        ) : (
          filteredItems.map((item, index) => {
            const isLending = getDirection(item) === 'owed_to_me';
            const principal = item.principalAmount ?? item.initialAmount;
            const extra = isLending
              ? Math.max(0, item.initialAmount - principal)
              : 0;
            const isSettled = item.remainingAmount <= 0;
            const pct =
              item.initialAmount > 0
                ? Math.min(100, (item.totalPaid / item.initialAmount) * 100)
                : 0;

            return (
              <Pressable
                key={item.id ?? index}
                style={styles.debtCard}
                onPress={() =>
                  router.push({
                    pathname: '/liability/[id]',
                    params: { id: String(item.id) },
                  })
                }
              >
                <View style={styles.debtHeader}>
                  <View style={styles.debtInfo}>
                    <View style={styles.titleBadgeRow}>
                      <Text style={styles.creditor}>{item.creditor}</Text>
                      <View
                        style={[
                          styles.dirBadge,
                          isLending
                            ? styles.dirBadgeLending
                            : styles.dirBadgeDebt,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dirBadgeText,
                            { color: isLending ? COLORS.gold : COLORS.red },
                          ]}
                        >
                          {isLending ? 'ให้ยืม' : 'หนี้สิน'}
                        </Text>
                      </View>
                      {isSettled && (
                        <View
                          style={[styles.dirBadge, styles.dirBadgeSettled]}
                        >
                          <Text
                            style={[
                              styles.dirBadgeText,
                              { color: COLORS.green },
                            ]}
                          >
                            {isLending ? 'ได้รับคืนครบแล้ว' : 'ชำระครบแล้ว'}
                          </Text>
                        </View>
                      )}
                    </View>

                    {item.note ? (
                      <Text style={styles.note}>{item.note}</Text>
                    ) : null}
                  </View>

                  <Text style={styles.remainingLabel}>
                    {isLending ? 'รอรับคืน' : 'คงเหลือ'}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.remainingAmount,
                    {
                      color: isSettled
                        ? COLORS.green
                        : isLending
                          ? COLORS.gold
                          : COLORS.red,
                    },
                  ]}
                >
                  ฿{formatMoney(item.remainingAmount)}
                </Text>

                <View style={styles.debtDetails}>
                  {isLending ? (
                    <>
                      <Text style={styles.detailText}>
                        ให้ยืม ฿{formatMoney(principal)}
                      </Text>
                      <Text style={styles.detailText}>
                        ต้องคืน ฿{formatMoney(item.initialAmount)}
                        {item.interestRate != null && item.interestRate > 0
                          ? ` (${item.interestRate}% · +฿${formatMoney(extra)})`
                          : extra > 0
                            ? ` (+฿${formatMoney(extra)})`
                            : ' (เท่าเดิม)'}
                      </Text>
                      <Text style={styles.detailText}>
                        รับคืนแล้ว ฿{formatMoney(item.totalPaid)}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.detailText}>
                        ยอดเริ่มต้น ฿{formatMoney(item.initialAmount)}
                      </Text>
                      <Text style={styles.detailText}>
                        ชำระแล้ว ฿{formatMoney(item.totalPaid)}
                      </Text>
                    </>
                  )}
                </View>

                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${pct}%` },
                    ]}
                  />
                </View>

                <View style={styles.cardFooterRow}>
                  <Text style={styles.paymentCount}>
                    {isLending
                      ? `รับคืนแล้ว ${item.paymentCount} งวด (${pct.toFixed(1)}%)`
                      : `ชำระแล้ว ${item.paymentCount} รายการ (${pct.toFixed(1)}%)`}
                  </Text>

                  <View style={styles.actions}>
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

        {!!error && <Text style={styles.errorText}>{error}</Text>}
      </ScrollView>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saving) {
            setModalVisible(false);
            resetForm();
          }
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.modalTitle}>
                {editingItem !== null
                  ? direction === 'owed_to_me'
                    ? 'แก้ไขรายการให้ยืมเงิน'
                    : 'แก้ไขหนี้สิน'
                  : direction === 'owed_to_me'
                    ? 'เพิ่มรายการให้ยืมเงิน'
                    : 'เพิ่มหนี้สิน'}
              </Text>

              <Text style={styles.fieldLabel}>รูปแบบรายการ *</Text>
              <View style={styles.segmentRow}>
                <Pressable
                  disabled={editingLocksDirection}
                  onPress={() => {
                    setDirection('owed_by_me');
                    setModalError('');
                  }}
                  style={[
                    styles.segmentButton,
                    direction === 'owed_by_me' && styles.segmentButtonActiveDebt,
                    editingLocksDirection && { opacity: 0.45 },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      direction === 'owed_by_me' && styles.segmentTextActiveDebt,
                    ]}
                  >
                    หนี้สิน
                  </Text>
                </Pressable>

                <Pressable
                  disabled={editingLocksDirection}
                  onPress={() => {
                    setDirection('owed_to_me');
                    setModalError('');
                  }}
                  style={[
                    styles.segmentButton,
                    direction === 'owed_to_me' &&
                      styles.segmentButtonActiveLending,
                    editingLocksDirection && { opacity: 0.45 },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      direction === 'owed_to_me' &&
                        styles.segmentTextActiveLending,
                    ]}
                  >
                    ให้ยืม
                  </Text>
                </Pressable>
              </View>

              {editingLocksDirection && (
                <Text style={styles.helperText}>
                  มีประวัติการรับ-จ่ายเงินแล้ว จึงไม่สามารถเปลี่ยนประเภทได้
                </Text>
              )}

              <Text style={styles.fieldLabel}>
                {direction === 'owed_to_me'
                  ? 'ชื่อผู้ยืม / ลูกหนี้ *'
                  : 'ชื่อเจ้าหนี้ *'}
              </Text>
              <TextInput
                value={creditor}
                onChangeText={setCreditor}
                placeholder={
                  direction === 'owed_to_me'
                    ? 'เช่น คุณสมชาย, เพื่อน'
                    : 'เช่น ธนาคาร หรือบุคคล'
                }
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />

              {direction === 'owed_to_me' ? (
                <>
                  <Text style={styles.fieldLabel}>รูปแบบการคืนเงิน *</Text>
                  <View style={styles.segmentRow}>
                    <Pressable
                      onPress={() => {
                        setLendingMode('same_amount');
                        setRepaymentAmount('');
                        setInterestPercent('');
                        setModalError('');
                      }}
                      style={[
                        styles.segmentButton,
                        lendingMode === 'same_amount' &&
                          styles.segmentButtonActiveLending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          lendingMode === 'same_amount' &&
                            styles.segmentTextActiveLending,
                        ]}
                      >
                        คืนเท่าเดิม
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setLendingMode('percent');
                        setRepaymentAmount('');
                        setModalError('');
                      }}
                      style={[
                        styles.segmentButton,
                        lendingMode === 'percent' &&
                          styles.segmentButtonActiveLending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          lendingMode === 'percent' &&
                            styles.segmentTextActiveLending,
                        ]}
                      >
                        คิดเป็น %
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setLendingMode('custom_repayment');
                        setInterestPercent('');
                        setModalError('');
                      }}
                      style={[
                        styles.segmentButton,
                        lendingMode === 'custom_repayment' &&
                          styles.segmentButtonActiveLending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          lendingMode === 'custom_repayment' &&
                            styles.segmentTextActiveLending,
                        ]}
                      >
                        กำหนดยอดคืน
                      </Text>
                    </Pressable>
                  </View>

                  <Text style={styles.fieldLabel}>
                    ยอดเงินที่ให้ยืม (บาท) *
                  </Text>
                  <TextInput
                    value={amount}
                    onChangeText={setAmount}
                    placeholder="0.00"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />

                  {lendingMode === 'percent' && (
                    <>
                      <Text style={styles.fieldLabel}>
                        อัตราดอกเบี้ย (%) *
                      </Text>
                      <TextInput
                        value={interestPercent}
                        onChangeText={setInterestPercent}
                        placeholder="เช่น 3, 5, 10"
                        placeholderTextColor={COLORS.muted}
                        keyboardType="decimal-pad"
                        style={styles.input}
                      />
                    </>
                  )}

                  {lendingMode === 'custom_repayment' && (
                    <>
                      <Text style={styles.fieldLabel}>
                        ยอดที่ต้องการให้คืนทั้งหมด (บาท) *
                      </Text>
                      <TextInput
                        value={repaymentAmount}
                        onChangeText={setRepaymentAmount}
                        placeholder="เช่น ยืม 10000 ต้องการให้คืน 10300 กรอก 10300"
                        placeholderTextColor={COLORS.muted}
                        keyboardType="decimal-pad"
                        style={styles.input}
                      />
                    </>
                  )}

                  {(() => {
                    const lentSatang = parseMoney(amount);
                    if (lentSatang === null) return null;

                    if (lendingMode === 'same_amount') {
                      return (
                        <View style={styles.previewBox}>
                          <Text style={styles.previewTitle}>
                            สรุปการให้ยืม (ยืมเท่าไหร่คืนเท่านั้น)
                          </Text>
                          <Text style={styles.previewText}>
                            ให้ยืม ฿{formatMoney(lentSatang)} → ยอดต้องคืน ฿
                            {formatMoney(lentSatang)} (ส่วนต่าง ฿0.00)
                          </Text>
                        </View>
                      );
                    }

                    if (lendingMode === 'percent') {
                      const rawRate = interestPercent.replace(/,/g, '').trim();
                      const numericRate = Number(rawRate);
                      if (
                        rawRate === '' ||
                        !Number.isFinite(numericRate) ||
                        numericRate <= 0
                      ) {
                        return null;
                      }
                      const interestSatang = Math.round(
                        (lentSatang * numericRate) / 100,
                      );
                      const totalSatang = lentSatang + interestSatang;

                      return (
                        <View style={styles.previewBox}>
                          <Text style={styles.previewTitle}>
                            สรุปการคิดดอกเบี้ย {numericRate}%
                          </Text>
                          <Text style={styles.previewText}>
                            ให้ยืม ฿{formatMoney(lentSatang)} + ดอกเบี้ย{' '}
                            {numericRate}% (+฿{formatMoney(interestSatang)}) →
                            ต้องคืนทั้งหมด ฿{formatMoney(totalSatang)}
                          </Text>
                        </View>
                      );
                    }

                    const repaySatang = parseMoney(repaymentAmount);
                    if (repaySatang === null) return null;
                    const diff = repaySatang - lentSatang;

                    return (
                      <View style={styles.previewBox}>
                        <Text style={styles.previewTitle}>
                          สรุปยอดที่กำหนดให้คืน
                        </Text>
                        <Text
                          style={[
                            styles.previewText,
                            diff < 0 && { color: COLORS.red },
                          ]}
                        >
                          ให้ยืม ฿{formatMoney(lentSatang)} → ต้องคืน ฿
                          {formatMoney(repaySatang)}
                          {diff >= 0
                            ? ` (ส่วนต่าง +฿${formatMoney(diff)})`
                            : ' (น้อยกว่ายอดที่ให้ยืม)'}
                        </Text>
                      </View>
                    );
                  })()}
                </>
              ) : (
                <>
                  <Text style={styles.fieldLabel}>ยอดหนี้เริ่มต้น (บาท) *</Text>
                  <TextInput
                    value={amount}
                    onChangeText={setAmount}
                    placeholder="0.00"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />
                </>
              )}

              <Text style={styles.fieldLabel}>หมายเหตุ</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"
                placeholderTextColor={COLORS.muted}
                multiline
                style={[styles.input, styles.noteInput]}
              />

              {direction === 'owed_to_me' && (
                <SyncTransactionToggle
                  value={syncToTransactions}
                  onChange={setSyncToTransactions}
                  disabled={saving}
                  hint="บันทึกยอดเงินต้นที่ให้ยืมเป็นรายจ่ายในหน้ารายรับ-รายจ่าย (ปิดได้หากบันทึกยอดเก่า)"
                />
              )}

              {!!modalError && (
                <Text style={styles.errorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => {
                    setModalVisible(false);
                    resetForm();
                  }}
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
            <Text style={styles.modalTitle}>ยืนยันการลบ</Text>
            <Text style={styles.confirmText}>
              ต้องการลบรายการ
              {deleteTarget && getDirection(deleteTarget) === 'owed_to_me'
                ? 'ให้ยืมเงินของ '
                : 'หนี้สินของ '}
              {deleteTarget?.creditor} หรือไม่?
            </Text>
            <Text style={styles.confirmWarning}>
              การลบจะทำให้ประวัติการรับ-จ่ายเงินและหลักฐานสลิปที่เกี่ยวข้องถูกลบไปด้วย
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
                onPress={() => void handleDelete()}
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
    lineHeight: 19,
  },
  summaryCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
    marginBottom: 24,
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
  summaryMainCompact: {
    color: COLORS.text,
    fontSize: 26,
    fontWeight: '600',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  dualSummaryBlock: {
    gap: 2,
  },
  dualSummaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dualSummaryCount: {
    color: COLORS.muted,
    fontSize: 11,
  },
  dualSummaryMeta: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 4,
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
  debtCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    marginBottom: 12,
  },
  debtHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  debtInfo: {
    flex: 1,
  },
  titleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  creditor: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
  },
  dirBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  dirBadgeDebt: {
    borderColor: 'rgba(244, 63, 94, 0.4)',
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
  },
  dirBadgeLending: {
    borderColor: 'rgba(232, 204, 111, 0.45)',
    backgroundColor: 'rgba(232, 204, 111, 0.12)',
  },
  dirBadgeSettled: {
    borderColor: 'rgba(52, 211, 153, 0.4)',
    backgroundColor: 'rgba(52, 211, 153, 0.12)',
  },
  dirBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  note: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 6,
  },
  remainingLabel: {
    color: COLORS.muted,
    fontSize: 11,
  },
  remainingAmount: {
    color: COLORS.red,
    fontSize: 24,
    fontWeight: '600',
    marginTop: 10,
    fontVariant: ['tabular-nums'],
  },
  debtDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 10,
  },
  detailText: {
    color: COLORS.muted,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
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
  cardFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  paymentCount: {
    color: COLORS.muted,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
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
    padding: 20,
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
  modalTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  fieldLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 7,
    marginTop: 14,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentButtonActiveDebt: {
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
    borderColor: 'rgba(244, 63, 94, 0.45)',
  },
  segmentButtonActiveLending: {
    backgroundColor: 'rgba(232, 204, 111, 0.14)',
    borderColor: 'rgba(232, 204, 111, 0.48)',
  },
  segmentText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  segmentTextActiveDebt: {
    color: COLORS.red,
    fontWeight: '700',
  },
  segmentTextActiveLending: {
    color: COLORS.gold,
    fontWeight: '700',
  },
  helperText: {
    color: COLORS.gold,
    fontSize: 11,
    marginTop: 6,
  },
  previewBox: {
    marginTop: 10,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 111, 0.3)',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 4,
  },
  previewTitle: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
  },
  previewText: {
    color: COLORS.text,
    fontSize: 12,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  input: {
    backgroundColor: COLORS.input,
    color: COLORS.text,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  noteInput: {
    minHeight: 75,
    textAlignVertical: 'top',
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
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  cancelButtonText: {
    color: COLORS.text,
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: COLORS.gold,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  saveButtonText: {
    color: '#000000',
    fontWeight: '700',
  },
  deleteConfirmButton: {
    backgroundColor: '#BE123C',
    borderRadius: 12,
    paddingVertical: 10,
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
    marginTop: 12,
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

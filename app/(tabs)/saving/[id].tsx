import React, { useCallback, useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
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

import { SyncTransactionToggle } from '../../../src/components/SyncTransactionToggle';
import { hasLinkedTransaction } from '../../../src/services/transaction-links';
import {
  addSavingsContribution,
  editSavingsContribution,
  getSavingsContributionHistory,
  getSavingsGoal,
  getSavingsSummary,
  removeSavingsContribution,
  type SavingsContribution,
  type SavingsGoal,
  type SavingsSummary,
} from '../../../src/services/savings';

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

export default function SavingsGoalDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goalId = Number(id);

  const [goal, setGoal] = useState<SavingsGoal | null>(null);
  const [summary, setSummary] = useState<SavingsSummary | null>(null);
  const [contributions, setContributions] = useState<SavingsContribution[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [screenError, setScreenError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<SavingsContribution | null>(
    null,
  );
  const [amount, setAmount] = useState('');
  const [contributedAt, setContributedAt] = useState(getToday());
  const [note, setNote] = useState('');
  const [syncToTransactions, setSyncToTransactions] = useState(true);

  const [deleteTarget, setDeleteTarget] =
    useState<SavingsContribution | null>(null);

  const loadData = useCallback(async () => {
    if (!Number.isSafeInteger(goalId) || goalId <= 0) {
      setGoal(null);
      setSummary(null);
      setContributions([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setScreenError(null);

    try {
      const goalRecord = await getSavingsGoal(goalId);

      if (!goalRecord) {
        setGoal(null);
        setSummary(null);
        setContributions([]);
        return;
      }

      const [summaryData, historyRecords] = await Promise.all([
        getSavingsSummary(goalId),
        getSavingsContributionHistory(goalId),
      ]);

      setGoal(goalRecord);
      setSummary(summaryData);
      setContributions(historyRecords);
    } catch (err) {
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลเป้าหมายเงินออมได้',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [goalId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function closeModal() {
    if (saving) return;
    setModalVisible(false);
    setModalError(null);
  }

  function openAddModal() {
    setEditingItem(null);
    setAmount('');
    setContributedAt(getToday());
    setNote('');
    setSyncToTransactions(true);
    setModalError(null);
    setModalVisible(true);
  }

  function openEditModal(item: SavingsContribution) {
    setEditingItem(item);
    setAmount((item.amount / 100).toFixed(2));
    setContributedAt(toDateInput(item.contributedAt));
    setNote(item.note ?? '');
    setSyncToTransactions(false);
    setModalError(null);
    setModalVisible(true);

    if (item.id != null) {
      void hasLinkedTransaction('savings_contribution', item.id)
        .then((linked) => setSyncToTransactions(linked))
        .catch(() => {});
    }
  }

  async function handleSave() {
    if (saving) return;
    setModalError(null);

    const amountSatang = parsePositiveMoney(amount);
    if (amountSatang === null) {
      setModalError('กรุณากรอกจำนวนเงินออมให้ถูกต้อง (มากกว่า 0)');
      return;
    }

    const contributedAtIso = validateIsoDateInput(contributedAt);
    if (!contributedAtIso) {
      setModalError('กรุณาเลือกวันที่ออมให้ถูกต้อง');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        amount: amountSatang,
        contributedAt: contributedAtIso,
        note: note.trim() || null,
      };

      if (editingItem?.id != null) {
        await editSavingsContribution(editingItem.id, payload, {
          syncToTransactions,
        });
      } else {
        await addSavingsContribution(
          {
            savingsGoalId: goalId,
            ...payload,
          },
          { syncToTransactions },
        );
      }

      setModalVisible(false);
      await loadData();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกรายการออมได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (deleteTarget?.id == null || deleting) return;

    setDeleting(true);
    setScreenError(null);

    try {
      await removeSavingsContribution(deleteTarget.id);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setDeleteTarget(null);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถลบรายการออมได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.green} />
        <Text style={styles.muted}>กำลังโหลดข้อมูลเป้าหมายเงินออม...</Text>
      </View>
    );
  }

  if (!goal || !summary) {
    return (
      <View style={styles.center}>
        <Text style={styles.heading}>ไม่พบเป้าหมายเงินออม</Text>
        <Pressable
          style={styles.primaryButton}
          onPress={() => router.navigate('/savings' as never)}
        >
          <Text style={styles.primaryButtonText}>ย้อนกลับ</Text>
        </Pressable>
      </View>
    );
  }

  const isCompleted = summary.totalSaved >= summary.targetAmount;
  const surplus = Math.max(summary.totalSaved - summary.targetAmount, 0);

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
          <Text style={styles.heading}>{goal.name}</Text>
          <View
            style={[
              styles.statusBadge,
              isCompleted
                ? styles.statusBadgeCompleted
                : styles.statusBadgeActive,
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                { color: isCompleted ? COLORS.green : COLORS.blue },
              ]}
            >
              {isCompleted ? 'บรรลุเป้าหมายแล้ว' : 'กำลังออม'}
            </Text>
          </View>
        </View>

        {!!goal.note && <Text style={styles.goalNote}>{goal.note}</Text>}

        {!!screenError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{screenError}</Text>
            <Pressable onPress={() => setScreenError(null)}>
              <Text style={styles.dismissErrorText}>ปิด</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>ยอดเงินออมสะสม</Text>
          <Text style={styles.savedAmount}>
            ฿{formatMoney(summary.totalSaved)}
          </Text>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${summary.progressPercentage}%` },
              ]}
            />
          </View>

          <Text style={styles.progressText}>
            ความคืบหน้า {summary.progressPercentage.toFixed(1)}%
          </Text>

          <View style={styles.divider} />

          <View style={styles.summaryRow}>
            <Text style={styles.muted}>ยอดเป้าหมาย</Text>
            <Text style={styles.value}>
              ฿{formatMoney(summary.targetAmount)}
            </Text>
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.muted}>ยังต้องออมเพิ่ม</Text>
            <Text
              style={isCompleted ? styles.green : styles.amber}
            >
              {isCompleted
                ? 'ครบตามเป้าหมายแล้ว'
                : `฿${formatMoney(summary.remainingAmount)}`}
            </Text>
          </View>

          {surplus > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.muted}>ยอดออมเกินเป้าหมาย</Text>
              <Text style={styles.green}>+฿{formatMoney(surplus)}</Text>
            </View>
          )}
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>ประวัติรายการเงินออม</Text>
            <Text style={styles.muted}>
              {summary.contributionCount} รายการ
            </Text>
          </View>

          <Pressable style={styles.primaryButton} onPress={openAddModal}>
            <Text style={styles.primaryButtonText}>+ เพิ่มเงินออม</Text>
          </Pressable>
        </View>

        {contributions.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.muted}>
              ยังไม่มีรายการเงินออม กด "+ เพิ่มเงินออม" เพื่อเริ่มบันทึก
            </Text>
          </View>
        ) : (
          contributions.map((item) => (
            <View key={item.id} style={styles.recordCard}>
              <View style={styles.recordTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.recordAmount}>
                    +฿{formatMoney(item.amount)}
                  </Text>
                  <Text style={styles.muted}>
                    {formatDate(item.contributedAt)}
                  </Text>
                </View>

                <View style={styles.actionRow}>
                  <Pressable
                    onPress={() => openEditModal(item)}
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

              {!!item.note && (
                <Text style={styles.recordNote}>{item.note}</Text>
              )}
            </View>
          ))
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
                <Text style={styles.sectionTitle}>
                  {editingItem ? 'แก้ไขรายการเงินออม' : 'เพิ่มรายการเงินออม'}
                </Text>
                <Pressable onPress={closeModal} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.label}>จำนวนเงินออม (บาท) *</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                placeholder="0.00"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              <View style={styles.dateLabelRow}>
                <Text style={styles.fieldLabelInline}>วันที่ออม *</Text>
                <View style={styles.dateShortcutRow}>
                  <Pressable
                    onPress={() => setContributedAt(getToday())}
                    style={styles.dateShortcutButton}
                  >
                    <Text style={styles.dateShortcutText}>วันนี้</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      setContributedAt(shiftDateString(getToday(), -1))
                    }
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
                    value: contributedAt,
                    onChange: (event: { target: { value: string } }) => {
                      if (event.target.value) {
                        setContributedAt(event.target.value);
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
                    วันที่ที่เลือก: {formatDate(`${contributedAt}T12:00:00`)}
                  </Text>
                </View>
              ) : (
                <View style={styles.nativeDateRow}>
                  <Pressable
                    onPress={() =>
                      setContributedAt((prev) => shiftDateString(prev, -1))
                    }
                    style={styles.dateStepButton}
                  >
                    <Text style={styles.dateStepText}>‹</Text>
                  </Pressable>
                  <Text style={styles.nativeDateText}>
                    {formatDate(`${contributedAt}T12:00:00`)}
                  </Text>
                  <Pressable
                    onPress={() =>
                      setContributedAt((prev) => shiftDateString(prev, 1))
                    }
                    style={styles.dateStepButton}
                  >
                    <Text style={styles.dateStepText}>›</Text>
                  </Pressable>
                </View>
              )}

              <Text style={styles.label}>หมายเหตุ</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"
                placeholderTextColor={COLORS.muted}
                multiline
                style={[styles.input, styles.noteInput]}
              />

              <SyncTransactionToggle
                value={syncToTransactions}
                onChange={setSyncToTransactions}
                disabled={saving}
                hint="บันทึกยอดฝากออมนี้เป็นรายจ่ายในหน้ารายรับ-รายจ่าย (ปิดได้หากบันทึกยอดเก่า)"
              />

              {!!modalError && (
                <Text style={styles.modalErrorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  style={styles.cancelButton}
                  onPress={closeModal}
                  disabled={saving}
                >
                  <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                </Pressable>

                <Pressable
                  style={styles.primaryButton}
                  onPress={() => void handleSave()}
                  disabled={saving}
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
            <Text style={styles.sectionTitle}>ยืนยันการลบรายการเงินออม</Text>
            <Text style={styles.confirmText}>
              ต้องการลบรายการเงินออม{' '}
              {deleteTarget ? `฿${formatMoney(deleteTarget.amount)}` : ''}{' '}
              หรือไม่?
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                style={styles.deleteConfirmButton}
                onPress={() => void handleConfirmDelete()}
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
    maxWidth: 850,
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
    marginBottom: 8,
  },
  heading: {
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '800',
  },
  statusBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeActive: {
    borderColor: '#60A5FA55',
    backgroundColor: '#60A5FA18',
  },
  statusBadgeCompleted: {
    borderColor: '#34D39955',
    backgroundColor: '#34D39918',
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  goalNote: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 6,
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
    marginTop: 12,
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
    marginTop: 16,
    marginBottom: 26,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryLabel: {
    color: COLORS.muted,
    fontSize: 12,
  },
  savedAmount: {
    color: COLORS.text,
    fontSize: 32,
    fontWeight: '600',
    marginTop: 6,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  progressTrack: {
    height: 5,
    borderRadius: 999,
    backgroundColor: COLORS.input,
    overflow: 'hidden',
    marginTop: 14,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: COLORS.green,
  },
  progressText: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'right',
    marginTop: 7,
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
    alignItems: 'center',
    gap: 12,
  },
  recordAmount: {
    color: COLORS.green,
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 4,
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
  recordNote: {
    color: COLORS.text,
    fontSize: 13,
    marginTop: 10,
    lineHeight: 19,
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
});

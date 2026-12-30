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

import { SyncTransactionToggle } from '../../src/components/SyncTransactionToggle';
import {
  addSavingsContribution,
  addSavingsGoal,
  editSavingsGoal,
  getSavingsGoalsWithSummary,
  removeSavingsGoal,
  type SavingsGoalWithSummary,
} from '../../src/services/savings';

type FilterType = 'all' | 'in_progress' | 'completed';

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

function getToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toDateInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return getToday();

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

export default function SavingsScreen() {
  const [goals, setGoals] = useState<SavingsGoalWithSummary[]>([]);
  const [filter, setFilter] = useState<FilterType>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoalWithSummary | null>(
    null,
  );

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [initialSaved, setInitialSaved] = useState('');
  const [initialDate, setInitialDate] = useState(getToday());
  const [note, setNote] = useState('');
  const [syncToTransactions, setSyncToTransactions] = useState(true);

  const [deleteTarget, setDeleteTarget] =
    useState<SavingsGoalWithSummary | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const loadData = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }

    setScreenError(null);

    try {
      const result = await getSavingsGoalsWithSummary();
      setGoals(result);
      hasLoadedOnceRef.current = true;
    } catch (err) {
      console.error('Load savings goals error:', err);
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลเป้าหมายเงินออมได้',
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

  const overallSummary = useMemo(() => {
    const totalSaved = goals.reduce(
      (sum, goal) => sum + goal.summary.totalSaved,
      0,
    );
    const totalTarget = goals.reduce(
      (sum, goal) => sum + goal.summary.targetAmount,
      0,
    );
    const totalRemaining = goals.reduce(
      (sum, goal) => sum + goal.summary.remainingAmount,
      0,
    );
    const completedCount = goals.filter(
      (goal) => goal.summary.totalSaved >= goal.summary.targetAmount,
    ).length;
    const progressPercentage =
      totalTarget > 0
        ? Math.min((totalSaved / totalTarget) * 100, 100)
        : 0;

    return {
      totalSaved,
      totalTarget,
      totalRemaining,
      completedCount,
      progressPercentage,
    };
  }, [goals]);

  const filteredGoals = useMemo(() => {
    if (filter === 'all') return goals;
    if (filter === 'completed') {
      return goals.filter(
        (goal) => goal.summary.totalSaved >= goal.summary.targetAmount,
      );
    }
    return goals.filter(
      (goal) => goal.summary.totalSaved < goal.summary.targetAmount,
    );
  }, [goals, filter]);

  function resetForm() {
    setEditingGoal(null);
    setName('');
    setTargetAmount('');
    setInitialSaved('');
    setInitialDate(getToday());
    setNote('');
    setSyncToTransactions(true);
    setModalError(null);
  }

  function closeModal() {
    if (saving) return;
    setModalVisible(false);
    setModalError(null);
  }

  function openAddForm() {
    resetForm();
    setModalVisible(true);
  }

  function openEditForm(goal: SavingsGoalWithSummary) {
    if (goal.id === undefined) return;

    setEditingGoal(goal);
    setName(goal.name);
    setTargetAmount((goal.targetAmount / 100).toFixed(2));
    setInitialSaved('');
    setInitialDate(getToday());
    setNote(goal.note ?? '');
    setModalError(null);
    setModalVisible(true);
  }

  async function handleSave() {
    if (saving) return;
    setModalError(null);

    const cleanName = name.trim();
    if (!cleanName) {
      setModalError('กรุณาระบุชื่อเป้าหมายการออม');
      return;
    }

    const targetSatang = parsePositiveMoney(targetAmount);
    if (targetSatang === null) {
      setModalError('กรุณาระบุยอดเป้าหมายให้ถูกต้อง (มากกว่า 0)');
      return;
    }

    let initialSavedSatang: number | null = null;
    let initialDateIso: string | null = null;

    if (editingGoal === null && initialSaved.trim() !== '') {
      const parsedInitial = parsePositiveMoney(initialSaved);
      if (parsedInitial === null) {
        setModalError('ยอดออมเริ่มต้นต้องเป็นตัวเลขที่มากกว่า 0');
        return;
      }
      initialSavedSatang = parsedInitial;

      initialDateIso = validateIsoDateInput(initialDate);
      if (!initialDateIso) {
        setModalError('กรุณาเลือกวันที่ออมเริ่มต้นให้ถูกต้อง');
        return;
      }
    }

    setSaving(true);

    try {
      const payload = {
        name: cleanName,
        targetAmount: targetSatang,
        note: note.trim() || null,
      };

      if (editingGoal?.id !== undefined) {
        await editSavingsGoal(editingGoal.id, payload);
      } else {
        const createdId = await addSavingsGoal(payload);

        if (initialSavedSatang !== null && initialDateIso) {
          try {
            await addSavingsContribution(
              {
                savingsGoalId: createdId,
                amount: initialSavedSatang,
                contributedAt: initialDateIso,
                note: 'ยอดออมเริ่มต้น',
              },
              { syncToTransactions },
            );
          } catch (subErr) {
            setModalVisible(false);
            resetForm();
            await loadData(true);
            setScreenError(
              subErr instanceof Error
                ? `สร้างเป้าหมายแล้ว แต่บันทึกยอดออมเริ่มต้นไม่สำเร็จ: ${subErr.message}`
                : 'สร้างเป้าหมายแล้ว แต่บันทึกยอดออมเริ่มต้นไม่สำเร็จ',
            );
            return;
          }
        }
      }

      setModalVisible(false);
      resetForm();
      await loadData(true);
    } catch (err) {
      console.error('Save savings goal error:', err);
      setModalError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกเป้าหมายการออมได้',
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
      await removeSavingsGoal(deleteTarget.id);
      setDeleteTarget(null);
      await loadData(true);
    } catch (err) {
      console.error('Delete savings goal error:', err);
      setDeleteTarget(null);
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถลบเป้าหมายการออมได้',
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
        <Text style={styles.eyebrow}>SAVINGS</Text>
        <Text style={styles.title}>เงินออม</Text>
        <Text style={styles.subtitle}>
          ตั้งเป้าหมายการออมหลายรายการและติดตามความคืบหน้า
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
          <Text style={styles.summaryLabel}>ยอดเงินออมสะสมรวม</Text>
          <Text style={styles.summaryMain}>
            ฿{formatMoney(overallSummary.totalSaved)}
          </Text>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${overallSummary.progressPercentage}%` },
              ]}
            />
          </View>

          <View style={styles.progressMetaRow}>
            <Text style={styles.progressMetaText}>
              ความคืบหน้ารวม {overallSummary.progressPercentage.toFixed(1)}%
            </Text>
            <Text style={styles.progressMetaText}>
              สำเร็จแล้ว {overallSummary.completedCount} / {goals.length} เป้าหมาย
            </Text>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summarySmallLabel}>เป้าหมายรวมทั้งหมด</Text>
              <Text style={styles.summaryValue}>
                ฿{formatMoney(overallSummary.totalTarget)}
              </Text>
            </View>

            <View style={styles.summaryItem}>
              <Text style={styles.summarySmallLabel}>ยังต้องออมเพิ่ม</Text>
              <Text style={[styles.summaryValue, { color: COLORS.amber }]}>
                ฿{formatMoney(overallSummary.totalRemaining)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            เป้าหมายการออม ({filteredGoals.length})
          </Text>

          <Pressable onPress={openAddForm} style={styles.addButton}>
            <Text style={styles.addButtonText}>+ เพิ่มเป้าหมาย</Text>
          </Pressable>
        </View>

        <View style={styles.filterRow}>
          {(
            [
              { value: 'all', label: `ทั้งหมด (${goals.length})` },
              {
                value: 'in_progress',
                label: `กำลังออม (${goals.length - overallSummary.completedCount})`,
              },
              {
                value: 'completed',
                label: `ครบเป้าแล้ว (${overallSummary.completedCount})`,
              },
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

        {loading ? (
          <ActivityIndicator
            color={COLORS.green}
            size="large"
            style={styles.loader}
          />
        ) : filteredGoals.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>ยังไม่มีเป้าหมายการออม</Text>
            <Text style={styles.emptyText}>
              กดปุ่ม "+ เพิ่มเป้าหมาย" เพื่อเริ่มวางแผนเก็บออมเงิน
            </Text>
          </View>
        ) : (
          filteredGoals.map((goal, index) => {
            const isCompleted =
              goal.summary.totalSaved >= goal.summary.targetAmount;

            return (
              <Pressable
                key={goal.id ?? index}
                style={styles.goalCard}
                onPress={() => {
                  if (goal.id == null) return;
                  router.push({
                    pathname: '/saving/[id]',
                    params: { id: String(goal.id) },
                  } as never);
                }}
              >
                <View style={styles.goalHeader}>
                  <View style={styles.goalInfo}>
                    <View style={styles.titleRow}>
                      <Text style={styles.goalName}>{goal.name}</Text>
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

                    {!!goal.note && (
                      <Text style={styles.noteText} numberOfLines={2}>
                        {goal.note}
                      </Text>
                    )}
                  </View>
                </View>

                <View style={styles.amountRow}>
                  <View>
                    <Text style={styles.metricLabel}>ยอดสะสมแล้ว</Text>
                    <Text style={styles.savedAmount}>
                      ฿{formatMoney(goal.summary.totalSaved)}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.metricLabel}>เป้าหมาย</Text>
                    <Text style={styles.targetAmount}>
                      ฿{formatMoney(goal.summary.targetAmount)}
                    </Text>
                  </View>
                </View>

                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${goal.summary.progressPercentage}%` },
                    ]}
                  />
                </View>

                <View style={styles.goalDetails}>
                  <Text style={styles.detailText}>
                    ความคืบหน้า {goal.summary.progressPercentage.toFixed(1)}% ·
                    ออมแล้ว {goal.summary.contributionCount} ครั้ง
                  </Text>
                  <Text
                    style={[
                      styles.detailText,
                      { color: isCompleted ? COLORS.green : COLORS.amber },
                    ]}
                  >
                    {isCompleted
                      ? 'ครบตามเป้าหมายแล้ว'
                      : `เหลืออีก ฿${formatMoney(goal.summary.remainingAmount)}`}
                  </Text>
                </View>

                <View style={styles.actions}>
                  <Text style={styles.openHint}>
                    แตะเพื่อบันทึกรายการเงินออม ›
                  </Text>

                  <View style={styles.actionButtons}>
                    <Pressable
                      onPress={(event) => {
                        event.stopPropagation();
                        openEditForm(goal);
                      }}
                      style={styles.editButton}
                    >
                      <Text style={styles.editButtonText}>แก้ไข</Text>
                    </Pressable>

                    <Pressable
                      onPress={(event) => {
                        event.stopPropagation();
                        setDeleteTarget(goal);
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
                  {editingGoal
                    ? 'แก้ไขเป้าหมายการออม'
                    : 'เพิ่มเป้าหมายการออมใหม่'}
                </Text>
                <Pressable onPress={closeModal} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>ชื่อเป้าหมายการออม *</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="เช่น ซื้อบ้าน, ท่องเที่ยวญี่ปุ่น, เปลี่ยนมือถือ"
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>ยอดเป้าหมาย (บาท) *</Text>
              <TextInput
                value={targetAmount}
                onChangeText={setTargetAmount}
                placeholder="0.00"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              {editingGoal === null ? (
                <>
                  <Text style={styles.fieldLabel}>
                    ยอดออมเริ่มต้น (บาท) (ไม่บังคับ)
                  </Text>
                  <TextInput
                    value={initialSaved}
                    onChangeText={setInitialSaved}
                    placeholder="เว้นว่างหากเริ่มจาก 0.00"
                    placeholderTextColor={COLORS.muted}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />

                  {initialSaved.trim() !== '' && (
                    <>
                      <View style={styles.dateLabelRow}>
                        <Text style={styles.fieldLabelInline}>
                          วันที่ออมเริ่มต้น *
                        </Text>
                        <Pressable
                          onPress={() => setInitialDate(getToday())}
                          style={styles.shortcutButton}
                        >
                          <Text style={styles.shortcutText}>วันนี้</Text>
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

                      <SyncTransactionToggle
                        value={syncToTransactions}
                        onChange={setSyncToTransactions}
                        disabled={saving}
                        hint="บันทึกยอดออมเริ่มต้นนี้เป็นรายจ่ายในหน้ารายรับ-รายจ่าย (ปิดได้หากเป็นยอดออมเก่า)"
                      />
                    </>
                  )}
                </>
              ) : (
                <Text style={styles.editHint}>
                  * หากต้องการเพิ่มหรือแก้ไขรายการเงินออม ให้แตะที่การ์ดเป้าหมายเพื่อเข้าหน้ารายละเอียด
                </Text>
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
            <Text style={styles.modalTitle}>ยืนยันการลบเป้าหมายการออม</Text>
            <Text style={styles.confirmText}>
              ต้องการลบเป้าหมาย "{deleteTarget?.name}" หรือไม่?
            </Text>
            <Text style={styles.confirmWarning}>
              ประวัติรายการเงินออมทั้งหมดของเป้าหมายนี้จะถูกลบไปด้วย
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
  },
  summaryDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 18,
  },
  summaryItem: {
    flex: 1,
    minWidth: 130,
  },
  summarySmallLabel: {
    color: COLORS.muted,
    fontSize: 12,
  },
  summaryValue: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 5,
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
  goalCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    marginBottom: 12,
  },
  goalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  goalInfo: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  goalName: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
  },
  statusBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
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
    fontSize: 11,
    fontWeight: '700',
  },
  noteText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 6,
  },
  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 14,
    gap: 12,
  },
  metricLabel: {
    color: COLORS.muted,
    fontSize: 11,
  },
  savedAmount: {
    color: COLORS.green,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 4,
  },
  targetAmount: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  goalDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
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
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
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
    minHeight: 75,
    textAlignVertical: 'top',
  },
  dateLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 7,
  },
  shortcutButton: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  shortcutText: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: '700',
  },
  editHint: {
    color: COLORS.blue,
    fontSize: 11,
    marginTop: 12,
    lineHeight: 17,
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

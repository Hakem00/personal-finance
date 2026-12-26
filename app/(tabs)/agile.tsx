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
  addAgileSprint,
  addAgileWork,
  cycleAgileSprintStatus,
  editAgileSprint,
  editAgileWork,
  getAgileSprints,
  getAgileWorks,
  getAgileWorkSummary,
  removeAgileSprint,
  removeAgileWork,
  type AgileSprint,
  type AgileSprintStatus,
  type AgileWork,
} from '../../src/services/agile';

const COLORS = {
  background: '#000000',
  card: '#0B0B0E',
  cardAlt: '#111115',
  rowAlt: '#0E0E12',
  input: '#111115',
  border: 'rgba(255, 255, 255, 0.07)',
  text: '#F5F5F7',
  muted: '#8E8E98',
  purple: '#C4B5FD',
  blue: '#93C5FD',
  green: '#34D399',
  amber: '#F59E0B',
  red: '#F43F5E',
  gold: '#E8CC6F',
};

const STATUS_CONFIG: Record<
  AgileSprintStatus,
  { label: string; color: string; bg: string }
> = {
  todo: {
    label: 'รอทำ',
    color: '#94A3B8',
    bg: '#94A3B822',
  },
  doing: {
    label: 'กำลังทำ',
    color: '#FBBF24',
    bg: '#FBBF2422',
  },
  done: {
    label: 'เสร็จแล้ว',
    color: '#34D399',
    bg: '#34D39922',
  },
};

const STATUS_LIST: AgileSprintStatus[] = ['todo', 'doing', 'done'];

function toDateInputString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTodayDateString(): string {
  return toDateInputString(new Date());
}

function getDateAfterDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toDateInputString(d);
}

function parseLocalDate(value: string): Date | null {
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);
    if (!Number.isNaN(date.getTime())) return date;
  }
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function formatShortDate(value: string | null): string {
  if (!value) return '-';
  const date = parseLocalDate(value);
  if (!date) return value;

  return date.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
  });
}

function formatDuration(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return '-';
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0 && mins > 0) return `${hours} ชม. ${mins} น.`;
  if (hours > 0) return `${hours} ชม.`;
  return `${mins} น.`;
}

function formatTotalDuration(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return '0 นาที';
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0 && mins > 0) return `${hours} ชม. ${mins} นาที`;
  if (hours > 0) return `${hours} ชั่วโมง`;
  return `${mins} นาที`;
}

function isOverdue(sprint: AgileSprint): boolean {
  if (!sprint.dueDate || sprint.status === 'done') return false;
  return sprint.dueDate.slice(0, 10) < getTodayDateString();
}

function parseNonNegativeInt(raw: string): number {
  const cleaned = raw.replace(/[^\d]/g, '');
  if (!cleaned) return 0;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

export default function AgileScreen() {
  const [works, setWorks] = useState<AgileWork[]>([]);
  const [sprints, setSprints] = useState<AgileSprint[]>([]);
  const [selectedWorkId, setSelectedWorkId] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [updatingSprintId, setUpdatingSprintId] = useState<number | null>(null);

  const [screenError, setScreenError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Work Form Modal
  const [workModalVisible, setWorkModalVisible] = useState(false);
  const [editingWork, setEditingWork] = useState<AgileWork | null>(null);
  const [workTitle, setWorkTitle] = useState('');
  const [workDescription, setWorkDescription] = useState('');

  // Sprint Form Modal
  const [sprintModalVisible, setSprintModalVisible] = useState(false);
  const [editingSprint, setEditingSprint] = useState<AgileSprint | null>(null);
  const [sprintNumberText, setSprintNumberText] = useState('1');
  const [sprintName, setSprintName] = useState('');
  const [sprintStatus, setSprintStatus] = useState<AgileSprintStatus>('todo');
  const [sprintHours, setSprintHours] = useState('0');
  const [sprintMinutes, setSprintMinutes] = useState('0');
  const [sprintDueDate, setSprintDueDate] = useState('');
  const [progressNote, setProgressNote] = useState('');
  const [blockerNote, setBlockerNote] = useState('');
  const [solutionNote, setSolutionNote] = useState('');
  const [nextStepNote, setNextStepNote] = useState('');

  // Delete Modals
  const [deleteWorkTarget, setDeleteWorkTarget] = useState<AgileWork | null>(
    null,
  );
  const [deleteSprintTarget, setDeleteSprintTarget] =
    useState<AgileSprint | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const loadData = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }

    setScreenError(null);

    try {
      const [loadedWorks, loadedSprints] = await Promise.all([
        getAgileWorks(),
        getAgileSprints(),
      ]);

      setWorks(loadedWorks);
      setSprints(loadedSprints);

      setSelectedWorkId((prev) => {
        if (prev != null && loadedWorks.some((w) => w.id === prev)) {
          return prev;
        }
        return loadedWorks[0]?.id ?? null;
      });

      hasLoadedOnceRef.current = true;
    } catch (err) {
      console.error('Load agile data error:', err);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลได้',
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

  const selectedWork = useMemo(
    () => works.find((w) => w.id === selectedWorkId) ?? null,
    [works, selectedWorkId],
  );

  const activeSprints = useMemo(() => {
    if (selectedWorkId == null) return [];
    return sprints.filter((s) => s.workId === selectedWorkId);
  }, [sprints, selectedWorkId]);

  const summary = useMemo(
    () => getAgileWorkSummary(activeSprints),
    [activeSprints],
  );

  function handleBack() {
    router.navigate('/life-notes' as never);
  }

  // ---- Work Modal ----

  function openAddWorkModal() {
    setEditingWork(null);
    setWorkTitle('');
    setWorkDescription('');
    setModalError(null);
    setWorkModalVisible(true);
  }

  function openEditWorkModal(work: AgileWork) {
    setEditingWork(work);
    setWorkTitle(work.title);
    setWorkDescription(work.description ?? '');
    setModalError(null);
    setWorkModalVisible(true);
  }

  function closeWorkModal() {
    if (saving) return;
    setModalError(null);
    setWorkModalVisible(false);
  }

  async function handleSaveWork() {
    if (saving) return;
    setModalError(null);

    const cleanTitle = workTitle.trim();
    if (!cleanTitle) {
      setModalError('กรุณาระบุชื่องาน');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        title: cleanTitle,
        description: workDescription.trim() || null,
      };

      if (editingWork?.id != null) {
        await editAgileWork(editingWork.id, payload);
      } else {
        const newId = await addAgileWork(payload);
        setSelectedWorkId(newId);
      }

      setWorkModalVisible(false);
      await loadData(true);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกงานได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDeleteWork() {
    if (deleteWorkTarget?.id == null || deleting) return;

    setDeleting(true);
    setScreenError(null);

    try {
      const deletedId = deleteWorkTarget.id;
      await removeAgileWork(deletedId);
      setDeleteWorkTarget(null);
      if (selectedWorkId === deletedId) {
        setSelectedWorkId(null);
      }
      await loadData(true);
    } catch (err) {
      setDeleteWorkTarget(null);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถลบงานได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  // ---- Sprint Modal ----

  function openAddSprintModal() {
    if (selectedWorkId == null) return;

    const nextNum =
      activeSprints.length > 0
        ? Math.max(...activeSprints.map((s) => s.sprintNumber)) + 1
        : 1;

    setEditingSprint(null);
    setSprintNumberText(String(nextNum));
    setSprintName('');
    setSprintStatus('todo');
    setSprintHours('0');
    setSprintMinutes('0');
    setSprintDueDate(getDateAfterDays(7));
    setProgressNote('');
    setBlockerNote('');
    setSolutionNote('');
    setNextStepNote('');
    setModalError(null);
    setSprintModalVisible(true);
  }

  function openEditSprintModal(sprint: AgileSprint) {
    setEditingSprint(sprint);
    setSprintNumberText(String(sprint.sprintNumber));
    setSprintName(sprint.name);
    setSprintStatus(sprint.status);

    const mins = Number.isFinite(sprint.timeSpentMinutes)
      ? Math.max(0, sprint.timeSpentMinutes)
      : 0;
    setSprintHours(String(Math.floor(mins / 60)));
    setSprintMinutes(String(mins % 60));

    setSprintDueDate(sprint.dueDate ?? '');
    setProgressNote(sprint.progressNote ?? '');
    setBlockerNote(sprint.blockerNote ?? '');
    setSolutionNote(sprint.solutionNote ?? '');
    setNextStepNote(sprint.nextStepNote ?? '');
    setModalError(null);
    setSprintModalVisible(true);
  }

  function closeSprintModal() {
    if (saving) return;
    setModalError(null);
    setSprintModalVisible(false);
  }

  function addQuickMinutes(delta: number) {
    const currentTotal =
      parseNonNegativeInt(sprintHours) * 60 +
      parseNonNegativeInt(sprintMinutes);
    const nextTotal = Math.max(0, currentTotal + delta);
    setSprintHours(String(Math.floor(nextTotal / 60)));
    setSprintMinutes(String(nextTotal % 60));
  }

  async function handleSaveSprint() {
    if (saving || selectedWorkId == null) return;
    setModalError(null);

    const cleanName = sprintName.trim();
    if (!cleanName) {
      setModalError('กรุณาระบุหัวข้อ Sprint');
      return;
    }

    const parsedNum = parseNonNegativeInt(sprintNumberText);
    const sprintNumber = parsedNum > 0 ? parsedNum : 1;
    const totalMinutes =
      parseNonNegativeInt(sprintHours) * 60 +
      parseNonNegativeInt(sprintMinutes);

    setSaving(true);

    try {
      const payload = {
        sprintNumber,
        name: cleanName,
        status: sprintStatus,
        timeSpentMinutes: totalMinutes,
        dueDate: sprintDueDate.trim() || null,
        progressNote: progressNote.trim() || null,
        blockerNote: blockerNote.trim() || null,
        solutionNote: solutionNote.trim() || null,
        nextStepNote: nextStepNote.trim() || null,
      };

      if (editingSprint?.id != null) {
        await editAgileSprint(editingSprint.id, payload);
      } else {
        await addAgileSprint({
          workId: selectedWorkId,
          ...payload,
        });
      }

      setSprintModalVisible(false);
      await loadData(true);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึก Sprint ได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickToggleStatus(sprint: AgileSprint) {
    if (sprint.id == null || updatingSprintId !== null) return;

    setUpdatingSprintId(sprint.id);
    setScreenError(null);

    try {
      await cycleAgileSprintStatus(sprint);
      await loadData(false, true);
    } catch (err) {
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนสถานะได้',
      );
    } finally {
      setUpdatingSprintId(null);
    }
  }

  async function handleConfirmDeleteSprint() {
    if (deleteSprintTarget?.id == null || deleting) return;

    setDeleting(true);
    setScreenError(null);

    try {
      await removeAgileSprint(deleteSprintTarget.id);
      setDeleteSprintTarget(null);
      await loadData(true);
    } catch (err) {
      setDeleteSprintTarget(null);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถลบ Sprint ได้',
      );
    } finally {
      setDeleting(false);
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
            tintColor={COLORS.purple}
          />
        }
      >
        <View style={styles.topNavRow}>
          <Pressable onPress={handleBack} style={styles.backButton}>
            <Text style={styles.backText}>‹ กลับไปหน้าบันทึกชีวิต</Text>
          </Pressable>

          <Pressable
            onPress={openAddWorkModal}
            style={styles.createWorkButton}
          >
            <Text style={styles.createWorkButtonText}>+ สร้างงาน</Text>
          </Pressable>
        </View>

        <Text style={styles.eyebrow}>SCRUM / AGILE</Text>
        <Text style={styles.title}>วางแผนงาน &amp; Sprint</Text>
        <Text style={styles.subtitle}>
          1 งานแบ่งได้หลาย Sprint พร้อมตารางจดความคืบหน้าอ่านสบายตา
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
            color={COLORS.purple}
            size="large"
            style={styles.loader}
          />
        ) : works.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>ยังไม่มีรายการงาน</Text>
            <Text style={styles.emptyText}>
              เริ่มจากสร้างงานหลัก เช่น “การศึกษาเรื่องการลงทุน” แล้วค่อยเพิ่ม
              Sprint 1, Sprint 2 ทีละรอบครับ
            </Text>
            <Pressable
              onPress={openAddWorkModal}
              style={[styles.primaryButton, { marginTop: 18 }]}
            >
              <Text style={styles.primaryButtonText}>+ สร้างงานแรกของคุณ</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Work Selector Tabs */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.workTabsRow}
            >
              {works.map((work) => {
                if (work.id == null) return null;
                const active = work.id === selectedWorkId;
                const sprintCount = sprints.filter(
                  (s) => s.workId === work.id,
                ).length;

                return (
                  <Pressable
                    key={work.id}
                    onPress={() => setSelectedWorkId(work.id!)}
                    style={[styles.workTab, active && styles.workTabActive]}
                  >
                    <Text
                      style={[
                        styles.workTabText,
                        active && styles.workTabTextActive,
                      ]}
                    >
                      {work.title} ({sprintCount})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Selected Work Bar (Clean 1-strip summary) */}
            {selectedWork && (
              <View style={styles.workHeaderCard}>
                <View style={styles.workHeaderLeft}>
                  <Text style={styles.workHeaderTitle}>
                    {selectedWork.title}
                  </Text>
                  {!!selectedWork.description && (
                    <Text style={styles.workHeaderDesc}>
                      {selectedWork.description}
                    </Text>
                  )}
                  <Text style={styles.workSummaryLine}>
                    เสร็จแล้ว {summary.doneCount} / {summary.totalSprints} Sprint
                    ({summary.completionPercentage}%) · เวลารวม{' '}
                    {formatTotalDuration(summary.totalMinutes)}
                  </Text>
                </View>

                <View style={styles.workHeaderActions}>
                  <Pressable
                    onPress={() => openEditWorkModal(selectedWork)}
                    style={styles.smallButton}
                  >
                    <Text style={styles.editText}>แก้ไขงาน</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setDeleteWorkTarget(selectedWork)}
                    style={styles.smallButton}
                  >
                    <Text style={styles.deleteText}>ลบงาน</Text>
                  </Pressable>

                  <Pressable
                    onPress={openAddSprintModal}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>+ เพิ่ม Sprint</Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Sprint Table */}
            {activeSprints.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  ยังไม่มี Sprint ในงานนี้
                </Text>
                <Text style={styles.emptyText}>
                  กดปุ่ม “+ เพิ่ม Sprint” เพื่อเริ่มรอบที่ 1 (เช่น Sprint 1:
                  การอ่านงบการเงินเบื้องต้น)
                </Text>
              </View>
            ) : (
              <>
                <Text style={styles.tableHint}>
                  แตะป้ายสถานะเพื่อสลับ รอทำ → กำลังทำ → เสร็จแล้ว · แตะที่แถวเพื่อแก้ไข/จดบันทึกต่อ
                </Text>

                <View style={styles.tableCard}>
                  <ScrollView horizontal showsHorizontalScrollIndicator>
                    <View style={styles.tableInner}>
                      {/* Table Header */}
                      <View style={styles.tableHeaderRow}>
                        <Text style={[styles.th, styles.colSprint]}>
                          รอบ (Sprint)
                        </Text>
                        <Text style={[styles.th, styles.colStatus]}>สถานะ</Text>
                        <Text style={[styles.th, styles.colTime]}>
                          เวลาที่ใช้
                        </Text>
                        <Text style={[styles.th, styles.colDue]}>
                          กำหนดเสร็จ
                        </Text>
                        <Text style={[styles.th, styles.colNote]}>
                          ทำถึงไหนแล้ว
                        </Text>
                        <Text style={[styles.th, styles.colNote]}>
                          ติดตรงไหนบ้าง
                        </Text>
                        <Text style={[styles.th, styles.colNote]}>
                          แก้ไขยังไง
                        </Text>
                        <Text style={[styles.th, styles.colNote]}>
                          ต่อไปทำอะไรต่อ
                        </Text>
                        <Text style={[styles.th, styles.colActions]}>
                          จัดการ
                        </Text>
                      </View>

                      {/* Table Rows */}
                      {activeSprints.map((sprint, idx) => {
                        const st = STATUS_CONFIG[sprint.status];
                        const overdue = isOverdue(sprint);
                        const isBusy = updatingSprintId === sprint.id;

                        return (
                          <View
                            key={sprint.id}
                            style={[
                              styles.tableRow,
                              idx % 2 === 1 && styles.tableRowAlt,
                              idx === activeSprints.length - 1 &&
                                styles.tableRowLast,
                            ]}
                          >
                            {/* Col 1: Sprint */}
                            <Pressable
                              onPress={() => openEditSprintModal(sprint)}
                              style={[styles.cell, styles.colSprint]}
                            >
                              <Text style={styles.sprintNumberLabel}>
                                Sprint {sprint.sprintNumber}
                              </Text>
                              <Text
                                style={[
                                  styles.sprintNameText,
                                  sprint.status === 'done' &&
                                    styles.sprintNameDone,
                                ]}
                              >
                                {sprint.name}
                              </Text>
                            </Pressable>

                            {/* Col 2: Quick Status */}
                            <View style={[styles.cell, styles.colStatus]}>
                              <Pressable
                                disabled={isBusy}
                                onPress={() =>
                                  void handleQuickToggleStatus(sprint)
                                }
                                style={[
                                  styles.statusPill,
                                  {
                                    backgroundColor: st.bg,
                                    borderColor: st.color,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.statusPillText,
                                    { color: st.color },
                                  ]}
                                >
                                  {isBusy ? '...' : st.label}
                                </Text>
                              </Pressable>
                            </View>

                            {/* Col 3: Time Spent */}
                            <Pressable
                              onPress={() => openEditSprintModal(sprint)}
                              style={[styles.cell, styles.colTime]}
                            >
                              <Text style={styles.cellText}>
                                {formatDuration(sprint.timeSpentMinutes)}
                              </Text>
                            </Pressable>

                            {/* Col 4: Due Date */}
                            <Pressable
                              onPress={() => openEditSprintModal(sprint)}
                              style={[styles.cell, styles.colDue]}
                            >
                              <Text
                                style={[
                                  styles.cellText,
                                  overdue && styles.overdueText,
                                ]}
                              >
                                {formatShortDate(sprint.dueDate)}
                              </Text>
                              {overdue && (
                                <Text style={styles.overdueHint}>เลยกำหนด</Text>
                              )}
                            </Pressable>

                            {/* Col 5: ทำถึงไหนแล้ว */}
                            <Pressable
                              onPress={() => openEditSprintModal(sprint)}
                              style={[styles.cell, styles.colNote]}
                            >
                              <Text
                                style={
                                  sprint.progressNote
                                    ? styles.noteCellText
                                    : styles.emptyCellText
                                }
                              >
                                {sprint.progressNote || '-'}
                              </Text>
                            </Pressable>

                            {/* Col 6: ติดตรงไหนบ้าง */}
                            <Pressable
                              onPress={() => openEditSprintModal(sprint)}
                              style={[styles.cell, styles.colNote]}
                            >
                              <Text
                                style={
                                  sprint.blockerNote
                                    ? [
                                        styles.noteCellText,
                                        sprint.status !== 'done' &&
                                          styles.blockerCellText,
                                      ]
                                    : styles.emptyCellText
                                }
                              >
                                {sprint.blockerNote || '-'}
                              </Text>
                            </Pressable>

                            {/* Col 7: แก้ไขยังไง */}
                            <Pressable
                              onPress={() => openEditSprintModal(sprint)}
                              style={[styles.cell, styles.colNote]}
                            >
                              <Text
                                style={
                                  sprint.solutionNote
                                    ? styles.noteCellText
                                    : styles.emptyCellText
                                }
                              >
                                {sprint.solutionNote || '-'}
                              </Text>
                            </Pressable>

                            {/* Col 8: ต่อไปทำอะไรต่อ */}
                            <Pressable
                              onPress={() => openEditSprintModal(sprint)}
                              style={[styles.cell, styles.colNote]}
                            >
                              <Text
                                style={
                                  sprint.nextStepNote
                                    ? styles.noteCellText
                                    : styles.emptyCellText
                                }
                              >
                                {sprint.nextStepNote || '-'}
                              </Text>
                            </Pressable>

                            {/* Col 9: Actions */}
                            <View style={[styles.cell, styles.colActions]}>
                              <View style={styles.actionRow}>
                                <Pressable
                                  onPress={() => openEditSprintModal(sprint)}
                                  style={styles.smallButton}
                                >
                                  <Text style={styles.editText}>แก้ไข</Text>
                                </Pressable>

                                <Pressable
                                  onPress={() => setDeleteSprintTarget(sprint)}
                                  style={styles.smallButton}
                                >
                                  <Text style={styles.deleteText}>ลบ</Text>
                                </Pressable>
                              </View>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  </ScrollView>
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* Add / Edit Work Modal */}
      <Modal
        visible={workModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeWorkModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.smallModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingWork ? 'แก้ไขงาน' : 'สร้างงานใหม่'}
              </Text>
              <Pressable onPress={closeWorkModal} disabled={saving}>
                <Text style={styles.closeButton}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.fieldLabel}>ชื่องาน *</Text>
            <TextInput
              value={workTitle}
              onChangeText={setWorkTitle}
              placeholder="เช่น การศึกษาเรื่องการลงทุน"
              placeholderTextColor={COLORS.muted}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>เป้าหมาย / คำอธิบาย (ไม่บังคับ)</Text>
            <TextInput
              value={workDescription}
              onChangeText={setWorkDescription}
              placeholder="เช่น ศึกษาพื้นฐานหุ้นและการอ่านงบให้วิเคราะห์เองได้"
              placeholderTextColor={COLORS.muted}
              multiline
              textAlignVertical="top"
              style={[styles.input, styles.noteInput]}
            />

            {!!modalError && (
              <Text style={styles.modalErrorText}>{modalError}</Text>
            )}

            <View style={styles.modalActions}>
              <Pressable
                onPress={closeWorkModal}
                disabled={saving}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleSaveWork()}
                disabled={saving}
                style={styles.primaryButton}
              >
                {saving ? (
                  <ActivityIndicator color="#1E1038" />
                ) : (
                  <Text style={styles.primaryButtonText}>บันทึก</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add / Edit Sprint Modal */}
      <Modal
        visible={sprintModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeSprintModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editingSprint ? 'แก้ไข Sprint & บันทึก' : 'เพิ่ม Sprint ใหม่'}
                </Text>
                <Pressable onPress={closeSprintModal} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              {selectedWork && (
                <Text style={styles.modalWorkContext}>
                  งาน: {selectedWork.title}
                </Text>
              )}

              <View style={styles.sprintNameRow}>
                <View style={styles.sprintNumBox}>
                  <Text style={styles.fieldLabel}>Sprint ที่</Text>
                  <TextInput
                    value={sprintNumberText}
                    onChangeText={(v) =>
                      setSprintNumberText(v.replace(/[^\d]/g, ''))
                    }
                    keyboardType="numeric"
                    placeholder="1"
                    placeholderTextColor={COLORS.muted}
                    style={styles.input}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>หัวข้อ Sprint *</Text>
                  <TextInput
                    value={sprintName}
                    onChangeText={setSprintName}
                    placeholder="เช่น การอ่านงบการเงินเบื้องต้น"
                    placeholderTextColor={COLORS.muted}
                    style={styles.input}
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>สถานะ</Text>
              <View style={styles.chipGroupRow}>
                {STATUS_LIST.map((st) => {
                  const active = sprintStatus === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setSprintStatus(st)}
                      style={[
                        styles.selectChip,
                        active && {
                          borderColor: STATUS_CONFIG[st].color,
                          backgroundColor: STATUS_CONFIG[st].bg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.selectChipText,
                          active && {
                            color: STATUS_CONFIG[st].color,
                            fontWeight: '700',
                          },
                        ]}
                      >
                        {STATUS_CONFIG[st].label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>เวลาที่ใช้เรียนรู้ / ทำ</Text>
              <View style={styles.timeInputRow}>
                <View style={styles.timeFieldBox}>
                  <TextInput
                    value={sprintHours}
                    onChangeText={(v) =>
                      setSprintHours(v.replace(/[^\d]/g, ''))
                    }
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={COLORS.muted}
                    style={styles.input}
                  />
                  <Text style={styles.timeUnitText}>ชั่วโมง</Text>
                </View>

                <View style={styles.timeFieldBox}>
                  <TextInput
                    value={sprintMinutes}
                    onChangeText={(v) =>
                      setSprintMinutes(v.replace(/[^\d]/g, ''))
                    }
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={COLORS.muted}
                    style={styles.input}
                  />
                  <Text style={styles.timeUnitText}>นาที</Text>
                </View>
              </View>

              <View style={styles.quickRow}>
                <Pressable
                  onPress={() => addQuickMinutes(15)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>+15 น.</Text>
                </Pressable>
                <Pressable
                  onPress={() => addQuickMinutes(30)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>+30 น.</Text>
                </Pressable>
                <Pressable
                  onPress={() => addQuickMinutes(60)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>+1 ชม.</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setSprintHours('0');
                    setSprintMinutes('0');
                  }}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>รีเซ็ต</Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>กำหนดเสร็จ (ไม่บังคับ)</Text>
              <View style={styles.quickRow}>
                <Pressable
                  onPress={() => setSprintDueDate(getTodayDateString())}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>วันนี้</Text>
                </Pressable>
                <Pressable
                  onPress={() => setSprintDueDate(getDateAfterDays(7))}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>อีก 7 วัน</Text>
                </Pressable>
                {sprintDueDate !== '' && (
                  <Pressable
                    onPress={() => setSprintDueDate('')}
                    style={styles.quickChip}
                  >
                    <Text style={[styles.quickChipText, { color: COLORS.red }]}>
                      ล้างวันที่
                    </Text>
                  </Pressable>
                )}
              </View>

              {Platform.OS === 'web' ? (
                <View style={styles.webDateWrapper}>
                  {React.createElement('input', {
                    type: 'date',
                    value: sprintDueDate,
                    onChange: (event: { target: { value: string } }) => {
                      setSprintDueDate(event.target.value || '');
                    },
                    style: {
                      width: '100%',
                      boxSizing: 'border-box',
                      backgroundColor: COLORS.input,
                      color: COLORS.text,
                      border: `1px solid ${COLORS.border}`,
                      borderRadius: '10px',
                      padding: '11px 13px',
                      fontSize: '14px',
                      outline: 'none',
                      colorScheme: 'dark',
                      fontFamily: 'inherit',
                    },
                  })}
                </View>
              ) : (
                <TextInput
                  value={sprintDueDate}
                  onChangeText={setSprintDueDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={COLORS.muted}
                  style={styles.input}
                />
              )}

              <View style={styles.divider} />

              <Text style={[styles.fieldLabel, { color: COLORS.blue }]}>
                ทำถึงไหนแล้ว
              </Text>
              <TextInput
                value={progressNote}
                onChangeText={setProgressNote}
                placeholder="จดความคืบหน้าหรือผลลัพธ์ที่ได้แล้ว..."
                placeholderTextColor={COLORS.muted}
                multiline
                textAlignVertical="top"
                style={[styles.input, styles.noteInput]}
              />

              <Text style={[styles.fieldLabel, { color: COLORS.red }]}>
                ติดตรงไหนบ้าง
              </Text>
              <TextInput
                value={blockerNote}
                onChangeText={setBlockerNote}
                placeholder="ปัญหา อุปสรรค หรือเรื่องที่ยังสงสัย..."
                placeholderTextColor={COLORS.muted}
                multiline
                textAlignVertical="top"
                style={[styles.input, styles.noteInput]}
              />

              <Text style={[styles.fieldLabel, { color: COLORS.green }]}>
                แก้ไขยังไง
              </Text>
              <TextInput
                value={solutionNote}
                onChangeText={setSolutionNote}
                placeholder="วิธีแก้ไข สิ่งที่ได้ลองทำ หรือบทเรียนที่ได้..."
                placeholderTextColor={COLORS.muted}
                multiline
                textAlignVertical="top"
                style={[styles.input, styles.noteInput]}
              />

              <Text style={[styles.fieldLabel, { color: COLORS.purple }]}>
                ต่อไปทำอะไรต่อ
              </Text>
              <TextInput
                value={nextStepNote}
                onChangeText={setNextStepNote}
                placeholder="ขั้นตอนถัดไปที่จะทำต่อ..."
                placeholderTextColor={COLORS.muted}
                multiline
                textAlignVertical="top"
                style={[styles.input, styles.noteInput]}
              />

              {!!modalError && (
                <Text style={styles.modalErrorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={closeSprintModal}
                  disabled={saving}
                  style={styles.cancelButton}
                >
                  <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleSaveSprint()}
                  disabled={saving}
                  style={styles.primaryButton}
                >
                  {saving ? (
                    <ActivityIndicator color="#1E1038" />
                  ) : (
                    <Text style={styles.primaryButtonText}>บันทึก</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Delete Work Confirm Modal */}
      <Modal
        visible={deleteWorkTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteWorkTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>ยืนยันการลบงาน</Text>
            <Text style={styles.confirmText}>
              ต้องการลบงาน "{deleteWorkTarget?.title}" หรือไม่?
            </Text>
            <Text style={styles.confirmWarning}>
              Sprint และบันทึกทั้งหมดในงานนี้จะถูกลบออกไปด้วย
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeleteWorkTarget(null)}
                disabled={deleting}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleConfirmDeleteWork()}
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

      {/* Delete Sprint Confirm Modal */}
      <Modal
        visible={deleteSprintTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteSprintTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>ยืนยันการลบ Sprint</Text>
            <Text style={styles.confirmText}>
              ต้องการลบ Sprint {deleteSprintTarget?.sprintNumber}: "
              {deleteSprintTarget?.name}" หรือไม่?
            </Text>
            <Text style={styles.confirmWarning}>
              บันทึกใน Sprint นี้จะถูกลบออกถาวร
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeleteSprintTarget(null)}
                disabled={deleting}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleConfirmDeleteSprint()}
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
    maxWidth: 1240,
    alignSelf: 'center',
    padding: 20,
    paddingTop: 24,
    paddingBottom: 60,
  },
  topNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  backButton: {
    paddingVertical: 4,
  },
  backText: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '600',
  },
  createWorkButton: {
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.38)',
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  createWorkButtonText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '700',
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
    marginBottom: 20,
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
    marginTop: 48,
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 32,
    alignItems: 'center',
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 460,
  },
  workTabsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 14,
  },
  workTab: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  workTabActive: {
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    borderColor: 'rgba(212, 175, 55, 0.38)',
  },
  workTabText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  workTabTextActive: {
    color: COLORS.gold,
    fontWeight: '700',
  },
  workHeaderCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    padding: 20,
    marginBottom: 14,
  },
  workHeaderLeft: {
    flex: 1,
    minWidth: 220,
  },
  workHeaderTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
  },
  workHeaderDesc: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 4,
    lineHeight: 19,
  },
  workSummaryLine: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 8,
  },
  workHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  tableHint: {
    color: COLORS.muted,
    fontSize: 12,
    marginBottom: 10,
  },
  tableCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    overflow: 'hidden',
  },
  tableInner: {
    minWidth: 1180,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardAlt,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 13,
    paddingHorizontal: 10,
  },
  th: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 8,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
  tableRowAlt: {
    backgroundColor: COLORS.rowAlt,
  },
  tableRowLast: {
    borderBottomWidth: 0,
  },
  cell: {
    paddingHorizontal: 8,
    justifyContent: 'flex-start',
  },
  colSprint: {
    width: 190,
  },
  colStatus: {
    width: 96,
  },
  colTime: {
    width: 96,
  },
  colDue: {
    width: 104,
  },
  colNote: {
    width: 155,
  },
  colActions: {
    width: 118,
  },
  sprintNumberLabel: {
    color: COLORS.purple,
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 3,
  },
  sprintNameText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  sprintNameDone: {
    color: COLORS.muted,
    textDecorationLine: 'line-through',
  },
  statusPill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  cellText: {
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 19,
  },
  noteCellText: {
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 20,
  },
  blockerCellText: {
    color: '#FDA4AF',
  },
  emptyCellText: {
    color: '#475569',
    fontSize: 13,
  },
  overdueText: {
    color: COLORS.red,
    fontWeight: '700',
  },
  overdueHint: {
    color: COLORS.red,
    fontSize: 10,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 6,
  },
  smallButton: {
    paddingHorizontal: 9,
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
  primaryButton: {
    backgroundColor: COLORS.gold,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#000000',
    fontWeight: '700',
    fontSize: 12,
  },
  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  smallModalCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#0D0D11',
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 560,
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
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 4,
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
    flex: 1,
  },
  modalWorkContext: {
    color: COLORS.purple,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  closeButton: {
    color: COLORS.muted,
    fontSize: 18,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  sprintNameRow: {
    flexDirection: 'row',
    gap: 10,
  },
  sprintNumBox: {
    width: 82,
  },
  fieldLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 7,
  },
  input: {
    backgroundColor: COLORS.input,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
  },
  noteInput: {
    minHeight: 74,
  },
  chipGroupRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  selectChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  selectChipText: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  timeInputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  timeFieldBox: {
    flex: 1,
    gap: 4,
  },
  timeUnitText: {
    color: COLORS.muted,
    fontSize: 11,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 8,
    marginBottom: 8,
  },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickChipText: {
    color: COLORS.purple,
    fontSize: 11,
    fontWeight: '700',
  },
  webDateWrapper: {
    width: '100%',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginTop: 18,
    marginBottom: 2,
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
    marginTop: 8,
  },
});

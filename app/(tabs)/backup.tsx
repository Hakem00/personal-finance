import React, { useCallback, useRef, useState } from 'react';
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
  View,
} from 'react-native';

import {
  exportFullBackup,
  getBackupStatus,
  restoreFromPreparedBackup,
  validateBackupJson,
  type BackupStatus,
  type PreparedBackupRestore,
} from '../../src/services/backup';

import {
  DEFAULT_APP_SETTINGS,
  getAppSettings,
  getStorageOverview,
  type AppSettings,
  type StorageOverview,
} from '../../src/services/settings';

import {
  cleanupAuditIssues,
  runDataIntegrityAudit,
  type DataAuditReport,
} from '../../src/services/data-audit';

import { usePinGate } from '../../src/components/PinGate';

const COLORS = {
  background: '#000000',
  card: '#0B0B0E',
  cardAlt: '#111115',
  input: '#111115',
  border: 'rgba(255, 255, 255, 0.07)',
  text: '#F5F5F7',
  muted: '#8E8E98',
  green: '#34D399',
  blue: '#93C5FD',
  purple: '#C4B5FD',
  amber: '#F59E0B',
  red: '#F43F5E',
  gold: '#E8CC6F',
};

function formatDateTime(value: string | null): string {
  if (!value) return 'ยังไม่มีประวัติ';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function triggerJsonDownload(jsonText: string, fileName: string): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return false;
  }

  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 5000);

  return true;
}

function openJsonFilePicker(onFileSelected: (file: File) => void): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return false;
  }

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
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
      const selected = input.files?.[0] ?? null;
      cleanup();
      if (selected) {
        onFileSelected(selected);
      }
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

function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ไม่สามารถอ่านไฟล์เป็นข้อความได้'));
      }
    };
    reader.onerror = () => reject(new Error('เกิดข้อผิดพลาดระหว่างอ่านไฟล์'));
    reader.readAsText(file, 'utf-8');
  });
}

function isBackupOverdue(
  lastBackupAt: string | null,
  reminderDays: number,
  hasAnyData: boolean,
): boolean {
  if (reminderDays <= 0 || !hasAnyData) return false;
  if (!lastBackupAt) return true;

  const last = Date.parse(lastBackupAt);
  if (Number.isNaN(last)) return true;

  const diffDays = (Date.now() - last) / (1000 * 60 * 60 * 24);
  return diffDays >= reminderDays;
}

export default function BackupScreen() {
  const { refreshPinState } = usePinGate();

  const [status, setStatus] = useState<BackupStatus>({
    lastBackupAt: null,
    lastRestoredAt: null,
  });
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [storage, setStorage] = useState<StorageOverview | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [validating, setValidating] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [screenError, setScreenError] = useState<string | null>(null);

  // Import validation / preview modal state
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);
  const [preparedRestore, setPreparedRestore] =
    useState<PreparedBackupRestore | null>(null);
  const [errorModalVisible, setErrorModalVisible] = useState(false);
  const [restoreModalVisible, setRestoreModalVisible] = useState(false);

  // Data Integrity Audit state
  const [auditReport, setAuditReport] = useState<DataAuditReport | null>(null);
  const [auditing, setAuditing] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [cleanupModalVisible, setCleanupModalVisible] = useState(false);

  const hasLoadedOnceRef = useRef(false);

  const loadData = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }

    setScreenError(null);

    try {
      const [loadedStatus, loadedSettings, loadedStorage, loadedAudit] =
        await Promise.all([
          getBackupStatus(),
          getAppSettings(),
          getStorageOverview(),
          runDataIntegrityAudit(),
        ]);

      setStatus(loadedStatus);
      setSettings(loadedSettings);
      setStorage(loadedStorage);
      setAuditReport(loadedAudit);
      hasLoadedOnceRef.current = true;
    } catch (err) {
      console.error('Load backup screen error:', err);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดสถานะการสำรองข้อมูลได้',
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

  function handleBack() {
    router.navigate('/settings' as never);
  }

  async function handleExportBackup(silentNotice = false) {
    if (exporting) return;

    setExporting(true);
    setScreenError(null);
    if (!silentNotice) {
      setSuccessMessage(null);
    }

    try {
      const result = await exportFullBackup();
      const downloaded = triggerJsonDownload(result.jsonText, result.fileName);

      if (!downloaded) {
        setScreenError(
          'การดาวน์โหลดไฟล์สำรองข้อมูลรองรับการใช้งานผ่านเบราว์เซอร์ PWA',
        );
        return;
      }

      await loadData(false, true);
      setSuccessMessage(
        `ส่งออกไฟล์สำรอง "${result.fileName}" (${formatBytes(result.byteSize)}) เรียบร้อยแล้ว — รวม ${result.summary.totalRecords} รายการ และ ${result.summary.attachments} ไฟล์แนบ`,
      );
    } catch (err) {
      console.error('Export backup error:', err);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถส่งออกไฟล์สำรองข้อมูลได้',
      );
    } finally {
      setExporting(false);
    }
  }

  function handleSelectImportFile() {
    if (validating || restoring) return;

    setScreenError(null);
    setSuccessMessage(null);

    const opened = openJsonFilePicker((file) => {
      void (async () => {
        setValidating(true);
        setSelectedFileName(file.name || 'backup.json');

        try {
          const text = await readFileAsText(file);
          const result = validateBackupJson(text);

          if (!result.valid || !result.prepared) {
            setPreparedRestore(null);
            setValidationErrors(
              result.errors.length > 0
                ? result.errors
                : ['ไฟล์สำรองไม่ถูกต้อง ไม่สามารถนำเข้าได้'],
            );
            setValidationWarnings(result.warnings);
            setErrorModalVisible(true);
            return;
          }

          setPreparedRestore(result.prepared);
          setValidationErrors([]);
          setValidationWarnings(result.warnings);
          setRestoreModalVisible(true);
        } catch (err) {
          setPreparedRestore(null);
          setValidationErrors([
            err instanceof Error
              ? err.message
              : 'ไม่สามารถอ่านไฟล์ที่เลือกได้',
          ]);
          setValidationWarnings([]);
          setErrorModalVisible(true);
        } finally {
          setValidating(false);
        }
      })();
    });

    if (!opened) {
      setScreenError(
        'การเลือกไฟล์สำรองข้อมูลรองรับการใช้งานผ่านเบราว์เซอร์ PWA',
      );
    }
  }

  async function handleConfirmRestore() {
    if (!preparedRestore || restoring) return;

    setRestoring(true);
    setScreenError(null);

    try {
      const summary = preparedRestore.summary;
      await restoreFromPreparedBackup(preparedRestore);
      await refreshPinState();

      setRestoreModalVisible(false);
      setPreparedRestore(null);
      await loadData(false, true);

      setSuccessMessage(
        `นำเข้าและกู้คืนข้อมูลเรียบร้อยแล้ว — รวม ${summary.totalRecords} รายการ และ ${summary.attachments} ไฟล์แนบ ข้อมูลทุกหน้าพร้อมใช้งานทันที`,
      );
    } catch (err) {
      console.error('Restore backup error:', err);
      setRestoreModalVisible(false);
      setScreenError(
        err instanceof Error
          ? `ไม่สามารถกู้คืนข้อมูลได้ (ข้อมูลเดิมในเครื่องยังคงปลอดภัย): ${err.message}`
          : 'ไม่สามารถกู้คืนข้อมูลได้ (ข้อมูลเดิมในเครื่องยังคงปลอดภัย)',
      );
    } finally {
      setRestoring(false);
    }
  }

  async function handleRunAudit() {
    if (auditing || cleaning) return;

    setAuditing(true);
    setScreenError(null);
    setSuccessMessage(null);

    try {
      const report = await runDataIntegrityAudit();
      setAuditReport(report);
      if (report.healthy) {
        setSuccessMessage(
          `ตรวจสอบความสมบูรณ์แล้ว (${report.totalRecordsChecked} รายการใน ${report.totalStoresChecked} ตาราง) — ข้อมูลทั้งหมดสมบูรณ์ดี ไม่พบจุดผิดปกติ`,
        );
      }
    } catch (err) {
      console.error('Run data audit error:', err);
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถตรวจสอบความสมบูรณ์ของข้อมูลได้',
      );
    } finally {
      setAuditing(false);
    }
  }

  async function handleConfirmCleanup() {
    if (cleaning) return;

    setCleaning(true);
    setScreenError(null);

    try {
      const result = await cleanupAuditIssues();
      setCleanupModalVisible(false);
      await loadData(false, true);

      setSuccessMessage(
        `เก็บกวาดและซ่อมแซมเรียบร้อยแล้ว — ลบไฟล์แนบตกค้าง ${result.deletedAttachments} ไฟล์ (${formatBytes(result.freedBytes)}), รูปตกค้าง ${result.deletedPaymentImages} รายการ, ซ่อมลิงก์อ้างอิง ${result.repairedReferences} จุด`,
      );
    } catch (err) {
      console.error('Cleanup audit issues error:', err);
      setCleanupModalVisible(false);
      setScreenError(
        err instanceof Error
          ? `ไม่สามารถเก็บกวาดข้อมูลตกค้างได้ (ข้อมูลหลักปลอดภัย): ${err.message}`
          : 'ไม่สามารถเก็บกวาดข้อมูลตกค้างได้ (ข้อมูลหลักปลอดภัย)',
      );
    } finally {
      setCleaning(false);
    }
  }

  const hasAnyLocalData =
    storage !== null &&
    storage.transactionsCount +
      storage.liabilitiesCount +
      storage.investmentsCount +
      storage.savingsGoalsCount +
      storage.emergencyFundTransactionsCount +
      storage.notesCount +
      storage.agileWorksCount >
      0;

  const reminderOverdue = isBackupOverdue(
    status.lastBackupAt,
    settings.backupReminderDays,
    hasAnyLocalData,
  );

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadData(true)}
            tintColor={COLORS.green}
          />
        }
      >
        <View style={styles.topNavRow}>
          <Pressable onPress={handleBack} style={styles.backButton}>
            <Text style={styles.backText}>‹ กลับไปหน้าตั้งค่า</Text>
          </Pressable>
        </View>

        <Text style={styles.eyebrow}>BACKUP &amp; RESTORE</Text>
        <Text style={styles.title}>สำรองและกู้คืนข้อมูล</Text>
        <Text style={styles.subtitle}>
          ส่งออกข้อมูลทั้งหมดเป็นไฟล์เดียวเพื่อเก็บสำรอง หรือย้ายข้อมูลข้ามไปยังอุปกรณ์เครื่องอื่นแบบ Offline 100%
        </Text>

        {!!successMessage && (
          <View style={styles.successBanner}>
            <Text style={styles.successBannerText}>✓ {successMessage}</Text>
            <Pressable onPress={() => setSuccessMessage(null)}>
              <Text style={styles.dismissSuccessText}>ปิด</Text>
            </Pressable>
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

        {reminderOverdue && (
          <View style={styles.reminderBanner}>
            <Text style={styles.reminderTitle}>ถึงเวลาสำรองข้อมูลแล้ว</Text>
            <Text style={styles.reminderText}>
              {status.lastBackupAt
                ? `คุณไม่ได้สำรองข้อมูลเกิน ${settings.backupReminderDays} วันแล้ว แนะนำให้ส่งออกไฟล์สำรองเก็บไว้เพื่อป้องกันข้อมูลสูญหาย`
                : 'คุณยังไม่เคยส่งออกไฟล์สำรองข้อมูล แนะนำให้ดาวน์โหลดเก็บไว้เพื่อความปลอดภัย'}
            </Text>
          </View>
        )}

        {loading ? (
          <ActivityIndicator
            color={COLORS.green}
            size="large"
            style={styles.loader}
          />
        ) : (
          <>
            {/* Status Card */}
            <View style={styles.card}>
              <Text style={styles.cardHeading}>สถานะข้อมูลในเครื่องนี้</Text>

              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>สำรองข้อมูลล่าสุด</Text>
                <Text style={styles.metaValue}>
                  {formatDateTime(status.lastBackupAt)}
                </Text>
              </View>

              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>กู้คืนข้อมูลล่าสุด</Text>
                <Text style={styles.metaValue}>
                  {formatDateTime(status.lastRestoredAt)}
                </Text>
              </View>

              {storage && (
                <View style={styles.miniSummaryRow}>
                  <Text style={styles.miniSummaryText}>
                    ธุรกรรม {storage.transactionsCount} · หนี้สิน{' '}
                    {storage.liabilitiesCount} · ลงทุน {storage.investmentsCount}{' '}
                    · ออม {storage.savingsGoalsCount} · โน้ต {storage.notesCount}{' '}
                    · Agile {storage.agileWorksCount} งาน · ไฟล์แนบ{' '}
                    {storage.attachmentsCount} ไฟล์ (
                    {formatBytes(storage.attachmentsBytes)})
                  </Text>
                </View>
              )}
            </View>

            {/* Export Section */}
            <Text style={styles.sectionTitle}>
              1. ส่งออกข้อมูล (Export Backup)
            </Text>
            <View style={styles.card}>
              <Text style={styles.cardDesc}>
                สร้างไฟล์สำรอง `.json` ที่มีข้อมูลทั้งหมดในเครื่องนี้ รวมถึงรายรับ-จ่าย หมวดหมู่ หนี้สิน การลงทุน เงินออม กองทุนฉุกเฉิน โน้ต Scrum/Agile การตั้งค่า และรูปภาพ/ไฟล์แนบทุกไฟล์
              </Text>

              <Pressable
                onPress={() => void handleExportBackup(false)}
                disabled={exporting || restoring}
                style={[
                  styles.exportButton,
                  (exporting || restoring) && { opacity: 0.6 },
                ]}
              >
                {exporting ? (
                  <ActivityIndicator color="#052E16" />
                ) : (
                  <Text style={styles.exportButtonText}>
                    ↓ ส่งออกและดาวน์โหลดไฟล์สำรอง (.json)
                  </Text>
                )}
              </Pressable>
            </View>

            {/* Import / Restore Section */}
            <Text style={styles.sectionTitle}>
              2. นำเข้าและกู้คืนข้อมูล (Import / Restore)
            </Text>
            <View style={styles.card}>
              <Text style={styles.cardDesc}>
                ใช้สำหรับนำเข้าไฟล์สำรอง `.json` จากอุปกรณ์เครื่องอื่น หรือกู้คืนข้อมูลที่สำรองไว้ ระบบจะตรวจสอบความสมบูรณ์ของไฟล์และ Checksum ให้ก่อนทุกครั้ง โดยยังไม่แก้ไขข้อมูลเดิมจนกว่าคุณจะกดยืนยัน
              </Text>

              <View style={styles.stepsBox}>
                <Text style={styles.stepsTitle}>
                  วิธีย้ายข้อมูลจากเครื่องที่ 1 → เครื่องที่ 2
                </Text>
                <Text style={styles.stepItem}>
                  1. กด “ส่งออกและดาวน์โหลดไฟล์สำรอง (.json)” ที่เครื่องเดิม
                </Text>
                <Text style={styles.stepItem}>
                  2. ส่งไฟล์ `.json` ไปยังเครื่องใหม่ (เช่น AirDrop, Line Keep, สาย USB หรือไฟล์ส่วนตัว)
                </Text>
                <Text style={styles.stepItem}>
                  3. เปิดหน้านี้บนเครื่องใหม่แล้วกด “เลือกไฟล์สำรองข้อมูล (.json)” เพื่อนำเข้า
                </Text>
              </View>

              <Pressable
                onPress={handleSelectImportFile}
                disabled={validating || restoring || exporting}
                style={[
                  styles.importButton,
                  (validating || restoring || exporting) && { opacity: 0.6 },
                ]}
              >
                {validating ? (
                  <ActivityIndicator color="#082F49" />
                ) : (
                  <Text style={styles.importButtonText}>
                    ↑ เลือกไฟล์สำรองข้อมูล (.json) เพื่อนำเข้า
                  </Text>
                )}
              </Pressable>
            </View>

            {/* Data & Security Audit Section */}
            <Text style={styles.sectionTitle}>
              3. ตรวจสอบสุขภาพข้อมูลในเครื่อง (Data Audit)
            </Text>
            <View style={styles.card}>
              <Text style={styles.cardDesc}>
                ตรวจสอบความสัมพันธ์ข้ามตารางใน IndexedDB, ความถูกต้องของจำนวนเงิน (Satang) และค้นหาไฟล์แนบตกค้างที่ไม่มีรายการแม่ (ออฟไลน์ 100%)
              </Text>

              {auditReport && (
                <View
                  style={[
                    styles.auditStatusBox,
                    auditReport.healthy
                      ? styles.auditStatusHealthy
                      : styles.auditStatusWarning,
                  ]}
                >
                  <Text
                    style={[
                      styles.auditStatusTitle,
                      {
                        color: auditReport.healthy
                          ? COLORS.green
                          : COLORS.amber,
                      },
                    ]}
                  >
                    {auditReport.healthy
                      ? '✓ ข้อมูลทั้งหมดสมบูรณ์ดี ไม่พบข้อมูลหรือไฟล์แนบตกค้าง'
                      : `พบรายการที่ควรตรวจสอบ ${auditReport.issues.length} หัวข้อ`}
                  </Text>
                  <Text style={styles.auditMetaText}>
                    ตรวจแล้ว {auditReport.totalRecordsChecked} รายการ จาก{' '}
                    {auditReport.totalStoresChecked} ตาราง · ล่าสุด{' '}
                    {formatDateTime(auditReport.checkedAt)}
                  </Text>

                  {auditReport.issues.map((issue) => (
                    <View key={issue.id} style={styles.auditIssueRow}>
                      <Text
                        style={[
                          styles.auditIssueTitle,
                          issue.severity === 'error' && { color: COLORS.red },
                        ]}
                      >
                        • {issue.title}
                      </Text>
                      <Text style={styles.auditIssueDetail}>
                        {issue.detail}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              <View style={styles.auditActionsRow}>
                <Pressable
                  onPress={() => void handleRunAudit()}
                  disabled={auditing || cleaning || restoring}
                  style={[
                    styles.auditButton,
                    (auditing || cleaning || restoring) && { opacity: 0.6 },
                  ]}
                >
                  {auditing ? (
                    <ActivityIndicator color={COLORS.text} />
                  ) : (
                    <Text style={styles.auditButtonText}>
                      ตรวจสอบสุขภาพข้อมูลอีกครั้ง
                    </Text>
                  )}
                </Pressable>

                {auditReport && auditReport.cleanableCount > 0 && (
                  <Pressable
                    onPress={() => setCleanupModalVisible(true)}
                    disabled={auditing || cleaning || restoring}
                    style={[
                      styles.cleanupButton,
                      (auditing || cleaning || restoring) && { opacity: 0.6 },
                    ]}
                  >
                    <Text style={styles.cleanupButtonText}>
                      เก็บกวาดไฟล์ตกค้าง ({auditReport.cleanableCount})
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>

            <Text style={styles.footerNote}>
              ข้อมูลทั้งหมดประมวลผลบนอุปกรณ์ของคุณเท่านั้น ไม่มีการอัปโหลดขึ้นเซิร์ฟเวอร์และไม่มีค่าใช้จ่าย 100%
            </Text>
          </>
        )}
      </ScrollView>

      {/* Validation Error Modal */}
      <Modal
        visible={errorModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setErrorModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: COLORS.red }]}>
                ไม่สามารถนำเข้าไฟล์ได้
              </Text>
              <Pressable onPress={() => setErrorModalVisible(false)}>
                <Text style={styles.closeButton}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.fileLabel}>ไฟล์: {selectedFileName}</Text>

            <View style={styles.errorListBox}>
              {validationErrors.map((msg, idx) => (
                <Text key={idx} style={styles.errorItemText}>
                  • {msg}
                </Text>
              ))}
            </View>

            <Text style={styles.safeGuaranteeText}>
              ✓ ข้อมูลเดิมในเครื่องของคุณยังคงอยู่ครบและไม่ได้รับผลกระทบใด ๆ
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setErrorModalVisible(false)}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ปิด</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Pre-Restore Preview & Confirmation Modal */}
      <Modal
        visible={restoreModalVisible && preparedRestore !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!restoring) setRestoreModalVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>ตรวจสอบข้อมูลก่อนกู้คืน</Text>
                <Pressable
                  onPress={() => setRestoreModalVisible(false)}
                  disabled={restoring}
                >
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              {preparedRestore && (
                <>
                  <View style={styles.verifiedBadge}>
                    <Text style={styles.verifiedBadgeText}>
                      ✓ ไฟล์สำรองผ่านการตรวจสอบความถูกต้องแล้ว (DB v
                      {preparedRestore.databaseVersion})
                    </Text>
                  </View>

                  <Text style={styles.fileLabel}>ไฟล์: {selectedFileName}</Text>
                  <Text style={styles.fileSubLabel}>
                    สำรองเมื่อ: {formatDateTime(preparedRestore.exportedAt)}
                  </Text>

                  <View style={styles.previewGrid}>
                    <View style={styles.previewStat}>
                      <Text style={styles.previewStatLabel}>รายรับ-จ่าย</Text>
                      <Text style={styles.previewStatValue}>
                        {preparedRestore.summary.transactions} รายการ
                      </Text>
                    </View>

                    <View style={styles.previewStat}>
                      <Text style={styles.previewStatLabel}>หนี้สิน / ชำระ</Text>
                      <Text style={styles.previewStatValue}>
                        {preparedRestore.summary.liabilities} /{' '}
                        {preparedRestore.summary.liabilityPayments}
                      </Text>
                    </View>

                    <View style={styles.previewStat}>
                      <Text style={styles.previewStatLabel}>การลงทุน</Text>
                      <Text style={styles.previewStatValue}>
                        {preparedRestore.summary.investments} รายการ
                      </Text>
                    </View>

                    <View style={styles.previewStat}>
                      <Text style={styles.previewStatLabel}>ออม / ฉุกเฉิน</Text>
                      <Text style={styles.previewStatValue}>
                        {preparedRestore.summary.savingsGoals} /{' '}
                        {preparedRestore.summary.emergencyFundTransactions}
                      </Text>
                    </View>

                    <View style={styles.previewStat}>
                      <Text style={styles.previewStatLabel}>โน้ตส่วนตัว</Text>
                      <Text style={styles.previewStatValue}>
                        {preparedRestore.summary.notes} โน้ต
                      </Text>
                    </View>

                    <View style={styles.previewStat}>
                      <Text style={styles.previewStatLabel}>Scrum / Agile</Text>
                      <Text style={styles.previewStatValue}>
                        {preparedRestore.summary.agileWorks} งาน ·{' '}
                        {preparedRestore.summary.agileSprints} Sprint
                      </Text>
                    </View>

                    <View style={styles.previewStat}>
                      <Text style={styles.previewStatLabel}>ไฟล์แนบ / รูป</Text>
                      <Text style={styles.previewStatValue}>
                        {preparedRestore.summary.attachments} ไฟล์ (
                        {formatBytes(preparedRestore.summary.attachmentsBytes)})
                      </Text>
                    </View>

                    <View style={styles.previewStat}>
                      <Text style={styles.previewStatLabel}>ข้อมูลรวมทั้งหมด</Text>
                      <Text style={styles.previewStatValue}>
                        {preparedRestore.summary.totalRecords} รายการ
                      </Text>
                    </View>
                  </View>

                  {validationWarnings.length > 0 && (
                    <View style={styles.warningBox}>
                      {validationWarnings.map((warn, idx) => (
                        <Text key={idx} style={styles.warningText}>
                          • {warn}
                        </Text>
                      ))}
                    </View>
                  )}

                  <View style={styles.dangerBox}>
                    <Text style={styles.dangerTitle}>
                      คำเตือนก่อนกดยืนยัน
                    </Text>
                    <Text style={styles.dangerText}>
                      การกู้คืนจะแทนที่ข้อมูลทั้งหมดในอุปกรณ์เครื่องนี้ด้วยข้อมูลจากไฟล์สำรอง (ทำงานแบบ Atomic หากเกิดข้อผิดพลาดข้อมูลเดิมจะไม่หาย)
                    </Text>

                    <Pressable
                      onPress={() => void handleExportBackup(true)}
                      disabled={exporting || restoring}
                      style={styles.safetyBackupButton}
                    >
                      <Text style={styles.safetyBackupButtonText}>
                        {exporting
                          ? 'กำลังสำรองข้อมูลเครื่องนี้...'
                          : '↓ สำรองข้อมูลเครื่องนี้เก็บไว้ก่อน (แนะนำ)'}
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.modalActions}>
                    <Pressable
                      onPress={() => setRestoreModalVisible(false)}
                      disabled={restoring}
                      style={styles.cancelButton}
                    >
                      <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => void handleConfirmRestore()}
                      disabled={restoring}
                      style={styles.confirmRestoreButton}
                    >
                      {restoring ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.confirmRestoreText}>
                          ยืนยันนำเข้าและกู้คืน
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
      {/* Safe Orphan Cleanup Confirmation Modal */}
      <Modal
        visible={cleanupModalVisible && auditReport !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!cleaning) setCleanupModalVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>ยืนยันเก็บกวาดข้อมูลตกค้าง</Text>
              <Pressable
                onPress={() => setCleanupModalVisible(false)}
                disabled={cleaning}
              >
                <Text style={styles.closeButton}>✕</Text>
              </Pressable>
            </View>

            {auditReport && (
              <>
                <Text style={styles.cardDesc}>
                  ระบบจะดำเนินการเฉพาะข้อมูลตกค้างต่อไปนี้แบบ Atomic โดยไม่ลบรายการธุรกรรม หนี้สิน การลงทุน เงินออม โน้ต หรือ Agile ของคุณ:
                </Text>

                <View style={styles.stepsBox}>
                  <Text style={styles.stepItem}>
                    • ลบไฟล์แนบตกค้างที่ไม่มีเจ้าของ:{' '}
                    {auditReport.orphanAttachmentIds.length} ไฟล์ (
                    {formatBytes(auditReport.orphanAttachmentBytes)})
                  </Text>
                  <Text style={styles.stepItem}>
                    • ลบรายการรูปหลักฐานชำระหนี้ที่ขาดการเชื่อมต่อ:{' '}
                    {auditReport.orphanPaymentImageIds.length} รายการ
                  </Text>
                  <Text style={styles.stepItem}>
                    • ซ่อมลิงก์หมวดหมู่/ไฟล์อ้างอิงที่ถูกลบให้เป็นค่าว่าง:{' '}
                    {auditReport.danglingReferenceCount} จุด
                  </Text>
                </View>

                <View style={styles.modalActions}>
                  <Pressable
                    onPress={() => setCleanupModalVisible(false)}
                    disabled={cleaning}
                    style={styles.cancelButton}
                  >
                    <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void handleConfirmCleanup()}
                    disabled={cleaning}
                    style={styles.confirmCleanupButton}
                  >
                    {cleaning ? (
                      <ActivityIndicator color="#052E16" />
                    ) : (
                      <Text style={styles.confirmCleanupText}>
                        ยืนยันเก็บกวาด
                      </Text>
                    )}
                  </Pressable>
                </View>
              </>
            )}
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
  topNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
    lineHeight: 20,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#061B14',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 16,
  },
  successBannerText: {
    color: '#D1FAE5',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
    lineHeight: 19,
  },
  dismissSuccessText: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: '700',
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
    lineHeight: 19,
  },
  dismissErrorText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '700',
  },
  reminderBanner: {
    backgroundColor: '#451A03',
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  reminderTitle: {
    color: COLORS.amber,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 4,
  },
  reminderText: {
    color: '#FDE68A',
    fontSize: 12,
    lineHeight: 18,
  },
  loader: {
    marginTop: 48,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
    marginTop: 22,
    marginBottom: 10,
  },
  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    padding: 20,
  },
  cardHeading: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 12,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  metaLabel: {
    color: COLORS.muted,
    fontSize: 13,
  },
  metaValue: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  miniSummaryRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  miniSummaryText: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
  },
  cardDesc: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 16,
  },
  exportButton: {
    backgroundColor: COLORS.gold,
    borderRadius: 999,
    paddingVertical: 13,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportButtonText: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '700',
  },
  stepsBox: {
    backgroundColor: COLORS.cardAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    gap: 6,
  },
  stepsTitle: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
  },
  stepItem: {
    color: COLORS.text,
    fontSize: 12,
    lineHeight: 19,
  },
  importButton: {
    backgroundColor: COLORS.cardAlt,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.38)',
    borderRadius: 999,
    paddingVertical: 13,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  importButtonText: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '700',
  },
  auditStatusBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
    gap: 6,
  },
  auditStatusHealthy: {
    backgroundColor: '#061B14',
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  auditStatusWarning: {
    backgroundColor: '#1E1406',
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  auditStatusTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  auditMetaText: {
    color: COLORS.muted,
    fontSize: 11,
  },
  auditIssueRow: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  auditIssueTitle: {
    color: '#FDE68A',
    fontSize: 12,
    fontWeight: '700',
  },
  auditIssueDetail: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 2,
    lineHeight: 16,
  },
  auditActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  auditButton: {
    flexGrow: 1,
    backgroundColor: COLORS.cardAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  auditButtonText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  cleanupButton: {
    flexGrow: 1,
    backgroundColor: COLORS.amber,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cleanupButtonText: {
    color: '#451A03',
    fontSize: 13,
    fontWeight: '800',
  },
  confirmCleanupButton: {
    backgroundColor: COLORS.green,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCleanupText: {
    color: '#052E16',
    fontWeight: '800',
  },
  footerNote: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 26,
    lineHeight: 18,
  },
  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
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
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
    flex: 1,
  },
  closeButton: {
    color: COLORS.muted,
    fontSize: 18,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  verifiedBadge: {
    backgroundColor: '#064E3B',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  verifiedBadgeText: {
    color: '#D1FAE5',
    fontSize: 12,
    fontWeight: '700',
  },
  fileLabel: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  fileSubLabel: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 3,
    marginBottom: 14,
  },
  previewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  previewStat: {
    flexGrow: 1,
    flexBasis: 145,
    backgroundColor: COLORS.cardAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 10,
  },
  previewStatLabel: {
    color: COLORS.muted,
    fontSize: 11,
    marginBottom: 3,
  },
  previewStatValue: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  errorListBox: {
    backgroundColor: '#3B1520',
    borderWidth: 1,
    borderColor: '#7F1D1D',
    borderRadius: 12,
    padding: 14,
    marginTop: 12,
    marginBottom: 12,
    gap: 6,
  },
  errorItemText: {
    color: '#FECACA',
    fontSize: 13,
    lineHeight: 19,
  },
  safeGuaranteeText: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: '600',
  },
  warningBox: {
    backgroundColor: '#451A03',
    borderWidth: 1,
    borderColor: '#B45309',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    gap: 4,
  },
  warningText: {
    color: '#FDE68A',
    fontSize: 12,
    lineHeight: 18,
  },
  dangerBox: {
    backgroundColor: '#2A121C',
    borderWidth: 1,
    borderColor: '#7F1D1D',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  dangerTitle: {
    color: COLORS.red,
    fontSize: 13,
    fontWeight: '800',
  },
  dangerText: {
    color: '#FECACA',
    fontSize: 12,
    lineHeight: 18,
  },
  safetyBackupButton: {
    marginTop: 4,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.green,
    borderRadius: 9,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  safetyBackupButtonText: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 20,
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
  confirmRestoreButton: {
    backgroundColor: '#BE123C',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmRestoreText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});

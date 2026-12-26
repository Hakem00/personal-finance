import React, { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  DEFAULT_APP_SETTINGS,
  getAppSettings,
  getStorageOverview,
  resetAppSettings,
  updateAppSettings,
  type AppSettings,
  type BackupReminderDays,
  type CurrencySymbol,
  type DefaultTransactionType,
  type StorageOverview,
} from '../../src/services/settings';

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

const CURRENCY_OPTIONS: Array<{ symbol: CurrencySymbol; label: string }> = [
  { symbol: '฿', label: '฿ บาท (THB)' },
  { symbol: '$', label: '$ ดอลลาร์ (USD)' },
  { symbol: '€', label: '€ ยูโร (EUR)' },
  { symbol: '¥', label: '¥ เยน (JPY)' },
];

const REMINDER_OPTIONS: Array<{ days: BackupReminderDays; label: string }> = [
  { days: 0, label: 'ปิด' },
  { days: 7, label: 'ทุก 7 วัน' },
  { days: 14, label: 'ทุก 14 วัน' },
  { days: 30, label: 'ทุก 30 วัน' },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function SettingsScreen() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [profileNameInput, setProfileNameInput] = useState(
    DEFAULT_APP_SETTINGS.profileName,
  );
  const [storage, setStorage] = useState<StorageOverview | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetModalVisible, setResetModalVisible] = useState(false);

  const hasLoadedOnceRef = useRef(false);

  const loadData = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }

    setError(null);

    try {
      const [loadedSettings, loadedStorage] = await Promise.all([
        getAppSettings(),
        getStorageOverview(),
      ]);

      setSettings(loadedSettings);
      setProfileNameInput(loadedSettings.profileName);
      setStorage(loadedStorage);
      hasLoadedOnceRef.current = true;
    } catch (err) {
      console.error('Load settings error:', err);
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดการตั้งค่าได้',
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
    router.navigate('/' as never);
  }

  async function applySettingUpdate(
    updates: Partial<AppSettings>,
    message = 'บันทึกการตั้งค่าแล้ว',
  ) {
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      const updated = await updateAppSettings(updates);
      setSettings(updated);
      setProfileNameInput(updated.profileName);
      setStatusMessage(message);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกการตั้งค่าได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveProfileName() {
    const clean = profileNameInput.trim() || DEFAULT_APP_SETTINGS.profileName;
    await applySettingUpdate({ profileName: clean }, 'บันทึกชื่อสมุดบัญชีแล้ว');
  }

  async function handleConfirmReset() {
    if (resetting) return;
    setResetting(true);
    setError(null);

    try {
      const defaults = await resetAppSettings();
      setSettings(defaults);
      setProfileNameInput(defaults.profileName);
      setResetModalVisible(false);
      setStatusMessage('รีเซ็ตการตั้งค่าเป็นค่าเริ่มต้นแล้ว');
    } catch (err) {
      setResetModalVisible(false);
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถรีเซ็ตการตั้งค่าได้',
      );
    } finally {
      setResetting(false);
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
        <View style={styles.topNavRow}>
          <Pressable onPress={handleBack} style={styles.backButton}>
            <Text style={styles.backText}>‹ กลับไปหน้าภาพรวม</Text>
          </Pressable>
        </View>

        <Text style={styles.eyebrow}>SETTINGS</Text>
        <Text style={styles.title}>ตั้งค่าการใช้งาน</Text>
        <Text style={styles.subtitle}>
          ปรับแต่งการแสดงผล ความเป็นส่วนตัว และตรวจสอบพื้นที่จัดเก็บในอุปกรณ์
        </Text>

        {!!statusMessage && (
          <View style={styles.successBanner}>
            <Text style={styles.successBannerText}>✓ {statusMessage}</Text>
            <Pressable onPress={() => setStatusMessage(null)}>
              <Text style={styles.dismissSuccessText}>ปิด</Text>
            </Pressable>
          </View>
        )}

        {!!error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{error}</Text>
            <Pressable onPress={() => setError(null)}>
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
        ) : (
          <>
            {/* Section 1: Display & Privacy */}
            <Text style={styles.sectionTitle}>การแสดงผลและความเป็นส่วนตัว</Text>
            <View style={styles.card}>
              <Text style={styles.fieldLabel}>ชื่อสมุดบัญชี / ชื่อผู้ใช้</Text>
              <View style={styles.inlineInputRow}>
                <TextInput
                  value={profileNameInput}
                  onChangeText={setProfileNameInput}
                  placeholder="Personal Finance & Life Notes"
                  placeholderTextColor={COLORS.muted}
                  style={[styles.input, { flex: 1 }]}
                />
                <Pressable
                  onPress={() => void handleSaveProfileName()}
                  disabled={saving}
                  style={styles.saveNameButton}
                >
                  <Text style={styles.saveNameButtonText}>บันทึก</Text>
                </Pressable>
              </View>

              <View style={styles.divider} />

              <Text style={styles.fieldLabel}>สัญลักษณ์สกุลเงิน (หน้าภาพรวม)</Text>
              <View style={styles.chipRow}>
                {CURRENCY_OPTIONS.map((opt) => {
                  const active = settings.currencySymbol === opt.symbol;
                  return (
                    <Pressable
                      key={opt.symbol}
                      onPress={() =>
                        void applySettingUpdate({ currencySymbol: opt.symbol })
                      }
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.divider} />

              <View style={styles.toggleRow}>
                <View style={styles.toggleBody}>
                  <Text style={styles.toggleTitle}>แสดงทศนิยม 2 ตำแหน่ง (.00)</Text>
                  <Text style={styles.toggleDesc}>
                    แสดงหน่วยสตางค์บนการ์ดสรุปหน้าภาพรวม (ระบบยังคงคำนวณเป็นสตางค์เต็มเหมือนเดิม)
                  </Text>
                </View>
                <Switch
                  value={settings.showDecimals}
                  onValueChange={(value) =>
                    void applySettingUpdate({ showDecimals: value })
                  }
                  trackColor={{ false: '#27272A', true: 'rgba(52, 211, 153, 0.35)' }}
                  thumbColor={settings.showDecimals ? COLORS.green : '#71717A'}
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.toggleRow}>
                <View style={styles.toggleBody}>
                  <Text style={styles.toggleTitle}>
                    โหมดซ่อนยอดเงิน (Privacy Mode)
                  </Text>
                  <Text style={styles.toggleDesc}>
                    ซ่อนตัวเลขยอดเงินบนหน้าภาพรวมเป็น •••••• เมื่อเปิดใช้งานในที่สาธารณะ
                  </Text>
                </View>
                <Switch
                  value={settings.hideBalances}
                  onValueChange={(value) =>
                    void applySettingUpdate({ hideBalances: value })
                  }
                  trackColor={{ false: '#27272A', true: 'rgba(52, 211, 153, 0.35)' }}
                  thumbColor={settings.hideBalances ? COLORS.green : '#71717A'}
                />
              </View>
            </View>

            {/* Section 2: Daily Usage */}
            <Text style={styles.sectionTitle}>การใช้งานประจำวัน</Text>
            <View style={styles.card}>
              <Text style={styles.fieldLabel}>
                ประเภทรายการเริ่มต้นเมื่อเพิ่มรายรับ-จ่าย
              </Text>
              <View style={styles.chipRow}>
                {(
                  [
                    { value: 'expense', label: 'รายจ่าย (ค่าเริ่มต้น)' },
                    { value: 'income', label: 'รายรับ' },
                  ] as Array<{ value: DefaultTransactionType; label: string }>
                ).map((opt) => {
                  const active = settings.defaultTransactionType === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() =>
                        void applySettingUpdate({
                          defaultTransactionType: opt.value,
                        })
                      }
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.divider} />

              <Text style={styles.fieldLabel}>
                เตือนความจำการสำรองข้อมูล (ใช้ร่วมกับระบบ Backup)
              </Text>
              <View style={styles.chipRow}>
                {REMINDER_OPTIONS.map((opt) => {
                  const active = settings.backupReminderDays === opt.days;
                  return (
                    <Pressable
                      key={opt.days}
                      onPress={() =>
                        void applySettingUpdate({
                          backupReminderDays: opt.days,
                        })
                      }
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Section 3: Backup / Restore */}
            <Text style={styles.sectionTitle}>สำรองและกู้คืนข้อมูล</Text>
            <Pressable
              onPress={() => router.push('/backup' as never)}
              style={({ pressed }) => [
                styles.card,
                pressed && { opacity: 0.75 },
              ]}
            >
              <View style={styles.backupHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.toggleTitle}>
                    Backup / Restore (Export &amp; Import)
                  </Text>
                  <Text style={styles.toggleDesc}>
                    ส่งออกและนำเข้าข้อมูลทั้งหมดเพื่อย้ายข้ามเครื่องโดยตรง ไม่มีคลาวด์และไม่มีค่าใช้จ่าย
                  </Text>
                </View>
                <Text style={styles.menuArrow}>›</Text>
              </View>
            </Pressable>

            {/* Section 4: Local Storage & Device Database */}
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitleInline}>
                ข้อมูลฐานข้อมูลในอุปกรณ์
              </Text>
              <Pressable
                onPress={() => void loadData(true)}
                style={styles.smallRefreshButton}
              >
                <Text style={styles.smallRefreshText}>↻ รีเฟรช</Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              <View style={styles.offlineBadge}>
                <Text style={styles.offlineBadgeText}>
                  Offline-First · จัดเก็บใน IndexedDB บนอุปกรณ์เท่านั้น · ฟรี 100%
                </Text>
              </View>

              {storage && (
                <>
                  <View style={styles.statsGrid}>
                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>รายรับ-จ่าย</Text>
                      <Text style={styles.statValue}>
                        {storage.transactionsCount} รายการ
                      </Text>
                    </View>

                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>หนี้สิน</Text>
                      <Text style={styles.statValue}>
                        {storage.liabilitiesCount} รายการ
                      </Text>
                    </View>

                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>การลงทุน</Text>
                      <Text style={styles.statValue}>
                        {storage.investmentsCount} รายการ
                      </Text>
                    </View>

                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>เป้าหมายออม</Text>
                      <Text style={styles.statValue}>
                        {storage.savingsGoalsCount} เป้าหมาย
                      </Text>
                    </View>

                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>กองทุนฉุกเฉิน</Text>
                      <Text style={styles.statValue}>
                        {storage.emergencyFundTransactionsCount} รายการ
                      </Text>
                    </View>

                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>โน้ตส่วนตัว</Text>
                      <Text style={styles.statValue}>
                        {storage.notesCount} โน้ต
                      </Text>
                    </View>

                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>Scrum / Agile</Text>
                      <Text style={styles.statValue}>
                        {storage.agileWorksCount} งาน ·{' '}
                        {storage.agileSprintsCount} Sprint
                      </Text>
                    </View>

                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>ไฟล์แนบทั้งหมด</Text>
                      <Text style={styles.statValue}>
                        {storage.attachmentsCount} ไฟล์ (
                        {formatBytes(storage.attachmentsBytes)})
                      </Text>
                    </View>
                  </View>

                  {storage.estimatedUsageBytes !== null && (
                    <Text style={styles.quotaText}>
                      พื้นที่ใช้งานโดยประมาณบนเบราว์เซอร์:{' '}
                      {formatBytes(storage.estimatedUsageBytes)}
                      {storage.estimatedQuotaBytes !== null
                        ? ` / ${formatBytes(storage.estimatedQuotaBytes)}`
                        : ''}
                    </Text>
                  )}
                </>
              )}
            </View>

            {/* Section 5: Reset Settings */}
            <View style={styles.resetCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>รีเซ็ตการตั้งค่า</Text>
                <Text style={styles.toggleDesc}>
                  คืนค่าการแสดงผลและค่าเริ่มต้นกลับเป็นค่าเดิม (ไม่ลบข้อมูลการเงิน โน้ต หรือ Sprint ของคุณ)
                </Text>
              </View>
              <Pressable
                onPress={() => setResetModalVisible(true)}
                style={styles.resetButton}
              >
                <Text style={styles.resetButtonText}>รีเซ็ตค่าตั้งค่า</Text>
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>

      {/* Reset Confirm Modal */}
      <Modal
        visible={resetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!resetting) setResetModalVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>ยืนยันการรีเซ็ตการตั้งค่า</Text>
            <Text style={styles.confirmText}>
              ต้องการคืนค่าการตั้งค่าทั้งหมดกลับเป็นค่าเริ่มต้นหรือไม่?
            </Text>
            <Text style={styles.confirmSafeNote}>
              ข้อมูลการเงิน โน้ต Sprint และไฟล์แนบทั้งหมดในอุปกรณ์จะไม่ถูกลบ
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setResetModalVisible(false)}
                disabled={resetting}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleConfirmReset()}
                disabled={resetting}
                style={styles.confirmResetButton}
              >
                {resetting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.confirmResetText}>ยืนยันรีเซ็ต</Text>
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
  },
  dismissErrorText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '700',
  },
  loader: {
    marginTop: 48,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
    marginTop: 18,
    marginBottom: 10,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 10,
  },
  sectionTitleInline: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
  },
  smallRefreshButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  smallRefreshText: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    padding: 20,
  },
  disabledCard: {
    opacity: 0.7,
  },
  fieldLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 9,
  },
  inlineInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: {
    backgroundColor: COLORS.input,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  saveNameButton: {
    backgroundColor: COLORS.gold,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveNameButtonText: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 16,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
    borderColor: 'rgba(212, 175, 55, 0.38)',
  },
  chipText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: COLORS.gold,
    fontWeight: '700',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  toggleBody: {
    flex: 1,
  },
  toggleTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  toggleDesc: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 3,
  },
  backupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  menuArrow: {
    color: COLORS.muted,
    fontSize: 25,
  },
  offlineBadge: {
    backgroundColor: '#34D3991A',
    borderWidth: 1,
    borderColor: '#34D39955',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  offlineBadgeText: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statBox: {
    flexGrow: 1,
    flexBasis: 170,
    backgroundColor: COLORS.cardAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
  },
  statLabel: {
    color: COLORS.muted,
    fontSize: 11,
    marginBottom: 4,
  },
  statValue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  quotaText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 14,
  },
  resetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 14,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    padding: 20,
    marginTop: 18,
  },
  resetButton: {
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    backgroundColor: '#160A0D',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  resetButtonText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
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
    fontSize: 19,
    fontWeight: '800',
  },
  confirmText: {
    color: COLORS.text,
    fontSize: 14,
    lineHeight: 22,
    marginTop: 14,
  },
  confirmSafeNote: {
    color: COLORS.green,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 8,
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
  confirmResetButton: {
    backgroundColor: '#BE123C',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmResetText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});

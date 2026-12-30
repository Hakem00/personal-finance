import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { LUXURY_THEME as T } from '../../src/constants/luxury-theme';
import { usePinGate } from '../../src/components/PinGate';

import {
  getDashboardSummary,
  type DashboardSummary,
} from '../../src/services/dashboard';

import {
  DEFAULT_APP_SETTINGS,
  getAppSettings,
  updateAppSettings,
  type AppSettings,
} from '../../src/services/settings';

const EMPTY_SUMMARY: DashboardSummary = {
  totalIncome: 0,
  totalExpenses: 0,
  netRemaining: 0,
  remainingLiabilities: 0,
  currentInvestmentValue: 0,
  accumulatedSavings: 0,
  emergencyFundBalance: 0,
};

function formatNumberPart(amount: number, settings: AppSettings): string {
  if (settings.hideBalances) {
    return '••••••';
  }

  const digits = settings.showDecimals ? 2 : 0;

  return new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount / 100);
}

function formatMoney(amount: number, settings: AppSettings): string {
  return `${formatNumberPart(amount, settings)} ${settings.currencySymbol}`;
}

function formatTodayThai(): string {
  return new Date().toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

interface CompactSummaryItemProps {
  label: string;
  amount: number;
  dotColor: string;
  settings: AppSettings;
}

function CompactSummaryItem({
  label,
  amount,
  dotColor,
  settings,
}: CompactSummaryItemProps) {
  return (
    <View style={styles.compactItem}>
      <View style={styles.compactLabelRow}>
        <View style={[styles.dot, { backgroundColor: dotColor }]} />
        <Text style={styles.compactLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={styles.compactAmount} numberOfLines={1}>
        {formatMoney(amount, settings)}
      </Text>
    </View>
  );
}

export default function DashboardScreen() {
  const router = useRouter();
  const { pinState, lockNow } = usePinGate();
  const [summary, setSummary] = useState<DashboardSummary>(EMPTY_SUMMARY);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasLoadedOnceRef = useRef(false);
  const todayLabel = useMemo(() => formatTodayThai(), []);

  const loadDashboard = useCallback(
    async (isRefresh = false, silent = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }

      setError(null);

      try {
        const [result, loadedSettings] = await Promise.all([
          getDashboardSummary(),
          getAppSettings(),
        ]);

        setSummary(result);
        setSettings(loadedSettings);
        hasLoadedOnceRef.current = true;
      } catch (err) {
        console.error('Dashboard loading error:', err);
        setError('ไม่สามารถโหลดข้อมูลได้ กรุณาลองอีกครั้ง');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      void loadDashboard(false, hasLoadedOnceRef.current);
    }, [loadDashboard]),
  );

  async function handleToggleHideBalances() {
    const nextHidden = !settings.hideBalances;
    setSettings((prev) => ({ ...prev, hideBalances: nextHidden }));
    try {
      const updated = await updateAppSettings({ hideBalances: nextHidden });
      setSettings(updated);
    } catch {
      setSettings((prev) => ({ ...prev, hideBalances: !nextHidden }));
    }
  }

  // Visual proportions derived purely from existing DashboardSummary values
  const totalCashflow = summary.totalIncome + summary.totalExpenses;
  const incomeRatioPercent =
    totalCashflow > 0
      ? Math.round((summary.totalIncome / totalCashflow) * 100)
      : 0;
  const expenseRatioPercent =
    totalCashflow > 0 ? 100 - incomeRatioPercent : 0;

  const positiveInvestment = Math.max(0, summary.currentInvestmentValue);
  const positiveSavings = Math.max(0, summary.accumulatedSavings);
  const positiveEmergency = Math.max(0, summary.emergencyFundBalance);
  const totalReserves =
    positiveInvestment + positiveSavings + positiveEmergency;

  const investmentShare =
    totalReserves > 0
      ? Math.round((positiveInvestment / totalReserves) * 100)
      : 0;
  const savingsShare =
    totalReserves > 0
      ? Math.round((positiveSavings / totalReserves) * 100)
      : 0;
  const emergencyShare =
    totalReserves > 0
      ? Math.max(0, 100 - investmentShare - savingsShare)
      : 0;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDashboard(true)}
            tintColor={T.gold}
            colors={[T.gold]}
          />
        }
      >
        {/* Calm Top Bar */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.pageTitle}>ภาพรวม</Text>
            <Text style={styles.subtitle}>
              {settings.profileName} · {todayLabel}
            </Text>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => void handleToggleHideBalances()}
              style={({ pressed }) => [
                styles.privacyButton,
                settings.hideBalances && styles.privacyButtonActive,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="ซ่อนหรือแสดงยอดเงิน"
            >
              <Text
                style={[
                  styles.privacyButtonText,
                  settings.hideBalances && styles.privacyButtonTextActive,
                ]}
              >
                {settings.hideBalances ? 'แสดงยอด' : 'ซ่อนยอด'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void loadDashboard(true)}
              style={({ pressed }) => [
                styles.iconCircle,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="รีเฟรชข้อมูล"
            >
              <Text style={styles.iconGlyph}>↻</Text>
            </Pressable>

            {pinState.enabled && (
              <Pressable
                onPress={lockNow}
                style={({ pressed }) => [
                  styles.iconCircle,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="ล็อกแอปทันที"
              >
                <Text style={styles.lockGlyph}>🔒</Text>
              </Pressable>
            )}

            <Pressable
              onPress={() => router.navigate('/settings' as never)}
              style={({ pressed }) => [
                styles.iconCircle,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="ตั้งค่า"
            >
              <Text style={styles.settingsGlyph}>⚙</Text>
            </Pressable>
          </View>
        </View>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={() => void loadDashboard()}>
              <Text style={styles.retryText}>ลองอีกครั้ง</Text>
            </Pressable>
          </View>
        )}

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={T.gold} />
            <Text style={styles.loadingText}>กำลังโหลดข้อมูล...</Text>
          </View>
        ) : (
          <>
            {/* Surface 1: Smooth Net Balance & Cashflow */}
            <View style={styles.heroCard}>
              <View style={styles.heroTopAccent} />

              <View style={styles.heroHeaderRow}>
                <Text style={styles.heroLabel}>เงินคงเหลือสุทธิ</Text>
                <View style={styles.statusInline}>
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor: settings.hideBalances
                          ? T.gold
                          : summary.netRemaining >= 0
                            ? T.positive
                            : T.negative,
                      },
                    ]}
                  />
                  <Text style={styles.statusInlineText}>
                    {settings.hideBalances
                      ? 'ซ่อนยอดอยู่'
                      : summary.netRemaining >= 0
                        ? 'สถานะปกติ'
                        : 'ติดลบ'}
                  </Text>
                </View>
              </View>

              <View style={styles.heroAmountRow}>
                <Text
                  style={[
                    styles.heroAmount,
                    !settings.hideBalances &&
                      summary.netRemaining < 0 && { color: T.negative },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatNumberPart(summary.netRemaining, settings)}
                </Text>
                <Text style={styles.heroCurrency}>
                  {settings.currencySymbol}
                </Text>
              </View>

              {totalCashflow > 0 && (
                <View style={styles.ratioTrack}>
                  <View
                    style={[
                      styles.ratioIncome,
                      { width: `${incomeRatioPercent}%` },
                    ]}
                  />
                  <View
                    style={[
                      styles.ratioExpense,
                      { width: `${expenseRatioPercent}%` },
                    ]}
                  />
                </View>
              )}

              <View style={styles.cashflowSplit}>
                <View style={styles.cashflowCol}>
                  <View style={styles.compactLabelRow}>
                    <View
                      style={[styles.dot, { backgroundColor: T.positive }]}
                    />
                    <Text style={styles.cashflowLabel}>รายรับทั้งหมด</Text>
                  </View>
                  <Text
                    style={[styles.cashflowAmount, { color: T.positive }]}
                    numberOfLines={1}
                  >
                    {formatMoney(summary.totalIncome, settings)}
                  </Text>
                </View>

                <View style={styles.verticalDivider} />

                <View style={styles.cashflowCol}>
                  <View style={styles.compactLabelRow}>
                    <View
                      style={[styles.dot, { backgroundColor: T.negative }]}
                    />
                    <Text style={styles.cashflowLabel}>รายจ่ายทั้งหมด</Text>
                  </View>
                  <Text
                    style={[styles.cashflowAmount, { color: T.negative }]}
                    numberOfLines={1}
                  >
                    {formatMoney(summary.totalExpenses, settings)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Surface 2: Calm, Compact Read-Only Portfolio Summary */}
            <View style={styles.summaryPanel}>
              <View style={styles.panelHeader}>
                <Text style={styles.panelTitle}>พอร์ตสินทรัพย์และภาระหนี้</Text>
                <Text style={styles.panelCaption}>สรุปยอดปัจจุบัน</Text>
              </View>

              <View style={styles.compactGrid}>
                <CompactSummaryItem
                  label="มูลค่าการลงทุน"
                  amount={summary.currentInvestmentValue}
                  dotColor={T.info}
                  settings={settings}
                />
                <CompactSummaryItem
                  label="เงินออมสะสม"
                  amount={summary.accumulatedSavings}
                  dotColor={T.violet}
                  settings={settings}
                />
                <CompactSummaryItem
                  label="กองทุนฉุกเฉิน"
                  amount={summary.emergencyFundBalance}
                  dotColor={T.positive}
                  settings={settings}
                />
                <CompactSummaryItem
                  label="หนี้สินคงเหลือ"
                  amount={summary.remainingLiabilities}
                  dotColor={T.amber}
                  settings={settings}
                />
              </View>

              {totalReserves > 0 && (
                <View style={styles.allocationSection}>
                  <View style={styles.allocationHeader}>
                    <Text style={styles.allocationTitle}>สัดส่วนสินทรัพย์สะสม</Text>
                    <Text style={styles.allocationTotal}>
                      {settings.hideBalances
                        ? '••••••'
                        : formatMoney(totalReserves, settings)}
                    </Text>
                  </View>

                  <View style={styles.allocationBar}>
                    {investmentShare > 0 && (
                      <View
                        style={[
                          styles.allocationSegment,
                          {
                            width: `${investmentShare}%`,
                            backgroundColor: T.info,
                          },
                        ]}
                      />
                    )}
                    {savingsShare > 0 && (
                      <View
                        style={[
                          styles.allocationSegment,
                          {
                            width: `${savingsShare}%`,
                            backgroundColor: T.violet,
                          },
                        ]}
                      />
                    )}
                    {emergencyShare > 0 && (
                      <View
                        style={[
                          styles.allocationSegment,
                          {
                            width: `${emergencyShare}%`,
                            backgroundColor: T.positive,
                          },
                        ]}
                      />
                    )}
                  </View>

                  <View style={styles.allocationLegendRow}>
                    <Text style={styles.allocationLegendText}>
                      ลงทุน {settings.hideBalances ? '••%' : `${investmentShare}%`}
                    </Text>
                    <Text style={styles.allocationLegendDot}>·</Text>
                    <Text style={styles.allocationLegendText}>
                      ออม {settings.hideBalances ? '••%' : `${savingsShare}%`}
                    </Text>
                    <Text style={styles.allocationLegendDot}>·</Text>
                    <Text style={styles.allocationLegendText}>
                      ฉุกเฉิน {settings.hideBalances ? '••%' : `${emergencyShare}%`}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </>
        )}

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            ข้อมูลจัดเก็บภายในอุปกรณ์ของคุณ · Offline Personal Finance
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: T.bg,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: '10%',
    paddingBottom: 48,
  },

  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  headerLeft: {
    flex: 1,
    minWidth: 160,
  },
  pageTitle: {
    color: T.text,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    color: T.textMuted,
    fontSize: 13,
    marginTop: 4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  privacyButton: {
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: '#0E0E12',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyButtonActive: {
    backgroundColor: T.goldSoft,
    borderColor: T.goldBorder,
  },
  privacyButtonText: {
    color: T.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  privacyButtonTextActive: {
    color: T.goldLight,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: '#0E0E12',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGlyph: {
    color: T.textSecondary,
    fontSize: 18,
  },
  settingsGlyph: {
    color: T.textSecondary,
    fontSize: 17,
  },
  lockGlyph: {
    fontSize: 14,
  },
  pressed: {
    opacity: 0.65,
  },

  // Surface 1: Hero Card
  heroCard: {
    backgroundColor: '#0B0B0E',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 24,
    padding: 24,
    overflow: 'hidden',
    marginBottom: 16,
  },
  heroTopAccent: {
    position: 'absolute',
    top: 0,
    left: 28,
    right: 28,
    height: 1,
    backgroundColor: T.gold,
    opacity: 0.35,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  heroLabel: {
    color: T.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  statusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusInlineText: {
    color: T.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  heroAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginTop: 12,
  },
  heroAmount: {
    color: T.text,
    fontSize: 36,
    fontWeight: '600',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  heroCurrency: {
    color: T.textMuted,
    fontSize: 16,
    fontWeight: '500',
  },
  ratioTrack: {
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    flexDirection: 'row',
    overflow: 'hidden',
    marginTop: 18,
    gap: 2,
  },
  ratioIncome: {
    height: '100%',
    backgroundColor: T.positive,
    opacity: 0.85,
    borderRadius: 999,
  },
  ratioExpense: {
    height: '100%',
    backgroundColor: T.negative,
    opacity: 0.85,
    borderRadius: 999,
  },
  cashflowSplit: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
  },
  cashflowCol: {
    flex: 1,
    gap: 6,
  },
  verticalDivider: {
    width: 1,
    height: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginHorizontal: 16,
  },
  cashflowLabel: {
    color: T.textMuted,
    fontSize: 12,
  },
  cashflowAmount: {
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },

  // Surface 2: Compact Read-Only Summary Panel
  summaryPanel: {
    backgroundColor: '#0B0B0E',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 24,
    padding: 22,
  },
  panelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 16,
  },
  panelTitle: {
    color: T.text,
    fontSize: 15,
    fontWeight: '600',
  },
  panelCaption: {
    color: T.textMuted,
    fontSize: 11,
  },
  compactGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  compactItem: {
    flexGrow: 1,
    flexBasis: 150,
    minWidth: 0,
    backgroundColor: '#111115',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 15,
    gap: 8,
  },
  compactLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  compactLabel: {
    color: T.textMuted,
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
  },
  compactAmount: {
    color: T.text,
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },

  // Subtle Asset Allocation inside Summary Panel
  allocationSection: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
  },
  allocationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 10,
  },
  allocationTitle: {
    color: T.textMuted,
    fontSize: 12,
  },
  allocationTotal: {
    color: T.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  allocationBar: {
    height: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    flexDirection: 'row',
    overflow: 'hidden',
    gap: 2,
  },
  allocationSegment: {
    height: '100%',
    borderRadius: 999,
  },
  allocationLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  allocationLegendText: {
    color: T.textMuted,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  allocationLegendDot: {
    color: 'rgba(255, 255, 255, 0.18)',
    fontSize: 11,
  },

  // Loading & Error
  loadingBox: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: T.textMuted,
    fontSize: 13,
  },
  errorBox: {
    backgroundColor: '#160A0D',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    gap: 8,
  },
  errorText: {
    color: T.text,
    fontSize: 13,
  },
  retryText: {
    color: T.goldLight,
    fontSize: 13,
    fontWeight: '600',
  },

  // Footer
  footer: {
    marginTop: 28,
    paddingTop: 12,
  },
  footerText: {
    color: '#52525B',
    fontSize: 11,
    textAlign: 'center',
  },
});

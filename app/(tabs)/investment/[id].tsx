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
  getInvestmentTypeConfig,
  getLendingInterestDisplayInfo,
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

export default function InvestmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const investmentId = Number(id);

  const [investment, setInvestment] = useState<Investment | null>(null);
  const [summary, setSummary] = useState<InvestmentSummary | null>(null);
  const [contributions, setContributions] = useState<InvestmentContribution[]>(
    [],
  );
  const [rounds, setRounds] = useState<InvestmentBusinessRound[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [screenError, setScreenError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [contribModalVisible, setContribModalVisible] = useState(false);
  const [editingContribution, setEditingContribution] =
    useState<InvestmentContribution | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribSaleAmount, setContribSaleAmount] = useState('');
  const [contribOtherExpenses, setContribOtherExpenses] = useState('');
  const [contribDate, setContribDate] = useState(getToday());
  const [contribNote, setContribNote] = useState('');

  const [roundModalVisible, setRoundModalVisible] = useState(false);
  const [editingRound, setEditingRound] =
    useState<InvestmentBusinessRound | null>(null);
  const [roundName, setRoundName] = useState('');
  const [roundDate, setRoundDate] = useState(getToday());
  const [roundCost, setRoundCost] = useState('');
  const [roundRevenue, setRoundRevenue] = useState('');
  const [roundOtherExpenses, setRoundOtherExpenses] = useState('');
  const [roundNote, setRoundNote] = useState('');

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

        setInvestment(record);
        setSummary(summaryData);
        setRounds(roundRecords);
        setContributions([]);
      } else {
        const [summaryData, contributionRecords] = await Promise.all([
          getInvestmentSummary(investmentId),
          getInvestmentContributionHistory(investmentId),
        ]);

        setInvestment(record);
        setSummary(summaryData);
        setContributions(contributionRecords);
        setRounds([]);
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
  }, [investmentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openAddContribution() {
    setEditingContribution(null);
    setContribAmount('');
    setContribSaleAmount('');
    setContribOtherExpenses('');
    setContribDate(getToday());
    setContribNote('');
    setModalError(null);
    setContribModalVisible(true);
  }

  function openEditContribution(item: InvestmentContribution) {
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

    const amountSatang = parsePositiveMoney(contribAmount);
    if (amountSatang === null) {
      setModalError('กรุณากรอกจำนวนเงินให้ถูกต้อง (มากกว่า 0)');
      return;
    }

    let saleAmountSatang: number | null = null;
    if (contribSaleAmount.trim() !== '') {
      const parsedSale = parsePositiveMoney(contribSaleAmount);
      if (parsedSale === null) {
        setModalError('ยอดที่ได้รับคืน/ขายต้องเป็นตัวเลขที่มากกว่า 0');
        return;
      }
      saleAmountSatang = parsedSale;
    }

    const otherExpensesSatang = parseNonNegativeMoney(contribOtherExpenses);
    if (otherExpensesSatang === null) {
      setModalError('ค่าใช้จ่ายอื่นต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    const investedAtIso = validateIsoDateInput(contribDate);
    if (!investedAtIso) {
      setModalError('กรุณาเลือกวันที่ให้ถูกต้อง');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        amount: amountSatang,
        saleAmount: saleAmountSatang,
        otherExpenses: otherExpensesSatang,
        investedAt: investedAtIso,
        note: contribNote.trim() || null,
      };

      if (editingContribution?.id != null) {
        await editInvestmentContribution(editingContribution.id, payload);
      } else {
        await addInvestmentContribution({
          investmentId,
          ...payload,
        });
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
    setModalError(null);
    setRoundModalVisible(true);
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
        await editInvestmentBusinessRound(editingRound.id, payload);
      } else {
        await addInvestmentBusinessRound({
          investmentId,
          ...payload,
        });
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
  const lendingInfo =
    investment.type === 'lending'
      ? getLendingInterestDisplayInfo(
          investment.interestRate,
          investment.interestMethod,
          summary.totalInvested,
        )
      : null;

  if (cfg.showInterest) {
    if (lendingInfo) {
      if (lendingInfo.value) {
        metaEntries.push({
          label: lendingInfo.label,
          value: lendingInfo.value,
        });
      }
    } else if (investment.interestRate !== null) {
      metaEntries.push({
        label: cfg.interestRateLabel,
        value: `${investment.interestRate}%${investment.interestMethod ? ` (${investment.interestMethod})` : ''}`,
      });
    }
  }
  if (cfg.showDueAt && investment.dueAt) {
    metaEntries.push({
      label: cfg.dueAtLabel,
      value: formatDate(investment.dueAt),
    });
  }
  if (investment.details) {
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
        <Pressable onPress={() => router.navigate('/investments' as never)}>
          <Text style={styles.backText}>‹ กลับไปหน้ารายการลงทุน</Text>
        </Pressable>

        <View style={styles.titleRow}>
          <Text style={styles.heading}>{investment.name}</Text>
          <View style={[styles.typeBadge, { borderColor: cfg.color }]}>
            <Text style={[styles.typeBadgeText, { color: cfg.color }]}>
              {cfg.label}
            </Text>
          </View>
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

          <View style={styles.summaryRow}>
            <Text style={styles.muted}>{cfg.expensesLabel}</Text>
            <Text style={styles.amber}>
              ฿{formatMoney(summary.totalExpenses)}
            </Text>
          </View>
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
              <View>
                <Text style={styles.sectionTitle}>
                  {cfg.historySectionTitle}
                </Text>
                <Text style={styles.muted}>{contributions.length} รายการ</Text>
              </View>

              <Pressable
                style={styles.primaryButton}
                onPress={openAddContribution}
              >
                <Text style={styles.primaryButtonText}>
                  {cfg.addRecordButtonLabel}
                </Text>
              </Pressable>
            </View>

            {contributions.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.muted}>{cfg.emptyHistoryText}</Text>
              </View>
            ) : (
              contributions.map((item) => {
                const isClosed = item.saleAmount !== null;
                const itemCurrentValue = isClosed
                  ? item.saleAmount!
                  : item.amount;
                const itemProfit =
                  itemCurrentValue - item.amount - (item.otherExpenses ?? 0);

                return (
                  <View key={item.id} style={styles.recordCard}>
                    <View style={styles.recordTop}>
                      <View style={{ flex: 1 }}>
                        <View style={styles.statusRow}>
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

                    <View style={styles.metricsGrid}>
                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>
                          {cfg.investedLabel}
                        </Text>
                        <Text style={styles.metricValue}>
                          ฿{formatMoney(item.amount)}
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>
                          {cfg.returnedLabel}
                        </Text>
                        <Text
                          style={[
                            styles.metricValue,
                            { color: isClosed ? COLORS.green : COLORS.muted },
                          ]}
                        >
                          {isClosed
                            ? `฿${formatMoney(item.saleAmount!)}`
                            : cfg.unsoldValueLabel}
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>
                          {cfg.expensesLabel}
                        </Text>
                        <Text
                          style={[styles.metricValue, { color: COLORS.amber }]}
                        >
                          ฿{formatMoney(item.otherExpenses)}
                        </Text>
                      </View>

                      {(isClosed || item.otherExpenses > 0) && (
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

                    {!!item.note && (
                      <Text style={styles.recordNote}>{item.note}</Text>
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
                  {editingContribution
                    ? cfg.contributionModalEditTitle
                    : cfg.contributionModalAddTitle}
                </Text>
                <Pressable onPress={closeContribModal} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.label}>{cfg.contributionAmountLabel}</Text>
              <TextInput
                value={contribAmount}
                onChangeText={setContribAmount}
                placeholder="0.00"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              <Text style={styles.label}>{cfg.contributionSaleLabel}</Text>
              <TextInput
                value={contribSaleAmount}
                onChangeText={setContribSaleAmount}
                placeholder={cfg.contributionSalePlaceholder}
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              {lendingInfo &&
                (lendingInfo.mode === 'none' ||
                  (lendingInfo.mode === 'fixed_amount' &&
                    lendingInfo.fixedRepaymentBaht !== null)) && (
                  <View style={styles.repaymentShortcutRow}>
                    {lendingInfo.mode === 'none' &&
                      parsePositiveMoney(contribAmount) !== null && (
                        <Pressable
                          onPress={() => {
                            const p = parsePositiveMoney(contribAmount);
                            if (p !== null) {
                              setContribSaleAmount((p / 100).toFixed(2));
                            }
                          }}
                          style={styles.repaymentShortcutChip}
                        >
                          <Text style={styles.repaymentShortcutText}>
                            ใส่ยอดคืนตามเงินต้น (฿
                            {formatMoney(parsePositiveMoney(contribAmount)!)})
                          </Text>
                        </Pressable>
                      )}

                    {lendingInfo.mode === 'fixed_amount' &&
                      lendingInfo.fixedRepaymentBaht !== null && (
                        <Pressable
                          onPress={() =>
                            setContribSaleAmount(
                              lendingInfo.fixedRepaymentBaht!.toFixed(2),
                            )
                          }
                          style={styles.repaymentShortcutChip}
                        >
                          <Text style={styles.repaymentShortcutText}>
                            ใส่ยอดจ่ายคืนที่กำหนด (฿
                            {lendingInfo.fixedRepaymentBaht.toLocaleString(
                              'th-TH',
                              {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              },
                            )}
                            )
                          </Text>
                        </Pressable>
                      )}
                  </View>
                )}

              <Text style={styles.label}>{cfg.contributionExpensesLabel}</Text>
              <TextInput
                value={contribOtherExpenses}
                onChangeText={setContribOtherExpenses}
                placeholder={cfg.contributionExpensesPlaceholder}
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              {renderDatePicker(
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
                ? `฿${formatMoney(deleteContribTarget.amount)}`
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
});

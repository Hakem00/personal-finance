import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  addTransaction,
  editTransaction,
  getTransactions,
  getTransactionSummary,
  removeTransaction,
  type TransactionSummary,
} from '../../src/services/transactions';

import {
  getTransactionDescriptionsByType,
  type TransactionDescription,
} from '../../src/db/repositories/transaction-descriptions';

import {
  createCategory,
  getAllCategories,
  type Category,
} from '../../src/db/repositories/categories';

import { getRecord, putRecord } from '../../src/db/operations';
import type { AppMetaRecord } from '../../src/db/schema';
import { getAppSettings } from '../../src/services/settings';
import { getLinkedTransactionBadgeInfo } from '../../src/services/transaction-links';

import type {
  Transaction,
  TransactionType,
} from '../../src/db/repositories/transactions';

type FilterType = 'all' | 'income' | 'expense';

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
  gold: '#E8CC6F',
};

const DEFAULT_CATEGORIES: Record<TransactionType, string[]> = {
  income: ['รายได้หลัก', 'งานเสริม', 'อื่นๆ'],
  expense: ['อาหาร', 'จำเป็น', 'ที่พัก', 'น้ำมัน', 'อื่นๆ'],
};

const EMPTY_SUMMARY: TransactionSummary = {
  totalIncome: 0,
  totalExpenses: 0,
  netRemaining: 0,
  incomeCount: 0,
  expenseCount: 0,
  totalCount: 0,
};

function formatMoney(amount: number): string {
  return (
    new Intl.NumberFormat('th-TH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount / 100) + ' ฿'
  );
}

function parseMoney(value: string): number | null {
  const normalized = value.replace(/,/g, '').trim();

  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) {
    return null;
  }

  const amount = Math.round(Number(normalized) * 100);

  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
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

  if (Number.isNaN(date.getTime())) return getToday();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

async function loadCategoriesWithDefaults(): Promise<Category[]> {
  const existing = await getAllCategories();
  const seededMeta = await getRecord<AppMetaRecord>(
    'appMeta',
    'defaultCategoriesSeeded',
  );

  if (!seededMeta) {
    for (const transactionType of ['income', 'expense'] as const) {
      for (const defaultName of DEFAULT_CATEGORIES[transactionType]) {
        const exists = existing.some(
          (cat) =>
            cat.type === transactionType &&
            cat.name.trim().toLocaleLowerCase() ===
              defaultName.toLocaleLowerCase(),
        );

        if (!exists) {
          try {
            await createCategory({
              name: defaultName,
              type: transactionType,
            });
          } catch {
            // Ignore if already created concurrently.
          }
        }
      }
    }

    await putRecord<AppMetaRecord>('appMeta', {
      key: 'defaultCategoriesSeeded',
      value: '1',
      updatedAt: new Date().toISOString(),
    });

    return getAllCategories();
  }

  return existing;
}

function sortCategoriesForType(
  categories: Category[],
  type: TransactionType,
): Category[] {
  const order = DEFAULT_CATEGORIES[type];

  return categories
    .filter((cat) => cat.type === type)
    .sort((a, b) => {
      const idxA = order.findIndex(
        (name) => name.toLocaleLowerCase() === a.name.trim().toLocaleLowerCase(),
      );
      const idxB = order.findIndex(
        (name) => name.toLocaleLowerCase() === b.name.trim().toLocaleLowerCase(),
      );

      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;

      return a.name.localeCompare(b.name, 'th');
    });
}

export default function TransactionsScreen() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [filter, setFilter] = useState<FilterType>('all');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formVisible, setFormVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [defaultTxType, setDefaultTxType] = useState<TransactionType>('expense');

  const [type, setType] = useState<TransactionType>('expense');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);

  const [description, setDescription] = useState('');
  const [descriptions, setDescriptions] = useState<TransactionDescription[]>(
    [],
  );
  const [descriptionId, setDescriptionId] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [occurredAt, setOccurredAt] = useState(getToday());

  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const hasLoadedOnceRef = useRef(false);

  const loadData = useCallback(async (refresh = false, silent = false) => {
    if (refresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }

    setError(null);

    try {
      const [records, totals, loadedCategories, appSettings] =
        await Promise.all([
          getTransactions(),
          getTransactionSummary(),
          loadCategoriesWithDefaults(),
          getAppSettings(),
        ]);

      setTransactions(records);
      setSummary(totals);
      setAllCategories(loadedCategories);
      setDefaultTxType(appSettings.defaultTransactionType);
      hasLoadedOnceRef.current = true;
    } catch (err) {
      console.error('Transaction loading error:', err);
      setError('ไม่สามารถโหลดรายการธุรกรรมได้');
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

  useEffect(() => {
    if (!formVisible) return;

    let active = true;

    Promise.all([
      getTransactionDescriptionsByType(type),
      loadCategoriesWithDefaults(),
    ])
      .then(([descResult, catResult]) => {
        if (!active) return;

        setDescriptions(descResult);
        setAllCategories(catResult);

        setDescriptionId((prevId) => {
          if (
            prevId !== null &&
            !descResult.some((item) => item.id === prevId)
          ) {
            return null;
          }
          return prevId;
        });

        setCategoryId((prevCatId) => {
          if (
            prevCatId !== null &&
            !catResult.some(
              (cat) => cat.id === prevCatId && cat.type === type,
            )
          ) {
            return null;
          }
          return prevCatId;
        });
      })
      .catch((err) => {
        console.error('Form reference loading error:', err);

        if (active) {
          setDescriptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [formVisible, type]);

  const categoriesForCurrentType = useMemo(
    () => sortCategoriesForType(allCategories, type),
    [allCategories, type],
  );

  const selectedCategory = useMemo(
    () =>
      categoriesForCurrentType.find((item) => item.id === categoryId) ?? null,
    [categoriesForCurrentType, categoryId],
  );

  const filteredTransactions = transactions.filter((item) => {
    if (filter === 'all') return true;
    return item.type === filter;
  });

  function resetForm() {
    setDescriptions([]);
    setEditingId(null);
    setType('expense');
    setCategoryId(null);
    setCategoryDropdownOpen(false);
    setDescription('');
    setDescriptionId(null);
    setAmount('');
    setNote('');
    setOccurredAt(getToday());
    setModalError(null);
  }

  function closeForm() {
    if (saving) return;
    setFormVisible(false);
    setCategoryDropdownOpen(false);
    setModalError(null);
  }

  function openCreateForm() {
    resetForm();
    setType(defaultTxType);
    const defaultCat = sortCategoriesForType(allCategories, defaultTxType)[0];
    setCategoryId(defaultCat?.id ?? null);
    setFormVisible(true);
  }

  function openEditForm(item: Transaction) {
    setEditingId(item.id ?? null);
    setType(item.type);
    setCategoryId(item.categoryId);
    setCategoryDropdownOpen(false);
    setDescription(item.description ?? '');
    setDescriptionId(item.descriptionId ?? null);
    setAmount((item.amount / 100).toFixed(2));
    setNote(item.note ?? '');
    setOccurredAt(toDateInput(item.occurredAt));
    setModalError(null);
    setFormVisible(true);
  }

  function handleSelectType(nextType: TransactionType) {
    if (nextType === type) return;

    setType(nextType);
    const defaultCat = sortCategoriesForType(allCategories, nextType)[0];
    setCategoryId(defaultCat?.id ?? null);
    setCategoryDropdownOpen(false);
    setDescription('');
    setDescriptionId(null);
    setModalError(null);
  }

  async function saveTransaction() {
    if (saving) return;

    setModalError(null);

    const amountInSatang = parseMoney(amount);

    if (amountInSatang === null) {
      setModalError('กรุณาระบุจำนวนเงินให้ถูกต้อง (มากกว่า 0)');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredAt)) {
      setModalError('กรุณาเลือกวันที่ให้ถูกต้อง');
      return;
    }

    const date = new Date(`${occurredAt}T12:00:00`);

    if (
      Number.isNaN(date.getTime()) ||
      toDateInput(date.toISOString()) !== occurredAt
    ) {
      setModalError('วันที่ไม่ถูกต้อง กรุณาเลือกใหม่อีกครั้ง');
      return;
    }

    if (
      categoryId !== null &&
      !categoriesForCurrentType.some((item) => item.id === categoryId)
    ) {
      setModalError('กรุณาเลือกหมวดหมู่ที่ตรงกับประเภทรายการ');
      return;
    }

    setSaving(true);

    try {
      const input = {
        type,
        categoryId,
        descriptionId,
        description: description.trim() || null,
        amount: amountInSatang,
        note: note.trim() || null,
        occurredAt: date.toISOString(),
      };

      if (editingId !== null) {
        await editTransaction(editingId, input);
      } else {
        await addTransaction(input);
      }

      setFormVisible(false);
      resetForm();
      await loadData(true);
    } catch (err) {
      console.error('Save transaction error:', err);
      setModalError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกรายการได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (deleteTarget?.id === undefined || deleting) return;

    setDeleting(true);
    setError(null);

    try {
      await removeTransaction(deleteTarget.id);
      setDeleteTarget(null);
      await loadData(true);
    } catch (err) {
      setDeleteTarget(null);
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถลบรายการได้',
      );
    } finally {
      setDeleting(false);
    }
  }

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
        

        <Text style={styles.eyebrow}>PERSONAL FINANCE</Text>
        <Text style={styles.title}>รายรับ - รายจ่าย</Text>
        <Text style={styles.subtitle}>
          ประวัติและภาพรวมธุรกรรมทั้งหมด
        </Text>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>เงินคงเหลือสุทธิ</Text>
          <Text
            style={[
              styles.netAmount,
              {
                color:
                  summary.netRemaining >= 0
                    ? COLORS.green
                    : COLORS.red,
              },
            ]}
          >
            {formatMoney(summary.netRemaining)}
          </Text>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>รายรับ</Text>
              <Text style={[styles.summaryAmount, { color: COLORS.green }]}>
                {formatMoney(summary.totalIncome)}
              </Text>
              <Text style={styles.countText}>
                {summary.incomeCount} รายการ
              </Text>
            </View>

            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>รายจ่าย</Text>
              <Text style={[styles.summaryAmount, { color: COLORS.red }]}>
                {formatMoney(summary.totalExpenses)}
              </Text>
              <Text style={styles.countText}>
                {summary.expenseCount} รายการ
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>รายการธุรกรรม</Text>
          <Text style={styles.totalCount}>
            {filteredTransactions.length} รายการ
          </Text>
        </View>

        <View style={styles.filterRow}>
          {(
            [
              { value: 'all', label: 'ทั้งหมด' },
              { value: 'income', label: 'รายรับ' },
              { value: 'expense', label: 'รายจ่าย' },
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
          <View style={styles.stateBox}>
            <ActivityIndicator size="large" color={COLORS.green} />
            <Text style={styles.stateText}>กำลังโหลดข้อมูล...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={() => void loadData()}>
              <Text style={styles.retryText}>ลองอีกครั้ง</Text>
            </Pressable>
          </View>
        ) : filteredTransactions.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>▤</Text>
            <Text style={styles.emptyTitle}>ยังไม่มีรายการธุรกรรม</Text>
            <Text style={styles.stateText}>
              กดปุ่มเพิ่มรายการเพื่อเริ่มบันทึกข้อมูล
            </Text>
          </View>
        ) : (
          <View style={styles.transactionList}>
            {filteredTransactions.map((item) => {
              const isIncome = item.type === 'income';
              const linkedBadge = getLinkedTransactionBadgeInfo(
                item.sourceType,
              );
              const fallbackSourceRoute =
                item.sourceType === 'liability_payment' ||
                item.sourceType === 'lending_principal'
                  ? '/liabilities'
                  : item.sourceType === 'investment_contribution' ||
                      item.sourceType === 'investment_business_round'
                    ? '/investments'
                    : item.sourceType === 'savings_contribution'
                      ? '/savings'
                      : item.sourceType === 'emergency_fund'
                        ? '/emergency-fund'
                        : null;
              const targetSourceRoute = item.sourceRoute || fallbackSourceRoute;

              const category = allCategories.find(
                (cat) => cat.id === item.categoryId,
              );
              const categoryLabel = category
                ? `${category.icon ? `${category.icon} ` : ''}${category.name}`
                : null;

              return (
                <View key={item.id} style={styles.transactionCard}>
                  <View
                    style={[
                      styles.typeIndicator,
                      {
                        backgroundColor: isIncome
                          ? '#34D39920'
                          : '#FB718520',
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: isIncome ? COLORS.green : COLORS.red,
                        fontSize: 20,
                        fontWeight: '800',
                      }}
                    >
                      {isIncome ? '+' : '−'}
                    </Text>
                  </View>

                  <View style={styles.transactionInfo}>
                    <Text style={styles.transactionTitle}>
                      {item.description ||
                        categoryLabel ||
                        item.note ||
                        (isIncome ? 'รายรับ' : 'รายจ่าย')}
                    </Text>
                    <Text style={styles.transactionDate}>
                      {formatDate(item.occurredAt)}
                      {categoryLabel ? ` · ${categoryLabel}` : ''}
                    </Text>
                    {linkedBadge && (
                      <View
                        style={[
                          styles.linkedBadge,
                          { borderColor: `${linkedBadge.color}55` },
                        ]}
                      >
                        <Text
                          style={[
                            styles.linkedBadgeText,
                            { color: linkedBadge.color },
                          ]}
                        >
                          {linkedBadge.label}
                        </Text>
                      </View>
                    )}
                    {item.note && (item.description || categoryLabel) && (
                      <Text style={styles.transactionNote} numberOfLines={1}>
                        {item.note}
                      </Text>
                    )}
                  </View>

                  <View style={styles.transactionActions}>
                    <Text
                      style={[
                        styles.transactionAmount,
                        {
                          color: isIncome ? COLORS.green : COLORS.red,
                        },
                      ]}
                    >
                      {isIncome ? '+' : '−'}
                      {formatMoney(item.amount)}
                    </Text>

                    {linkedBadge ? (
                      targetSourceRoute ? (
                        <Pressable
                          onPress={() =>
                            router.push(targetSourceRoute as never)
                          }
                          style={styles.openSourceButton}
                        >
                          <Text style={styles.openSourceText}>
                            เปิดต้นทาง ›
                          </Text>
                        </Pressable>
                      ) : null
                    ) : (
                      <View style={styles.actionRow}>
                        <Pressable onPress={() => openEditForm(item)}>
                          <Text style={styles.editAction}>แก้ไข</Text>
                        </Pressable>
                        <Pressable onPress={() => setDeleteTarget(item)}>
                          <Text style={styles.deleteAction}>ลบ</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <Pressable
        style={styles.addButton}
        onPress={openCreateForm}
        accessibilityRole="button"
        accessibilityLabel="เพิ่มรายการธุรกรรม"
      >
        <Text style={styles.addButtonText}>＋</Text>
      </Pressable>

      <Modal
        visible={formVisible}
        transparent
        animationType="fade"
        onRequestClose={closeForm}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editingId !== null ? 'แก้ไขรายการ' : 'เพิ่มรายการใหม่'}
                </Text>

                <Pressable onPress={closeForm} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>ประเภทธุรกรรม</Text>
              <View style={styles.typeRow}>
                <Pressable
                  onPress={() => handleSelectType('income')}
                  style={[
                    styles.typeButton,
                    type === 'income' && styles.incomeButtonActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.typeButtonText,
                      type === 'income' && { color: COLORS.green },
                    ]}
                  >
                    รายรับ
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleSelectType('expense')}
                  style={[
                    styles.typeButton,
                    type === 'expense' && styles.expenseButtonActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.typeButtonText,
                      type === 'expense' && { color: COLORS.red },
                    ]}
                  >
                    รายจ่าย
                  </Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>หมวดหมู่</Text>
              <Pressable
                onPress={() => setCategoryDropdownOpen((prev) => !prev)}
                style={[
                  styles.dropdownTrigger,
                  categoryDropdownOpen && styles.dropdownTriggerOpen,
                ]}
              >
                <Text
                  style={[
                    styles.dropdownTriggerText,
                    !selectedCategory && { color: COLORS.muted },
                  ]}
                >
                  {selectedCategory
                    ? `${selectedCategory.icon ? `${selectedCategory.icon} ` : ''}${selectedCategory.name}`
                    : 'เลือกหมวดหมู่'}
                </Text>
                <Text style={styles.dropdownChevron}>
                  {categoryDropdownOpen ? '▴' : '▾'}
                </Text>
              </Pressable>

              {categoryDropdownOpen && (
                <View style={styles.dropdownMenu}>
                  {categoriesForCurrentType.map((category) => {
                    const active = categoryId === category.id;

                    return (
                      <Pressable
                        key={category.id}
                        onPress={() => {
                          setCategoryId(category.id ?? null);
                          setCategoryDropdownOpen(false);
                        }}
                        style={[
                          styles.dropdownItem,
                          active && styles.dropdownItemActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dropdownItemText,
                            active && styles.dropdownItemTextActive,
                          ]}
                        >
                          {category.icon ? `${category.icon} ` : ''}
                          {category.name}
                        </Text>
                        {active && (
                          <Text style={styles.dropdownCheck}>✓</Text>
                        )}
                      </Pressable>
                    );
                  })}

                  <Pressable
                    onPress={() => {
                      setCategoryId(null);
                      setCategoryDropdownOpen(false);
                    }}
                    style={[
                      styles.dropdownItem,
                      styles.dropdownItemLast,
                      categoryId === null && styles.dropdownItemActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dropdownItemText,
                        categoryId === null && styles.dropdownItemTextActive,
                      ]}
                    >
                      ไม่ระบุหมวดหมู่
                    </Text>
                    {categoryId === null && (
                      <Text style={styles.dropdownCheck}>✓</Text>
                    )}
                  </Pressable>
                </View>
              )}

              <Text style={styles.fieldLabel}>จำนวนเงิน (บาท) *</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                placeholder="0.00"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              <View style={styles.dateLabelRow}>
                <Text style={styles.fieldLabelInline}>วันที่ *</Text>
                <View style={styles.dateShortcutRow}>
                  <Pressable
                    onPress={() => setOccurredAt(getToday())}
                    style={styles.dateShortcutButton}
                  >
                    <Text style={styles.dateShortcutText}>วันนี้</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      setOccurredAt(shiftDateString(getToday(), -1))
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
                    value: occurredAt,
                    onChange: (event: { target: { value: string } }) => {
                      if (event.target.value) {
                        setOccurredAt(event.target.value);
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
                    วันที่ที่เลือก: {formatDate(`${occurredAt}T12:00:00`)}
                  </Text>
                </View>
              ) : (
                <View style={styles.nativeDateRow}>
                  <Pressable
                    onPress={() =>
                      setOccurredAt((prev) => shiftDateString(prev, -1))
                    }
                    style={styles.dateStepButton}
                  >
                    <Text style={styles.dateStepText}>‹</Text>
                  </Pressable>
                  <Text style={styles.nativeDateText}>
                    {formatDate(`${occurredAt}T12:00:00`)}
                  </Text>
                  <Pressable
                    onPress={() =>
                      setOccurredAt((prev) => shiftDateString(prev, 1))
                    }
                    style={styles.dateStepButton}
                  >
                    <Text style={styles.dateStepText}>›</Text>
                  </Pressable>
                </View>
              )}

              <Text style={styles.fieldLabel}>คำอธิบายธุรกรรม</Text>
              {descriptions.length > 0 && (
                <View style={styles.chipList}>
                  {descriptions.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        setDescriptionId(item.id ?? null);
                        setDescription(item.name);
                      }}
                      style={[
                        styles.chipButton,
                        descriptionId === item.id && styles.chipButtonActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          descriptionId === item.id && styles.chipTextActive,
                        ]}
                      >
                        {item.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}

              <TextInput
                value={description}
                onChangeText={(value) => {
                  setDescription(value);
                  setDescriptionId(null);
                }}
                placeholder="พิมพ์คำอธิบายหรือเลือกจากรายการด้านบน (ไม่บังคับ)"
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>หมายเหตุ</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"
                placeholderTextColor={COLORS.muted}
                style={[styles.input, styles.noteInput]}
                multiline
                textAlignVertical="top"
              />

              {!!modalError && (
                <Text style={styles.modalErrorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={closeForm}
                  disabled={saving}
                  style={styles.cancelButton}
                >
                  <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                </Pressable>

                <Pressable
                  onPress={() => void saveTransaction()}
                  disabled={saving}
                  style={[styles.saveButton, saving && { opacity: 0.6 }]}
                >
                  {saving ? (
                    <ActivityIndicator color="#000000" />
                  ) : (
                    <Text style={styles.saveButtonText}>
                      {editingId !== null ? 'บันทึกการแก้ไข' : 'บันทึกรายการ'}
                    </Text>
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
            <Text style={styles.modalTitle}>ยืนยันการลบรายการ</Text>
            <Text style={styles.confirmText}>
              ต้องการลบรายการ{' '}
              {deleteTarget
                ? `${deleteTarget.description || (deleteTarget.type === 'income' ? 'รายรับ' : 'รายจ่าย')} (${formatMoney(deleteTarget.amount)})`
                : ''}{' '}
              ใช่หรือไม่?
            </Text>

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
    maxWidth: 1000,
    alignSelf: 'center',
    padding: 20,
    paddingTop: '10%',
    paddingBottom: 110,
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
  summaryCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 24,
    padding: 22,
  },
  summaryLabel: {
    color: COLORS.muted,
    fontSize: 12,
  },
  netAmount: {
    fontSize: 30,
    fontWeight: '600',
    marginTop: 8,
    fontVariant: ['tabular-nums'],
  },
  summaryDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 18,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 20,
  },
  summaryItem: {
    flex: 1,
    gap: 6,
  },
  summaryAmount: {
    fontSize: 17,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  countText: {
    color: COLORS.muted,
    fontSize: 11,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 30,
    marginBottom: 15,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  totalCount: {
    color: COLORS.muted,
    fontSize: 12,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 16,
  },
  filterButton: {
    paddingHorizontal: 16,
    paddingVertical: 9,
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
  },
  transactionList: {
    gap: 10,
  },
  transactionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 15,
  },
  typeIndicator: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transactionInfo: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  transactionTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  transactionDate: {
    color: COLORS.muted,
    fontSize: 11,
  },
  transactionNote: {
    color: COLORS.muted,
    fontSize: 11,
  },
  linkedBadge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: COLORS.input,
    marginTop: 2,
  },
  linkedBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  openSourceButton: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(232, 204, 111, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 111, 0.35)',
  },
  openSourceText: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '700',
  },
  transactionActions: {
    alignItems: 'flex-end',
    gap: 8,
  },
  transactionAmount: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'right',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  editAction: {
    color: COLORS.blue,
    fontSize: 11,
    fontWeight: '700',
  },
  deleteAction: {
    color: COLORS.red,
    fontSize: 11,
    fontWeight: '700',
  },
  stateBox: {
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  stateText: {
    color: COLORS.muted,
    fontSize: 13,
  },
  errorText: {
    color: COLORS.red,
    fontSize: 13,
  },
  retryText: {
    color: COLORS.green,
    fontWeight: '700',
  },
  emptyBox: {
    minHeight: 200,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 20,
  },
  emptyIcon: {
    color: COLORS.muted,
    fontSize: 32,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
  },
  addButton: {
    position: 'absolute',
    right: 24,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  addButtonText: {
    color: '#000000',
    fontSize: 30,
    fontWeight: '500',
    lineHeight: 34,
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
  confirmText: {
    color: COLORS.text,
    fontSize: 14,
    lineHeight: 22,
    marginTop: 14,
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
    marginBottom: 8,
    marginTop: 16,
  },
  fieldLabelInline: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 14,
  },
  noteInput: {
    minHeight: 80,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typeButton: {
    flex: 1,
    alignItems: 'center',
    padding: 12,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
  },
  incomeButtonActive: {
    borderColor: COLORS.green,
    backgroundColor: '#34D39918',
  },
  expenseButtonActive: {
    borderColor: COLORS.red,
    backgroundColor: '#FB718518',
  },
  typeButtonText: {
    color: COLORS.muted,
    fontWeight: '700',
    fontSize: 14,
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  dropdownTriggerOpen: {
    borderColor: COLORS.green,
  },
  dropdownTriggerText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '600',
  },
  dropdownChevron: {
    color: COLORS.muted,
    fontSize: 14,
  },
  dropdownMenu: {
    marginTop: 6,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  dropdownItemLast: {
    borderBottomWidth: 0,
  },
  dropdownItemActive: {
    backgroundColor: '#34D39918',
  },
  dropdownItemText: {
    color: COLORS.text,
    fontSize: 14,
  },
  dropdownItemTextActive: {
    color: COLORS.green,
    fontWeight: '700',
  },
  dropdownCheck: {
    color: COLORS.green,
    fontSize: 14,
    fontWeight: '800',
  },
  dateLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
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
    gap: 6,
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
  chipList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  chipButton: {
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  chipButtonActive: {
    borderColor: COLORS.green,
    backgroundColor: '#34D39918',
  },
  chipText: {
    color: COLORS.muted,
    fontSize: 12,
  },
  chipTextActive: {
    color: COLORS.green,
    fontWeight: '700',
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
  saveButton: {
    backgroundColor: COLORS.green,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: '#052E24',
    fontSize: 14,
    fontWeight: '800',
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '600',
  },
  deleteConfirmButton: {
    backgroundColor: '#BE123C',
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

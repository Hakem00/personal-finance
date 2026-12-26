import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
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

import {
  getAllCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  type Category,
  type TransactionType,
} from '../../src/db/repositories/categories';

const C = {
  background: '#000000',
  card: '#0B0B0E',
  input: '#111115',
  border: 'rgba(255, 255, 255, 0.07)',
  text: '#F5F5F7',
  muted: '#8E8E98',
  green: '#34D399',
  blue: '#93C5FD',
  red: '#F43F5E',
  gold: '#E8CC6F',
};

type FilterType = 'all' | TransactionType;

export default function CategoriesScreen() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [filter, setFilter] = useState<FilterType>('all');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');

  const [editorVisible, setEditorVisible] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('expense');
  const [icon, setIcon] = useState('');

  const [pendingDelete, setPendingDelete] = useState<Category | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const loadCategories = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError('');

    try {
      setCategories(await getAllCategories());
      hasLoadedOnceRef.current = true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadCategories(hasLoadedOnceRef.current);
    }, [loadCategories]),
  );

  function handleBack() {
    router.navigate('/finance' as never);
  }

  const filtered = categories.filter(
    (item) => filter === 'all' || item.type === filter,
  );

  function closeEditor() {
    if (saving) return;
    setEditorVisible(false);
    setModalError('');
  }

  function openCreate() {
    setEditing(null);
    setName('');
    setType('expense');
    setIcon('');
    setModalError('');
    setEditorVisible(true);
  }

  function openEdit(item: Category) {
    if (item.isSystem === 1) return;

    setEditing(item);
    setName(item.name);
    setType(item.type);
    setIcon(item.icon ?? '');
    setModalError('');
    setEditorVisible(true);
  }

  async function saveCategory() {
    if (saving) return;

    const normalized = name.trim();

    if (!normalized) {
      setModalError('กรุณาระบุชื่อหมวดหมู่');
      return;
    }

    if (normalized.length > 100) {
      setModalError('ชื่อหมวดหมู่ต้องไม่เกิน 100 ตัวอักษร');
      return;
    }

    setSaving(true);
    setModalError('');

    try {
      if (editing?.id !== undefined) {
        await updateCategory(editing.id, {
          name: normalized,
          icon: icon.trim() || null,
        });
      } else {
        await createCategory({
          name: normalized,
          type,
          icon: icon.trim() || null,
        });
      }

      setEditorVisible(false);
      await loadCategories(true);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (pendingDelete?.id === undefined || saving) return;

    setSaving(true);
    setError('');

    try {
      await deleteCategory(pendingDelete.id);
      setPendingDelete(null);
      await loadCategories(true);
    } catch (err) {
      setPendingDelete(null);
      setError(err instanceof Error ? err.message : 'ลบหมวดหมู่ไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={handleBack} style={styles.backButton}>
          <Text style={styles.backText}>‹ กลับไปหน้าการเงิน</Text>
        </Pressable>

        <Text style={styles.eyebrow}>PERSONAL FINANCE</Text>
        <Text style={styles.title}>หมวดหมู่ธุรกรรม</Text>
        <Text style={styles.subtitle}>จัดการหมวดหมู่รายรับและรายจ่าย</Text>

        <View style={styles.filterRow}>
          {(
            [
              ['all', 'ทั้งหมด'],
              ['income', 'รายรับ'],
              ['expense', 'รายจ่าย'],
            ] as const
          ).map(([value, label]) => (
            <Pressable
              key={value}
              onPress={() => setFilter(value)}
              style={[
                styles.filterButton,
                filter === value && styles.filterActive,
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  filter === value && styles.filterTextActive,
                ]}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>

        {error !== '' && <Text style={styles.errorText}>{error}</Text>}

        {loading ? (
          <ActivityIndicator color={C.green} size="large" />
        ) : filtered.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.muted}>ยังไม่มีหมวดหมู่</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filtered.map((item) => (
              <View key={item.id} style={styles.categoryCard}>
                <View style={styles.categoryInfo}>
                  <Text style={styles.categoryName}>
                    {item.icon ? `${item.icon} ` : ''}
                    {item.name}
                  </Text>
                  <Text style={styles.categoryMeta}>
                    {item.type === 'income' ? 'รายรับ' : 'รายจ่าย'}
                    {item.isSystem === 1 ? ' · หมวดหมู่ระบบ' : ''}
                  </Text>
                </View>

                {item.isSystem !== 1 && (
                  <View style={styles.actions}>
                    <Pressable
                      onPress={() => openEdit(item)}
                      style={styles.smallActionButton}
                    >
                      <Text style={styles.editText}>แก้ไข</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setPendingDelete(item)}
                      style={styles.smallActionButton}
                    >
                      <Text style={styles.deleteText}>ลบ</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <Pressable
        style={styles.addButton}
        onPress={openCreate}
        accessibilityRole="button"
        accessibilityLabel="เพิ่มหมวดหมู่"
      >
        <Text style={styles.addButtonText}>＋</Text>
      </Pressable>

      {/* Add / Edit Popup Modal */}
      <Modal
        visible={editorVisible}
        transparent
        animationType="fade"
        onRequestClose={closeEditor}
      >
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editing ? 'แก้ไขหมวดหมู่' : 'เพิ่มหมวดหมู่'}
                </Text>
                <Pressable onPress={closeEditor} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              {!editing && (
                <>
                  <Text style={styles.label}>ประเภท</Text>
                  <View style={styles.typeRow}>
                    <Pressable
                      onPress={() => setType('income')}
                      style={[
                        styles.typeButton,
                        type === 'income' && styles.incomeActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.fieldText,
                          type === 'income' && { color: C.green },
                        ]}
                      >
                        รายรับ
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setType('expense')}
                      style={[
                        styles.typeButton,
                        type === 'expense' && styles.expenseActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.fieldText,
                          type === 'expense' && { color: C.red },
                        ]}
                      >
                        รายจ่าย
                      </Text>
                    </Pressable>
                  </View>
                </>
              )}

              <Text style={styles.label}>ชื่อหมวดหมู่ *</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="ระบุชื่อหมวดหมู่"
                placeholderTextColor={C.muted}
                maxLength={100}
                style={styles.input}
              />

              <Text style={styles.label}>สัญลักษณ์ (ไม่บังคับ)</Text>
              <TextInput
                value={icon}
                onChangeText={setIcon}
                placeholder="เช่น 🍔 🚗 💰"
                placeholderTextColor={C.muted}
                style={styles.input}
              />

              {modalError !== '' && (
                <Text style={styles.errorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={closeEditor}
                  disabled={saving}
                  style={styles.cancelButton}
                >
                  <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                </Pressable>

                <Pressable
                  onPress={() => void saveCategory()}
                  disabled={saving}
                  style={styles.saveButton}
                >
                  {saving ? (
                    <ActivityIndicator color="#052E16" />
                  ) : (
                    <Text style={styles.saveText}>บันทึก</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        visible={pendingDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saving) setPendingDelete(null);
        }}
      >
        <View style={styles.overlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>ยืนยันการลบ</Text>
            <Text style={styles.confirmText}>
              ต้องการลบหมวดหมู่ "{pendingDelete?.name}" ใช่หรือไม่?
            </Text>
            <Text style={styles.confirmHint}>
              รายการธุรกรรมเดิมจะยังคงอยู่ แต่จะไม่ผูกกับหมวดหมู่นี้
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setPendingDelete(null)}
                disabled={saving}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                onPress={() => void confirmDelete()}
                disabled={saving}
                style={styles.deleteConfirmButton}
              >
                {saving ? (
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
  container: { flex: 1, backgroundColor: C.background },
  content: {
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 26,
    paddingBottom: 110,
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    marginBottom: 14,
  },
  backText: {
    color: C.gold,
    fontSize: 13,
    fontWeight: '600',
  },
  eyebrow: {
    color: C.gold,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.2,
    marginBottom: 6,
  },
  title: { color: C.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.4 },
  subtitle: { color: C.muted, fontSize: 13, marginTop: 5, marginBottom: 22 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 18 },
  filterButton: {
    backgroundColor: C.card,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  filterActive: {
    borderColor: 'rgba(212, 175, 55, 0.38)',
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
  },
  filterText: { color: C.muted, fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: C.gold, fontWeight: '700' },
  list: { gap: 10 },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.card,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  categoryInfo: { flex: 1 },
  categoryName: { color: C.text, fontSize: 15, fontWeight: '600' },
  categoryMeta: { color: C.muted, fontSize: 11, marginTop: 5 },
  actions: { flexDirection: 'row', gap: 8 },
  smallActionButton: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: C.input,
    borderWidth: 1,
    borderColor: C.border,
  },
  editText: { color: C.gold, fontSize: 12, fontWeight: '600' },
  deleteText: { color: C.red, fontSize: 12, fontWeight: '600' },
  empty: {
    backgroundColor: C.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
    padding: 32,
    alignItems: 'center',
  },
  muted: { color: C.muted, fontSize: 13 },
  errorText: { color: C.red, fontSize: 12, marginTop: 12 },
  addButton: {
    position: 'absolute',
    right: 24,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.gold,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  addButtonText: { color: '#000000', fontSize: 30, lineHeight: 34 },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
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
  modalTitle: { color: C.text, fontSize: 18, fontWeight: '700' },
  closeButton: {
    color: C.muted,
    fontSize: 18,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  label: {
    color: C.muted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 14,
  },
  input: {
    backgroundColor: C.input,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: C.text,
    fontSize: 14,
  },
  typeRow: { flexDirection: 'row', gap: 10 },
  typeButton: {
    flex: 1,
    backgroundColor: C.input,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  incomeActive: { borderColor: C.green, backgroundColor: 'rgba(52, 211, 153, 0.12)' },
  expenseActive: { borderColor: C.red, backgroundColor: 'rgba(244, 63, 94, 0.12)' },
  fieldText: { color: C.muted, fontWeight: '600', fontSize: 13 },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 22,
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: { color: C.text, fontWeight: '600' },
  saveButton: {
    backgroundColor: C.gold,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { color: '#000000', fontWeight: '700' },
  deleteConfirmButton: {
    backgroundColor: '#BE123C',
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmText: { color: '#FFFFFF', fontWeight: '700' },
  confirmText: { color: C.text, fontSize: 14, marginTop: 14, lineHeight: 22 },
  confirmHint: { color: C.muted, fontSize: 12, marginTop: 8, lineHeight: 19 },
});

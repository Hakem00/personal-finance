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
  getAllTransactionDescriptions,
  createTransactionDescription,
  updateTransactionDescription,
  deleteTransactionDescription,
  type TransactionDescription,
  type TransactionDescriptionType,
} from '../../src/db/repositories/transaction-descriptions';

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

type FilterType = 'all' | TransactionDescriptionType;

export default function TransactionDescriptionsScreen() {
  const [items, setItems] = useState<TransactionDescription[]>([]);
  const [filter, setFilter] = useState<FilterType>('all');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');

  const [editorVisible, setEditorVisible] = useState(false);
  const [editing, setEditing] = useState<TransactionDescription | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionDescriptionType>('expense');

  const [pendingDelete, setPendingDelete] =
    useState<TransactionDescription | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError('');

    try {
      setItems(await getAllTransactionDescriptions());
      hasLoadedOnceRef.current = true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่สำเร็จ');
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

  const filteredItems = items.filter(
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
    setModalError('');
    setEditorVisible(true);
  }

  function openEdit(item: TransactionDescription) {
    if (item.isSystem === 1) return;

    setEditing(item);
    setName(item.name);
    setType(item.type);
    setModalError('');
    setEditorVisible(true);
  }

  async function saveItem() {
    if (saving) return;

    if (!name.trim()) {
      setModalError('กรุณาระบุคำอธิบาย');
      return;
    }

    if (name.trim().length > 100) {
      setModalError('คำอธิบายต้องไม่เกิน 100 ตัวอักษร');
      return;
    }

    setSaving(true);
    setModalError('');

    try {
      if (editing?.id !== undefined) {
        await updateTransactionDescription(editing.id, {
          name: name.trim(),
        });
      } else {
        await createTransactionDescription({
          name: name.trim(),
          type,
        });
      }

      setEditorVisible(false);
      await loadData(true);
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
      await deleteTransactionDescription(pendingDelete.id);
      setPendingDelete(null);
      await loadData(true);
    } catch (err) {
      setPendingDelete(null);
      setError(err instanceof Error ? err.message : 'ลบไม่สำเร็จ');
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
        <Text style={styles.title}>คำอธิบายธุรกรรม</Text>
        <Text style={styles.subtitle}>
          บันทึกคำอธิบายที่ใช้บ่อยเพื่อเลือกใช้ซ้ำในธุรกรรม
        </Text>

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

        {error !== '' && <Text style={styles.error}>{error}</Text>}

        {loading ? (
          <ActivityIndicator color={C.green} size="large" />
        ) : filteredItems.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.muted}>ยังไม่มีคำอธิบาย</Text>
            <Text style={styles.emptyHint}>
              กดปุ่ม + เพื่อเพิ่มคำอธิบายที่ต้องการใช้ซ้ำ
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filteredItems.map((item) => (
              <View key={item.id} style={styles.itemCard}>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemMeta}>
                    {item.type === 'income' ? 'รายรับ' : 'รายจ่าย'}
                    {item.isSystem === 1 ? ' · คำอธิบายระบบ' : ''}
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
        accessibilityLabel="เพิ่มคำอธิบาย"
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
                  {editing ? 'แก้ไขคำอธิบาย' : 'เพิ่มคำอธิบาย'}
                </Text>
                <Pressable onPress={closeEditor} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              {!editing && (
                <>
                  <Text style={styles.label}>ประเภทธุรกรรม</Text>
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

              <Text style={styles.label}>คำอธิบาย *</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="เช่น เงินเดือน, ค่าอาหาร, ค่าน้ำมัน"
                placeholderTextColor={C.muted}
                maxLength={100}
                style={styles.input}
              />

              {modalError !== '' && (
                <Text style={styles.error}>{modalError}</Text>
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
                  onPress={() => void saveItem()}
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
              ต้องการลบคำอธิบาย "{pendingDelete?.name}" ใช่หรือไม่?
            </Text>
            <Text style={styles.confirmHint}>
              ธุรกรรมที่บันทึกไว้ก่อนหน้านี้จะไม่ถูกลบ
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
    maxWidth: 900,
    alignSelf: 'center',
    padding: 20,
    paddingTop: 24,
    paddingBottom: 100,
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
  subtitle: {
    color: C.muted,
    fontSize: 13,
    marginTop: 5,
    marginBottom: 22,
  },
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
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.card,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  itemInfo: { flex: 1 },
  itemName: { color: C.text, fontSize: 15, fontWeight: '600' },
  itemMeta: { color: C.muted, fontSize: 11, marginTop: 5 },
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
  emptyHint: {
    color: C.muted,
    fontSize: 12,
    marginTop: 8,
    textAlign: 'center',
  },
  muted: { color: C.muted, fontSize: 13 },
  error: { color: C.red, fontSize: 12, marginTop: 12 },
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

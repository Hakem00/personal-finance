import React, { useCallback, useMemo, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  addNoteCategory,
  editNoteCategory,
  getNoteCategories,
  getNotes,
  removeNoteCategory,
} from '../../src/services/notes';

import type { NoteCategoryRecord, NoteRecord } from '../../src/db/schema';

const COLORS = {
  background: '#000000',
  card: '#0B0B0E',
  input: '#111115',
  border: 'rgba(255, 255, 255, 0.07)',
  text: '#F5F5F7',
  muted: '#8E8E98',
  purple: '#C4B5FD',
  blue: '#93C5FD',
  red: '#F43F5E',
  gold: '#E8CC6F',
};

export default function NoteCategoriesScreen() {
  const [categories, setCategories] = useState<NoteCategoryRecord[]>([]);
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [screenError, setScreenError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<NoteCategoryRecord | null>(null);
  const [name, setName] = useState('');

  const [deleteTarget, setDeleteTarget] =
    useState<NoteCategoryRecord | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const loadData = useCallback(async (isRefresh = false, silent = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!silent) {
      setLoading(true);
    }

    setScreenError(null);

    try {
      const [loadedCategories, loadedNotes] = await Promise.all([
        getNoteCategories(),
        getNotes(),
      ]);

      setCategories(loadedCategories);
      setNotes(loadedNotes);
      hasLoadedOnceRef.current = true;
    } catch (err) {
      console.error('Load note categories error:', err);
      setScreenError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดหมวดหมู่โน้ตได้',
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

  const noteCountByCategoryId = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const note of notes) {
      if (note.categoryId != null) {
        counts[note.categoryId] = (counts[note.categoryId] ?? 0) + 1;
      }
    }
    return counts;
  }, [notes]);

  function handleBack() {
    router.navigate('/life-notes' as never);
  }

  function closeModal() {
    if (saving) return;
    setModalVisible(false);
    setModalError(null);
  }

  function openAddModal() {
    setEditingCategory(null);
    setName('');
    setModalError(null);
    setModalVisible(true);
  }

  function openEditModal(category: NoteCategoryRecord) {
    if (category.isSystem === 1) return;
    setEditingCategory(category);
    setName(category.name);
    setModalError(null);
    setModalVisible(true);
  }

  async function handleSave() {
    if (saving) return;
    setModalError(null);

    const normalized = name.trim();
    if (!normalized) {
      setModalError('กรุณาระบุชื่อหมวดหมู่โน้ต');
      return;
    }

    if (normalized.length > 100) {
      setModalError('ชื่อหมวดหมู่โน้ตต้องไม่เกิน 100 ตัวอักษร');
      return;
    }

    const duplicate = categories.some(
      (cat) =>
        cat.id !== editingCategory?.id &&
        cat.name.trim().toLocaleLowerCase() ===
          normalized.toLocaleLowerCase(),
    );

    if (duplicate) {
      setModalError('มีหมวดหมู่โน้ตชื่อนี้อยู่แล้ว');
      return;
    }

    setSaving(true);

    try {
      if (editingCategory?.id != null) {
        await editNoteCategory(editingCategory.id, { name: normalized });
      } else {
        await addNoteCategory({ name: normalized });
      }

      setModalVisible(false);
      await loadData(true);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกหมวดหมู่ได้',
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
      await removeNoteCategory(deleteTarget.id);
      setDeleteTarget(null);
      await loadData(true);
    } catch (err) {
      setDeleteTarget(null);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถลบหมวดหมู่โน้ตได้',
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
        <Pressable onPress={handleBack} style={styles.backButton}>
          <Text style={styles.backText}>‹ กลับไปหน้าบันทึกชีวิต</Text>
        </Pressable>

        <Text style={styles.eyebrow}>LIFE NOTES</Text>
        <Text style={styles.title}>หมวดหมู่โน้ต</Text>
        <Text style={styles.subtitle}>
          จัดระเบียบโน้ตส่วนตัวของคุณตามหมวดหมู่ที่ต้องการ
        </Text>

        {!!screenError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{screenError}</Text>
            <Pressable onPress={() => setScreenError(null)}>
              <Text style={styles.dismissErrorText}>ปิด</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            รายการหมวดหมู่ ({categories.length})
          </Text>

          <Pressable onPress={openAddModal} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>+ เพิ่มหมวดหมู่</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator
            color={COLORS.purple}
            size="large"
            style={styles.loader}
          />
        ) : categories.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>ยังไม่มีหมวดหมู่โน้ต</Text>
            <Text style={styles.emptyText}>
              กดปุ่ม "+ เพิ่มหมวดหมู่" เช่น งาน, ไอเดีย, ความรู้, ครอบครัว
            </Text>
          </View>
        ) : (
          categories.map((item) => {
            const count =
              item.id != null ? noteCountByCategoryId[item.id] ?? 0 : 0;

            return (
              <View key={item.id} style={styles.categoryCard}>
                <View style={styles.categoryIcon}>
                  <Text style={styles.categoryIconText}>▦</Text>
                </View>

                <View style={styles.categoryInfo}>
                  <Text style={styles.categoryName}>{item.name}</Text>
                  <Text style={styles.categoryMeta}>
                    {count} โน้ต
                    {item.isSystem === 1 ? ' · หมวดหมู่ระบบ' : ''}
                  </Text>
                </View>

                {item.isSystem !== 1 && (
                  <View style={styles.actions}>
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
                )}
              </View>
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
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingCategory ? 'แก้ไขหมวดหมู่โน้ต' : 'เพิ่มหมวดหมู่โน้ต'}
              </Text>
              <Pressable onPress={closeModal} disabled={saving}>
                <Text style={styles.closeButton}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.fieldLabel}>ชื่อหมวดหมู่โน้ต *</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="เช่น งาน, ไอเดีย, สุขภาพ, หนังสือ"
              placeholderTextColor={COLORS.muted}
              maxLength={100}
              style={styles.input}
            />

            {!!modalError && (
              <Text style={styles.modalErrorText}>{modalError}</Text>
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
            <Text style={styles.modalTitle}>ยืนยันการลบหมวดหมู่โน้ต</Text>
            <Text style={styles.confirmText}>
              ต้องการลบหมวดหมู่ "{deleteTarget?.name}" หรือไม่?
            </Text>
            <Text style={styles.confirmHint}>
              โน้ตเดิมในหมวดหมู่นี้จะยังคงอยู่ และเปลี่ยนเป็นไม่ระบุหมวดหมู่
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
    maxWidth: 780,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 26,
    paddingBottom: 60,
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
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    marginBottom: 10,
  },
  categoryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryIconText: {
    color: COLORS.gold,
    fontSize: 18,
    fontWeight: '600',
  },
  categoryInfo: {
    flex: 1,
    minWidth: 0,
  },
  categoryName: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '600',
  },
  categoryMeta: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  smallButton: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  editText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '600',
  },
  deleteText: {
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
    maxWidth: 460,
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
    paddingVertical: 11,
    fontSize: 14,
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
  confirmHint: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 8,
  },
});

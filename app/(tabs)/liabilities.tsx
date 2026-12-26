
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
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
    addLiability,
    editLiability,
    getLiabilitiesWithSummary,
    removeLiability,
    type LiabilityWithSummary,
} from '../../src/services/liabilities';

const COLORS = {
  background: '#000000',
  card: '#0B0B0E',
  border: 'rgba(255, 255, 255, 0.07)',
  text: '#F5F5F7',
  muted: '#8E8E98',
  green: '#34D399',
  red: '#F43F5E',
  input: '#111115',
  gold: '#E8CC6F',
};

function formatMoney(amount: number) {
  return (amount / 100).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parseMoney(value: string) {
  const number = Number(value.replace(/,/g, '').trim());
  if (!Number.isFinite(number) || number <= 0) {
    return null;
  }

  const satang = Math.round(number * 100);

  return Number.isSafeInteger(satang) && satang > 0
    ? satang
    : null;
}

export default function LiabilitiesScreen() {
  const [items, setItems] = useState<LiabilityWithSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');

  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [creditor, setCreditor] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const [deleteTarget, setDeleteTarget] =
    useState<LiabilityWithSummary | null>(null);

  const hasLoadedOnceRef = useRef(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }

    try {
      setError('');
      const result = await getLiabilitiesWithSummary();
      setItems(result);
      hasLoadedOnceRef.current = true;
    } catch (err) {
      console.error('Load liabilities error:', err);
      setError('ไม่สามารถโหลดข้อมูลหนี้สินได้');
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

  const totalInitial = items.reduce(
    (sum, item) => sum + item.initialAmount,
    0
  );

  const totalPaid = items.reduce(
    (sum, item) => sum + item.totalPaid,
    0
  );

  const totalRemaining = items.reduce(
    (sum, item) => sum + item.remainingAmount,
    0
  );

  function resetForm() {
    setEditingId(null);
    setCreditor('');
    setAmount('');
    setNote('');
    setModalError('');
  }

  function openAddForm() {
    resetForm();
    setModalVisible(true);
  }

  function openEditForm(item: LiabilityWithSummary) {
    if (item.id === undefined) return;

    setEditingId(item.id);
    setCreditor(item.creditor);
    setAmount((item.initialAmount / 100).toString());
    setNote(item.note ?? '');
    setModalError('');
    setModalVisible(true);
  }

  async function handleSave() {
    const cleanCreditor = creditor.trim();
    const amountInSatang = parseMoney(amount);

    if (!cleanCreditor) {
      setModalError('กรุณาระบุชื่อเจ้าหนี้');
      return;
    }

    if (amountInSatang === null) {
      setModalError('กรุณาระบุยอดหนี้ที่ถูกต้องและมากกว่า 0');
      return;
    }

    if (editingId !== null) {
      const current = items.find(
        (item) => item.id === editingId
      );

      if (
        current &&
        amountInSatang < current.totalPaid
      ) {
        setModalError('ยอดหนี้เริ่มต้นต้องไม่น้อยกว่ายอดที่ชำระไปแล้ว');
        return;
      }
    }

    try {
      setSaving(true);
      setModalError('');

      const input = {
        creditor: cleanCreditor,
        initialAmount: amountInSatang,
        note: note.trim() || null,
      };

      if (editingId !== null) {
        await editLiability(editingId, input);
      } else {
        await addLiability(input);
      }

      setModalVisible(false);
      resetForm();
      await loadData(true);
    } catch (err) {
      console.error('Save liability error:', err);
      setModalError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกข้อมูลได้'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget?.id) return;

    try {
      setSaving(true);
      await removeLiability(deleteTarget.id);
      setDeleteTarget(null);
      await loadData(true);
    } catch (err) {
      console.error('Delete liability error:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถลบข้อมูลหนี้สินได้'
      );
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={handleBack} style={styles.backButton}>
          <Text style={styles.backText}>‹ กลับไปหน้าการเงิน</Text>
        </Pressable>

        <Text style={styles.eyebrow}>LIABILITIES</Text>
        <Text style={styles.title}>หนี้สิน</Text>
        <Text style={styles.subtitle}>
          จัดการยอดหนี้และติดตามการชำระหนี้
        </Text>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>ยอดหนี้คงเหลือทั้งหมด</Text>
          <Text style={styles.summaryMain}>
            ฿{formatMoney(totalRemaining)}
          </Text>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summarySmallLabel}>ยอดหนี้เริ่มต้น</Text>
              <Text style={styles.summaryValue}>
                ฿{formatMoney(totalInitial)}
              </Text>
            </View>

            <View style={styles.summaryItem}>
              <Text style={styles.summarySmallLabel}>ชำระแล้ว</Text>
              <Text style={[styles.summaryValue, { color: COLORS.green }]}>
                ฿{formatMoney(totalPaid)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            รายการหนี้สิน ({items.length})
          </Text>

          <Pressable
            onPress={openAddForm}
            style={styles.addButton}
          >
            <Text style={styles.addButtonText}>+ เพิ่มหนี้สิน</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator
            color={COLORS.green}
            size="large"
            style={styles.loader}
          />
        ) : items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>ยังไม่มีรายการหนี้สิน</Text>
            <Text style={styles.emptyText}>
              กดปุ่มเพิ่มหนี้สินเพื่อเริ่มบันทึกข้อมูล
            </Text>
          </View>
        ) : (
          
items.map((item, index) => (
  <Pressable
    key={item.id ?? index}
    style={styles.debtCard}
    onPress={() =>
      router.push({
        pathname: '/liability/[id]',
        params: { id: String(item.id) },
      })
    }
  >
    <View style={styles.debtHeader}>
      <View style={styles.debtInfo}>
        <Text style={styles.creditor}>
          {item.creditor}
        </Text>
        {item.note ? (
          <Text style={styles.note}>{item.note}</Text>
        ) : null}
      </View>

      <Text style={styles.remainingLabel}>คงเหลือ</Text>
    </View>

    <Text style={styles.remainingAmount}>
      ฿{formatMoney(item.remainingAmount)}
    </Text>

    <View style={styles.debtDetails}>
      <Text style={styles.detailText}>
        ยอดเริ่มต้น ฿{formatMoney(item.initialAmount)}
      </Text>
      <Text style={styles.detailText}>
        ชำระแล้ว ฿{formatMoney(item.totalPaid)}
      </Text>
    </View>

    <View style={styles.progressTrack}>
      <View
        style={[
          styles.progressFill,
          {
            width: `${
              item.initialAmount > 0
                ? Math.min(
                    100,
                    (item.totalPaid / item.initialAmount) * 100
                  )
                : 0
            }%`,
          },
        ]}
      />
    </View>

    <Text style={styles.paymentCount}>
      ชำระแล้ว {item.paymentCount} รายการ
    </Text>

    <View style={styles.actions}>
      <Pressable
        onPress={(event) => {
          event.stopPropagation();
          openEditForm(item);
        }}
        style={styles.editButton}
      >
        <Text style={styles.editButtonText}>แก้ไข</Text>
      </Pressable>

      <Pressable
        onPress={(event) => {
          event.stopPropagation();
          setDeleteTarget(item);
        }}
        style={styles.deleteButton}
      >
        <Text style={styles.deleteButtonText}>ลบ</Text>
      </Pressable>
    </View>
  </Pressable>
))
)}

{!!error && (
  <Text style={styles.errorText}>{error}</Text>
)}
</ScrollView>

<Modal
  visible={modalVisible}
  transparent
  animationType="fade"
  onRequestClose={() => setModalVisible(false)}
>
  <View style={styles.modalOverlay}>
    <View style={styles.modalCard}>
      <Text style={styles.modalTitle}>
        {editingId !== null ? 'แก้ไขหนี้สิน' : 'เพิ่มหนี้สิน'}
      </Text>

      <Text style={styles.fieldLabel}>ชื่อเจ้าหนี้</Text>
      <TextInput
        value={creditor}
        onChangeText={setCreditor}
        placeholder="เช่น ธนาคาร หรือบุคคล"
        placeholderTextColor={COLORS.muted}
        style={styles.input}
      />

      <Text style={styles.fieldLabel}>ยอดหนี้เริ่มต้น (บาท)</Text>
      <TextInput
        value={amount}
        onChangeText={setAmount}
        placeholder="0.00"
        placeholderTextColor={COLORS.muted}
        keyboardType="decimal-pad"
        style={styles.input}
      />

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
          onPress={() => {
            setModalVisible(false);
            resetForm();
          }}
          disabled={saving}
          style={styles.cancelButton}
        >
          <Text style={styles.cancelButtonText}>ยกเลิก</Text>
        </Pressable>

        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={styles.saveButton}
        >
          <Text style={styles.saveButtonText}>
            {saving ? 'กำลังบันทึก...' : 'บันทึก'}
          </Text>
        </Pressable>
      </View>
    </View>
  </View>
</Modal>


      <Modal
        visible={deleteTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>ยืนยันการลบ</Text>
            <Text style={styles.confirmText}>
              ต้องการลบรายการหนี้สินของ {deleteTarget?.creditor} หรือไม่?
            </Text>
            <Text style={styles.confirmWarning}>
              การลบอาจทำให้ประวัติการชำระและหลักฐานที่เกี่ยวข้องถูกลบด้วย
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
                onPress={handleDelete}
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
  },
  summarySmallLabel: {
    color: COLORS.muted,
    fontSize: 12,
  },
  summaryValue: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
    marginTop: 6,
    fontVariant: ['tabular-nums'],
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
  debtCard: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    marginBottom: 12,
  },
  debtHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  debtInfo: {
    flex: 1,
  },
  creditor: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
  },
  note: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 5,
  },
  remainingLabel: {
    color: COLORS.muted,
    fontSize: 11,
  },
  remainingAmount: {
    color: COLORS.red,
    fontSize: 24,
    fontWeight: '600',
    marginTop: 10,
    fontVariant: ['tabular-nums'],
  },
  debtDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  detailText: {
    color: COLORS.muted,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 5,
    backgroundColor: COLORS.input,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 16,
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.green,
    borderRadius: 999,
  },
  paymentCount: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 8,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 16,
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
    padding: 20,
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
  modalTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 18,
  },
  fieldLabel: {
    color: COLORS.muted,
    fontSize: 12,
    marginBottom: 7,
    marginTop: 12,
  },
  input: {
    backgroundColor: COLORS.input,
    color: COLORS.text,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  noteInput: {
    minHeight: 75,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 24,
  },
  cancelButton: {
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  cancelButtonText: {
    color: COLORS.text,
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: COLORS.gold,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  saveButtonText: {
    color: '#000000',
    fontWeight: '700',
  },
  deleteConfirmButton: {
    backgroundColor: '#BE123C',
    borderRadius: 12,
    paddingVertical: 10,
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
  },
  confirmWarning: {
    color: COLORS.red,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 12,
  },
  errorText: {
    color: COLORS.red,
    fontSize: 12,
    marginTop: 12,
  },
});

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { useLocalSearchParams, router } from 'expo-router';

import {
  getLiabilityById,
} from '../../../src/db/repositories/liabilities';

import {
  getLiabilityPayments,
} from '../../../src/db/repositories/liability-payments';

import {
  addLiabilityPayment,
  editLiabilityPayment,
  removeLiabilityPayment,
} from '../../../src/services/liabilities';

import { hasLinkedTransaction } from '../../../src/services/transaction-links';
import { SyncTransactionToggle } from '../../../src/components/SyncTransactionToggle';

import {
  getLiabilityPaymentImages,
  addLiabilityPaymentImage,
  deleteLiabilityPaymentImage,
} from '../../../src/db/repositories/liability-payment-images';

import {
  createAttachmentUrl,
  getAttachmentsForOwner,
  revokeAttachmentUrl,
  type Attachment,
} from '../../../src/services/attachments';

import type { Liability } from '../../../src/db/repositories/liabilities';
import type { LiabilityPayment } from '../../../src/db/repositories/liability-payments';

const COLORS = {
  background: '#000000',
  card: '#0B0B0E',
  input: '#111115',
  text: '#F5F5F7',
  muted: '#8E8E98',
  border: 'rgba(255, 255, 255, 0.07)',
  primary: '#E8CC6F',
  green: '#34D399',
  red: '#F43F5E',
};

interface PaymentImageItem {
  id: number;
  paymentId: number;
  attachmentId: number | null;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  previewUrl: string | null;
  hasValidAttachment: boolean;
}

interface PendingUploadImage {
  tempId: string;
  file: File;
  fileName: string;
  size: number;
  previewUrl: string;
}

interface PreviewModalState {
  imageId: number | null;
  paymentId: number | null;
  url: string;
  fileName: string;
  size: number;
  createdAt?: string;
  isPending: boolean;
}

function formatMoney(satang: number) {
  return (satang / 100).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parseMoney(value: string) {
  const normalized = value.replace(/,/g, '').trim();

  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) {
    return null;
  }

  const amount = Math.round(Number(normalized) * 100);

  return Number.isSafeInteger(amount) && amount > 0
    ? amount
    : null;
}

function formatDate(value: string) {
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

function formatFileSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function openWebImagePicker(onFilesSelected: (files: File[]) => void): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return false;
  }

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.multiple = true;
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
      const selected = input.files ? Array.from(input.files) : [];
      cleanup();
      onFilesSelected(selected);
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

function validateImageFiles(files: File[]): {
  validFiles: File[];
  errorMessage: string | null;
} {
  const validFiles: File[] = [];
  let invalidCount = 0;

  for (const file of files) {
    if (
      file instanceof Blob &&
      file.size > 0 &&
      typeof file.type === 'string' &&
      file.type.startsWith('image/')
    ) {
      validFiles.push(file);
    } else {
      invalidCount += 1;
    }
  }

  if (invalidCount > 0) {
    return {
      validFiles,
      errorMessage:
        validFiles.length > 0
          ? `ข้าม ${invalidCount} ไฟล์ที่ไม่ใช่รูปภาพหรือไม่มีข้อมูล`
          : 'รองรับเฉพาะไฟล์รูปภาพที่มีข้อมูลเท่านั้น',
    };
  }

  return { validFiles, errorMessage: null };
}

export default function LiabilityDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const liabilityId = Number(id);

  const [liability, setLiability] = useState<Liability | null>(null);
  const [payments, setPayments] = useState<LiabilityPayment[]>([]);
  const [imagesByPaymentId, setImagesByPaymentId] = useState<
    Record<number, PaymentImageItem[]>
  >({});

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPaymentId, setUploadingPaymentId] = useState<number | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const [screenError, setScreenError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingPayment, setEditingPayment] =
    useState<LiabilityPayment | null>(null);

  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [paidAt, setPaidAt] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [syncToTransactions, setSyncToTransactions] = useState(true);
  const [pendingImages, setPendingImages] = useState<PendingUploadImage[]>([]);

  const [previewImage, setPreviewImage] = useState<PreviewModalState | null>(
    null,
  );
  const [deletePaymentTarget, setDeletePaymentTarget] =
    useState<LiabilityPayment | null>(null);
  const [deleteImageTarget, setDeleteImageTarget] =
    useState<PaymentImageItem | null>(null);

  const loadedObjectUrlsRef = useRef<string[]>([]);
  const pendingObjectUrlsRef = useRef<string[]>([]);

  const revokeLoadedUrls = useCallback(() => {
    for (const url of loadedObjectUrlsRef.current) {
      revokeAttachmentUrl(url);
    }
    loadedObjectUrlsRef.current = [];
  }, []);

  const clearPendingImages = useCallback(() => {
    for (const url of pendingObjectUrlsRef.current) {
      revokeAttachmentUrl(url);
    }
    pendingObjectUrlsRef.current = [];
    setPendingImages([]);
  }, []);

  useEffect(() => {
    return () => {
      revokeLoadedUrls();
      for (const url of pendingObjectUrlsRef.current) {
        revokeAttachmentUrl(url);
      }
      pendingObjectUrlsRef.current = [];
    };
  }, [revokeLoadedUrls]);

  const loadData = useCallback(async () => {
    if (!Number.isSafeInteger(liabilityId) || liabilityId <= 0) {
      revokeLoadedUrls();
      setLiability(null);
      setPayments([]);
      setImagesByPaymentId({});
      setLoading(false);
      return;
    }

    try {
      const [liabilityRecord, paymentRecords] = await Promise.all([
        getLiabilityById(liabilityId),
        getLiabilityPayments(liabilityId),
      ]);

      const sortedPayments = [...paymentRecords].sort(
        (a, b) =>
          new Date(b.paidAt).getTime() -
          new Date(a.paidAt).getTime(),
      );

      const newUrls: string[] = [];
      const nextImagesMap: Record<number, PaymentImageItem[]> = {};

      await Promise.all(
        sortedPayments.map(async (payment) => {
          if (payment.id == null) return;

          const [imageRecords, ownerAttachments] = await Promise.all([
            getLiabilityPaymentImages(payment.id),
            getAttachmentsForOwner('liabilityPayment', payment.id),
          ]);

          const attachmentMap = new Map<number, Attachment>();
          for (const attachment of ownerAttachments) {
            if (attachment.id != null) {
              attachmentMap.set(attachment.id, attachment);
            }
          }

          const mappedItems: PaymentImageItem[] = [];

          for (const item of imageRecords) {
            if (item.image.id == null) continue;

            const attachment =
              item.image.attachmentId != null
                ? attachmentMap.get(item.image.attachmentId)
                : undefined;

            const blob = item.blob ?? attachment?.blob ?? null;
            let previewUrl: string | null = null;
            let hasValidAttachment = false;

            if (blob instanceof Blob && blob.size > 0) {
              try {
                previewUrl = createAttachmentUrl(blob);
                newUrls.push(previewUrl);
                hasValidAttachment = true;
              } catch {
                previewUrl = null;
                hasValidAttachment = false;
              }
            }

            mappedItems.push({
              id: item.image.id,
              paymentId: item.image.paymentId,
              attachmentId: item.image.attachmentId ?? null,
              fileName: attachment?.fileName ?? `หลักฐาน #${item.image.id}`,
              mimeType: attachment?.mimeType ?? blob?.type ?? 'image/*',
              size: attachment?.size ?? blob?.size ?? 0,
              createdAt: item.image.createdAt,
              previewUrl,
              hasValidAttachment,
            });
          }

          nextImagesMap[payment.id] = mappedItems;
        }),
      );

      revokeLoadedUrls();
      loadedObjectUrlsRef.current = newUrls;

      setLiability(liabilityRecord ?? null);
      setPayments(sortedPayments);
      setImagesByPaymentId(nextImagesMap);
    } catch (error) {
      setScreenError(
        error instanceof Error
          ? error.message
          : 'ไม่สามารถโหลดข้อมูลหนี้สินได้',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [liabilityId, revokeLoadedUrls]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const totalPaid = payments.reduce(
    (total, payment) => total + payment.amount,
    0,
  );

  const isLending = (liability?.direction ?? 'owed_by_me') === 'owed_to_me';
  const initialAmount = liability?.initialAmount ?? 0;
  const principalAmount = liability?.principalAmount ?? initialAmount;
  const extraAmount = isLending
    ? Math.max(0, initialAmount - principalAmount)
    : 0;
  const remainingAmount = initialAmount - totalPaid;

  const progress =
    initialAmount > 0
      ? Math.min((totalPaid / initialAmount) * 100, 100)
      : 0;

  function closePaymentModal() {
    if (saving) return;
    clearPendingImages();
    setModalError(null);
    setModalVisible(false);
  }

  function openAddModal() {
    clearPendingImages();
    setEditingPayment(null);
    setAmount('');
    setNote('');
    setPaidAt(new Date().toISOString().slice(0, 10));
    setSyncToTransactions(true);
    setModalError(null);
    setScreenError(null);
    setModalVisible(true);
  }

  function openEditModal(payment: LiabilityPayment) {
    clearPendingImages();
    setEditingPayment(payment);
    setAmount((payment.amount / 100).toFixed(2));
    setNote(payment.note ?? '');
    setPaidAt(payment.paidAt.slice(0, 10));
    setSyncToTransactions(false);
    setModalError(null);
    setScreenError(null);
    setModalVisible(true);

    if (payment.id != null) {
      void hasLinkedTransaction('liability_payment', payment.id)
        .then((linked) => setSyncToTransactions(linked))
        .catch(() => {});
    }
  }

  function handlePickImagesForModal() {
    setModalError(null);

    const opened = openWebImagePicker((files) => {
      if (files.length === 0) return;

      const { validFiles, errorMessage } = validateImageFiles(files);

      if (errorMessage) {
        setModalError(errorMessage);
      }

      if (validFiles.length === 0) return;

      const nextPending: PendingUploadImage[] = [];

      for (const file of validFiles) {
        try {
          const previewUrl = createAttachmentUrl(file);
          pendingObjectUrlsRef.current.push(previewUrl);
          nextPending.push({
            tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            file,
            fileName: file.name?.trim() || `proof-${Date.now()}.jpg`,
            size: file.size,
            previewUrl,
          });
        } catch (error) {
          setModalError(
            error instanceof Error
              ? error.message
              : 'ไม่สามารถอ่านไฟล์รูปภาพได้',
          );
        }
      }

      if (nextPending.length > 0) {
        setPendingImages((prev) => [...prev, ...nextPending]);
      }
    });

    if (!opened) {
      setModalError('การเลือกไฟล์รูปภาพรองรับการใช้งานบนเบราว์เซอร์ PWA');
    }
  }

  function removePendingImage(tempId: string) {
    setPendingImages((prev) => {
      const target = prev.find((item) => item.tempId === tempId);
      if (target) {
        revokeAttachmentUrl(target.previewUrl);
        pendingObjectUrlsRef.current = pendingObjectUrlsRef.current.filter(
          (url) => url !== target.previewUrl,
        );
      }
      return prev.filter((item) => item.tempId !== tempId);
    });
  }

  function handleAddImagesToPayment(payment: LiabilityPayment) {
    if (payment.id == null || uploadingPaymentId !== null) return;

    const paymentId = payment.id;
    setScreenError(null);

    const opened = openWebImagePicker((files) => {
      if (files.length === 0) return;

      const { validFiles, errorMessage } = validateImageFiles(files);

      if (errorMessage) {
        setScreenError(errorMessage);
      }

      if (validFiles.length === 0) return;

      void (async () => {
        setUploadingPaymentId(paymentId);

        try {
          for (const file of validFiles) {
            await addLiabilityPaymentImage({
              paymentId,
              file,
              fileName: file.name?.trim() || `proof-${Date.now()}.jpg`,
            });
          }

          await loadData();
        } catch (error) {
          setScreenError(
            error instanceof Error
              ? error.message
              : 'ไม่สามารถบันทึกรูปภาพหลักฐานได้',
          );
          await loadData();
        } finally {
          setUploadingPaymentId(null);
        }
      })();
    });

    if (!opened) {
      setScreenError('การเลือกไฟล์รูปภาพรองรับการใช้งานบนเบราว์เซอร์ PWA');
    }
  }

  async function savePayment() {
    const amountInSatang = parseMoney(amount);

    if (amountInSatang === null) {
      setModalError(
        isLending
          ? 'กรุณากรอกยอดที่ได้รับคืนให้ถูกต้อง'
          : 'กรุณากรอกยอดชำระให้ถูกต้อง',
      );
      return;
    }

    const date = new Date(`${paidAt}T12:00:00`);

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(paidAt) ||
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== paidAt
    ) {
      setModalError(
        isLending
          ? 'กรุณาระบุวันที่รับเงินคืนให้ถูกต้อง (YYYY-MM-DD)'
          : 'กรุณาระบุวันที่ชำระให้ถูกต้อง (YYYY-MM-DD)',
      );
      return;
    }

    const paidBeforeThisPayment =
      totalPaid - (editingPayment?.amount ?? 0);

    if (
      paidBeforeThisPayment + amountInSatang >
      initialAmount
    ) {
      setModalError(
        isLending
          ? `ยอดรับคืนรวมต้องไม่เกิน ${formatMoney(initialAmount)} บาท`
          : `ยอดชำระรวมต้องไม่เกิน ${formatMoney(initialAmount)} บาท`,
      );
      return;
    }

    setSaving(true);
    setModalError(null);
    setScreenError(null);

    let savedPaymentId: number | null = editingPayment?.id ?? null;

    try {
      const input = {
        amount: amountInSatang,
        note: note.trim() || null,
        paidAt: date.toISOString(),
      };

      if (editingPayment?.id != null) {
        await editLiabilityPayment(editingPayment.id, input, {
          syncToTransactions,
        });
        savedPaymentId = editingPayment.id;
      } else {
        const created = await addLiabilityPayment(
          {
            liabilityId,
            ...input,
          },
          { syncToTransactions },
        );
        savedPaymentId = created.id ?? null;
      }

      if (savedPaymentId != null && pendingImages.length > 0) {
        try {
          for (const item of pendingImages) {
            await addLiabilityPaymentImage({
              paymentId: savedPaymentId,
              file: item.file,
              fileName: item.fileName,
            });
          }
        } catch (imageError) {
          clearPendingImages();
          setModalVisible(false);
          await loadData();
          setScreenError(
            imageError instanceof Error
              ? `บันทึกประวัติการชำระแล้ว แต่บันทึกรูปภาพไม่ครบ: ${imageError.message}`
              : 'บันทึกประวัติการชำระแล้ว แต่ไม่สามารถบันทึกรูปภาพบางรายการได้',
          );
          return;
        }
      }

      clearPendingImages();
      setModalVisible(false);
      await loadData();
    } catch (error) {
      setModalError(
        error instanceof Error
          ? error.message
          : 'ไม่สามารถบันทึกประวัติการชำระได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDeletePayment() {
    if (deletePaymentTarget?.id == null) return;

    setDeleting(true);
    setScreenError(null);

    try {
      await removeLiabilityPayment(deletePaymentTarget.id);
      setDeletePaymentTarget(null);
      await loadData();
    } catch (error) {
      setDeletePaymentTarget(null);
      setScreenError(
        error instanceof Error
          ? error.message
          : 'ไม่สามารถลบประวัติการชำระได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  async function handleConfirmDeleteImage() {
    if (!deleteImageTarget) return;

    setDeleting(true);
    setScreenError(null);

    try {
      const deletedId = deleteImageTarget.id;
      await deleteLiabilityPaymentImage(deletedId);
      setDeleteImageTarget(null);

      if (previewImage?.imageId === deletedId) {
        setPreviewImage(null);
      }

      await loadData();
    } catch (error) {
      setDeleteImageTarget(null);
      setScreenError(
        error instanceof Error
          ? error.message
          : 'ไม่สามารถลบรูปภาพหลักฐานได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  const editingExistingImages =
    editingPayment?.id != null
      ? imagesByPaymentId[editingPayment.id] ?? []
      : [];

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.muted}>กำลังโหลดข้อมูล...</Text>
      </View>
    );
  }

  if (!liability) {
    return (
      <View style={styles.center}>
        <Text style={styles.heading}>ไม่พบข้อมูลหนี้สิน</Text>
        <Pressable
          style={styles.primaryButton}
          onPress={() => router.navigate('/liabilities' as never)}
        >
          <Text style={styles.buttonText}>ย้อนกลับ</Text>
        </Pressable>
      </View>
    );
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
            tintColor={COLORS.primary}
          />
        }
      >
        <View style={styles.headingRow}>
          <Text style={styles.heading}>{liability.creditor}</Text>
          <View
            style={[
              styles.dirBadge,
              isLending ? styles.dirBadgeLending : styles.dirBadgeDebt,
            ]}
          >
            <Text
              style={[
                styles.dirBadgeText,
                { color: isLending ? COLORS.primary : COLORS.red },
              ]}
            >
              {isLending ? 'ให้ยืม' : 'หนี้สิน'}
            </Text>
          </View>
        </View>

        {!!liability.note && (
          <Text style={styles.muted}>{liability.note}</Text>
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
          <Text style={styles.summaryLabel}>
            {isLending ? 'ยอดรอรับคืนคงเหลือ' : 'ยอดหนี้คงเหลือ'}
          </Text>
          <Text
            style={[
              styles.remainingAmount,
              remainingAmount <= 0
                ? { color: COLORS.green }
                : isLending
                  ? { color: COLORS.primary }
                  : null,
            ]}
          >
            {formatMoney(remainingAmount)} บาท
          </Text>

          <View style={styles.divider} />

          {isLending ? (
            <>
              <View style={styles.summaryRow}>
                <Text style={styles.muted}>เงินต้นที่ให้ยืม</Text>
                <Text style={styles.value}>
                  {formatMoney(principalAmount)} บาท
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.muted}>รูปแบบการคืน</Text>
                <Text style={styles.value}>
                  {liability.interestRate != null && liability.interestRate > 0
                    ? `คิดเป็น ${liability.interestRate}% (+${formatMoney(extraAmount)} บาท)`
                    : extraAmount > 0
                      ? `กำหนดยอดคืน (+${formatMoney(extraAmount)} บาท)`
                      : 'ยืมเท่าไหร่คืนเท่านั้น'}
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.muted}>ยอดที่ต้องคืนทั้งหมด</Text>
                <Text style={styles.value}>
                  {formatMoney(initialAmount)} บาท
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.muted}>ได้รับคืนแล้ว</Text>
                <Text style={styles.green}>
                  {formatMoney(totalPaid)} บาท
                </Text>
              </View>
            </>
          ) : (
            <>
              <View style={styles.summaryRow}>
                <Text style={styles.muted}>ยอดหนี้เริ่มต้น</Text>
                <Text style={styles.value}>
                  {formatMoney(initialAmount)} บาท
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.muted}>ชำระแล้ว</Text>
                <Text style={styles.green}>
                  {formatMoney(totalPaid)} บาท
                </Text>
              </View>
            </>
          )}

          <View style={styles.progressBackground}>
            <View
              style={[
                styles.progressFill,
                { width: `${progress}%` },
              ]}
            />
          </View>

          <Text style={styles.progressText}>
            {isLending ? 'ได้รับคืนแล้ว' : 'ชำระแล้ว'} {progress.toFixed(1)}%
          </Text>
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>
              {isLending ? 'ประวัติการรับเงินคืน' : 'ประวัติการชำระ'}
            </Text>
            <Text style={styles.muted}>
              {payments.length} {isLending ? 'งวด' : 'รายการ'}
            </Text>
          </View>

          <Pressable
            style={[
              styles.primaryButton,
              remainingAmount <= 0 && styles.disabledButton,
            ]}
            onPress={openAddModal}
            disabled={remainingAmount <= 0}
          >
            <Text style={styles.buttonText}>
              {isLending ? '+ บันทึกรับเงินคืน' : '+ เพิ่มรายการ'}
            </Text>
          </Pressable>
        </View>

        {payments.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.muted}>
              {isLending
                ? 'ยังไม่มีประวัติการรับเงินคืน'
                : 'ยังไม่มีประวัติการชำระ'}
            </Text>
          </View>
        ) : (
          payments.map((payment) => {
            const paymentImages =
              payment.id != null
                ? imagesByPaymentId[payment.id] ?? []
                : [];
            const isUploading = uploadingPaymentId === payment.id;

            return (
              <View
                key={payment.id}
                style={styles.paymentCard}
              >
                <View style={styles.paymentTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.paymentAmount}>
                      {formatMoney(payment.amount)} บาท
                    </Text>
                    <Text style={styles.muted}>
                      {formatDate(payment.paidAt)}
                    </Text>
                  </View>

                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => openEditModal(payment)}
                      style={styles.smallButton}
                    >
                      <Text style={styles.editText}>แก้ไข</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setDeletePaymentTarget(payment)}
                      style={styles.smallButton}
                    >
                      <Text style={styles.deleteText}>ลบ</Text>
                    </Pressable>
                  </View>
                </View>

                {!!payment.note && (
                  <Text style={styles.paymentNote}>
                    {payment.note}
                  </Text>
                )}

                <View style={styles.imagesSection}>
                  <View style={styles.imagesHeader}>
                    <Text style={styles.imagesTitle}>
                      รูปภาพหลักฐาน ({paymentImages.length})
                    </Text>

                    <Pressable
                      onPress={() => handleAddImagesToPayment(payment)}
                      disabled={uploadingPaymentId !== null}
                      style={[
                        styles.addImageButton,
                        uploadingPaymentId !== null && styles.disabledButton,
                      ]}
                    >
                      {isUploading ? (
                        <ActivityIndicator size="small" color={COLORS.primary} />
                      ) : (
                        <Text style={styles.addImageButtonText}>
                          + เพิ่มรูป
                        </Text>
                      )}
                    </Pressable>
                  </View>

                  {paymentImages.length === 0 ? (
                    <Text style={styles.noImagesText}>
                      ยังไม่มีรูปภาพหลักฐาน
                    </Text>
                  ) : (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.thumbnailRow}
                    >
                      {paymentImages.map((img) => (
                        <View key={img.id} style={styles.thumbnailCard}>
                          {img.previewUrl && img.hasValidAttachment ? (
                            <Pressable
                              onPress={() =>
                                setPreviewImage({
                                  imageId: img.id,
                                  paymentId: img.paymentId,
                                  url: img.previewUrl!,
                                  fileName: img.fileName,
                                  size: img.size,
                                  createdAt: img.createdAt,
                                  isPending: false,
                                })
                              }
                            >
                              <Image
                                source={{ uri: img.previewUrl }}
                                style={styles.thumbnailImage}
                                resizeMode="cover"
                              />
                            </Pressable>
                          ) : (
                            <View style={styles.brokenThumbnail}>
                              <Text style={styles.brokenThumbnailText}>
                                ไม่พบไฟล์แนบ
                              </Text>
                            </View>
                          )}

                          <Pressable
                            onPress={() => setDeleteImageTarget(img)}
                            style={styles.thumbnailDeleteBadge}
                            accessibilityLabel="ลบรูปภาพหลักฐาน"
                          >
                            <Text style={styles.thumbnailDeleteText}>×</Text>
                          </Pressable>

                          <Text
                            style={styles.thumbnailCaption}
                            numberOfLines={1}
                          >
                            {img.fileName}
                          </Text>
                        </View>
                      ))}
                    </ScrollView>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={closePaymentModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.sectionTitle}>
                {editingPayment
                  ? isLending
                    ? 'แก้ไขประวัติการรับเงินคืน'
                    : 'แก้ไขประวัติการชำระ'
                  : isLending
                    ? 'บันทึกรับเงินคืน'
                    : 'เพิ่มประวัติการชำระ'}
              </Text>

              <Text style={styles.label}>
                {isLending ? 'จำนวนเงินที่ได้รับคืน (บาท)' : 'จำนวนเงิน (บาท)'}
              </Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                placeholder="0.00"
                placeholderTextColor={COLORS.muted}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              {(() => {
                const maxRemaining =
                  initialAmount - (totalPaid - (editingPayment?.amount ?? 0));
                if (maxRemaining <= 0) return null;
                return (
                  <Pressable
                    onPress={() => setAmount((maxRemaining / 100).toFixed(2))}
                    style={styles.quickFillChip}
                  >
                    <Text style={styles.quickFillChipText}>
                      เติมยอดคงเหลือทั้งหมด (฿{formatMoney(maxRemaining)})
                    </Text>
                  </Pressable>
                );
              })()}

              <View style={styles.dateHeaderRow}>
                <Text style={styles.labelNoMargin}>
                  {isLending ? 'วันที่รับเงินคืน' : 'วันที่ชำระ'}
                </Text>
                <Pressable
                  onPress={() => setPaidAt(new Date().toISOString().slice(0, 10))}
                  style={styles.todayChip}
                >
                  <Text style={styles.todayChipText}>วันนี้</Text>
                </Pressable>
              </View>
              {Platform.OS === 'web' ? (
                React.createElement('input', {
                  type: 'date',
                  value: paidAt,
                  onChange: (event: { target: { value: string } }) => {
                    if (event.target.value) {
                      setPaidAt(event.target.value);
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
                    fontSize: 15,
                    fontFamily: 'inherit',
                    outline: 'none',
                    colorScheme: 'dark',
                    cursor: 'pointer',
                  },
                })
              ) : (
                <TextInput
                  value={paidAt}
                  onChangeText={setPaidAt}
                  placeholder="2026-12-25"
                  placeholderTextColor={COLORS.muted}
                  style={styles.input}
                />
              )}

              <Text style={styles.label}>บันทึกเพิ่มเติม</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="รายละเอียด (ถ้ามี)"
                placeholderTextColor={COLORS.muted}
                multiline
                style={[styles.input, styles.noteInput]}
              />

              <SyncTransactionToggle
                value={syncToTransactions}
                onChange={setSyncToTransactions}
                disabled={saving}
                hint={
                  isLending
                    ? 'บันทึกยอดที่ได้รับคืนนี้เป็นรายรับในหน้ารายรับ-รายจ่าย'
                    : 'บันทึกยอดชำระหนี้นี้เป็นรายจ่ายในหน้ารายรับ-รายจ่าย'
                }
              />

              <View style={styles.modalImagesHeader}>
                <Text style={styles.labelNoMargin}>
                  รูปภาพหลักฐาน (เลือกได้หลายรูป)
                </Text>

                <Pressable
                  onPress={handlePickImagesForModal}
                  disabled={saving}
                  style={styles.addImageButton}
                >
                  <Text style={styles.addImageButtonText}>+ เลือกรูป</Text>
                </Pressable>
              </View>

              {editingExistingImages.length > 0 && (
                <View style={styles.modalImagesBlock}>
                  <Text style={styles.subLabel}>
                    รูปที่บันทึกไว้แล้ว ({editingExistingImages.length})
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.thumbnailRow}
                  >
                    {editingExistingImages.map((img) => (
                      <View key={img.id} style={styles.thumbnailCard}>
                        {img.previewUrl && img.hasValidAttachment ? (
                          <Pressable
                            onPress={() =>
                              setPreviewImage({
                                imageId: img.id,
                                paymentId: img.paymentId,
                                url: img.previewUrl!,
                                fileName: img.fileName,
                                size: img.size,
                                createdAt: img.createdAt,
                                isPending: false,
                              })
                            }
                          >
                            <Image
                              source={{ uri: img.previewUrl }}
                              style={styles.thumbnailImage}
                              resizeMode="cover"
                            />
                          </Pressable>
                        ) : (
                          <View style={styles.brokenThumbnail}>
                            <Text style={styles.brokenThumbnailText}>
                              ไม่พบไฟล์แนบ
                            </Text>
                          </View>
                        )}

                        <Pressable
                          onPress={() => setDeleteImageTarget(img)}
                          style={styles.thumbnailDeleteBadge}
                        >
                          <Text style={styles.thumbnailDeleteText}>×</Text>
                        </Pressable>

                        <Text
                          style={styles.thumbnailCaption}
                          numberOfLines={1}
                        >
                          {img.fileName}
                        </Text>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}

              {pendingImages.length > 0 && (
                <View style={styles.modalImagesBlock}>
                  <Text style={styles.subLabel}>
                    รูปใหม่ที่รอการบันทึก ({pendingImages.length})
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.thumbnailRow}
                  >
                    {pendingImages.map((item) => (
                      <View key={item.tempId} style={styles.thumbnailCard}>
                        <Pressable
                          onPress={() =>
                            setPreviewImage({
                              imageId: null,
                              paymentId: null,
                              url: item.previewUrl,
                              fileName: item.fileName,
                              size: item.size,
                              isPending: true,
                            })
                          }
                        >
                          <Image
                            source={{ uri: item.previewUrl }}
                            style={styles.thumbnailImage}
                            resizeMode="cover"
                          />
                        </Pressable>

                        <Pressable
                          onPress={() => removePendingImage(item.tempId)}
                          style={styles.thumbnailDeleteBadge}
                        >
                          <Text style={styles.thumbnailDeleteText}>×</Text>
                        </Pressable>

                        <Text
                          style={styles.thumbnailCaption}
                          numberOfLines={1}
                        >
                          {item.fileName}
                        </Text>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}

              {!!modalError && (
                <Text style={styles.modalErrorText}>{modalError}</Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  style={styles.cancelButton}
                  onPress={closePaymentModal}
                  disabled={saving}
                >
                  <Text style={styles.cancelButtonText}>ยกเลิก</Text>
                </Pressable>

                <Pressable
                  style={styles.primaryButton}
                  onPress={savePayment}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color="#000000" />
                  ) : (
                    <Text style={styles.buttonText}>บันทึก</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={previewImage !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewImage(null)}
      >
        <View style={styles.previewOverlay}>
          <View style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.previewFileName} numberOfLines={1}>
                  {previewImage?.fileName}
                </Text>
                <Text style={styles.muted}>
                  {previewImage ? formatFileSize(previewImage.size) : ''}
                  {previewImage?.createdAt
                    ? ` · ${formatDate(previewImage.createdAt)}`
                    : ''}
                  {previewImage?.isPending ? ' · รอการบันทึก' : ''}
                </Text>
              </View>

              <Pressable
                onPress={() => setPreviewImage(null)}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ปิด</Text>
              </Pressable>
            </View>

            {previewImage?.url ? (
              <View style={styles.previewImageBox}>
                <Image
                  source={{ uri: previewImage.url }}
                  style={styles.previewFullImage}
                  resizeMode="contain"
                />
              </View>
            ) : null}

            {previewImage &&
              !previewImage.isPending &&
              previewImage.imageId != null &&
              previewImage.paymentId != null && (
                <View style={styles.previewFooter}>
                  <Pressable
                    onPress={() => {
                      const paymentImgs =
                        imagesByPaymentId[previewImage.paymentId!] ?? [];
                      const found = paymentImgs.find(
                        (item) => item.id === previewImage.imageId,
                      );
                      if (found) {
                        setDeleteImageTarget(found);
                      }
                    }}
                    style={styles.deleteConfirmButton}
                  >
                    <Text style={styles.deleteConfirmButtonText}>ลบรูปภาพนี้</Text>
                  </Pressable>
                </View>
              )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={deletePaymentTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeletePaymentTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.sectionTitle}>
              {isLending
                ? 'ยืนยันการลบประวัติการรับเงินคืน'
                : 'ยืนยันการลบประวัติการชำระ'}
            </Text>
            <Text style={styles.confirmText}>
              ต้องการลบรายการ
              {isLending ? 'รับเงินคืน ' : 'ชำระ '}
              {deletePaymentTarget
                ? `${formatMoney(deletePaymentTarget.amount)} บาท`
                : ''}{' '}
              หรือไม่?
            </Text>
            <Text style={styles.confirmWarning}>
              รูปภาพหลักฐานและไฟล์แนบทั้งหมดของรายการนี้จะถูกลบไปด้วย
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setDeletePaymentTarget(null)}
                disabled={deleting}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                style={styles.deleteConfirmButton}
                onPress={handleConfirmDeletePayment}
                disabled={deleting}
              >
                {deleting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.deleteConfirmButtonText}>ยืนยันลบ</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={deleteImageTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteImageTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.sectionTitle}>ยืนยันการลบรูปภาพหลักฐาน</Text>
            <Text style={styles.confirmText}>
              ต้องการลบรูปภาพ "{deleteImageTarget?.fileName}" หรือไม่?
            </Text>
            <Text style={styles.confirmWarning}>
              ไฟล์แนบจะถูกลบออกจากอุปกรณ์ถาวร
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() => setDeleteImageTarget(null)}
                disabled={deleting}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                style={styles.deleteConfirmButton}
                onPress={handleConfirmDeleteImage}
                disabled={deleting}
              >
                {deleting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.deleteConfirmButtonText}>ยืนยันลบ</Text>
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
    maxWidth: 850,
    alignSelf: 'center',
    padding: 20,
    paddingTop: '10%',
    paddingBottom: 48,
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
    color: COLORS.primary,
    fontSize: 14,
    marginBottom: 20,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 8,
  },
  heading: {
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '700',
  },
  dirBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dirBadgeDebt: {
    borderColor: 'rgba(244, 63, 94, 0.4)',
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
  },
  dirBadgeLending: {
    borderColor: 'rgba(232, 204, 111, 0.45)',
    backgroundColor: 'rgba(232, 204, 111, 0.12)',
  },
  dirBadgeText: {
    fontSize: 11,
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
    marginTop: 14,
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
    marginTop: 20,
    marginBottom: 26,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryLabel: {
    color: COLORS.muted,
    fontSize: 12,
  },
  remainingAmount: {
    color: COLORS.text,
    fontSize: 32,
    fontWeight: '600',
    marginTop: 8,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 18,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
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
  progressBackground: {
    height: 5,
    borderRadius: 999,
    backgroundColor: COLORS.input,
    overflow: 'hidden',
    marginTop: 8,
  },
  progressFill: {
    height: 5,
    borderRadius: 999,
    backgroundColor: COLORS.green,
  },
  progressText: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'right',
    marginTop: 8,
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.45,
  },
  buttonText: {
    color: '#000000',
    fontWeight: '700',
    fontSize: 13,
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
  },
  paymentCard: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  paymentTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  paymentAmount: {
    color: COLORS.green,
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 5,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  smallButton: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: COLORS.input,
  },
  editText: {
    color: COLORS.primary,
    fontSize: 12,
  },
  deleteText: {
    color: COLORS.red,
    fontSize: 12,
  },
  paymentNote: {
    color: COLORS.text,
    fontSize: 13,
    marginTop: 12,
  },
  imagesSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  imagesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  imagesTitle: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  addImageButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    minWidth: 74,
    alignItems: 'center',
  },
  addImageButtonText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  noImagesText: {
    color: COLORS.muted,
    fontSize: 12,
    opacity: 0.75,
  },
  thumbnailRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 2,
  },
  thumbnailCard: {
    width: 92,
    position: 'relative',
  },
  thumbnailImage: {
    width: 92,
    height: 92,
    borderRadius: 10,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  brokenThumbnail: {
    width: 92,
    height: 92,
    borderRadius: 10,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: '#7F1D1D',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 6,
  },
  brokenThumbnailText: {
    color: COLORS.red,
    fontSize: 11,
    textAlign: 'center',
  },
  thumbnailDeleteBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0, 0, 0, 0.86)',
    borderWidth: 1,
    borderColor: COLORS.red,
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbnailDeleteText: {
    color: COLORS.red,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 16,
  },
  thumbnailCaption: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 5,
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
  confirmWarning: {
    color: COLORS.red,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  label: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 18,
    marginBottom: 8,
  },
  labelNoMargin: {
    color: COLORS.muted,
    fontSize: 13,
  },
  subLabel: {
    color: COLORS.muted,
    fontSize: 12,
    marginBottom: 8,
  },
  input: {
    backgroundColor: COLORS.input,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontSize: 15,
  },
  noteInput: {
    minHeight: 85,
    textAlignVertical: 'top',
  },
  modalImagesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 10,
    gap: 8,
  },
  modalImagesBlock: {
    marginTop: 6,
    marginBottom: 8,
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
    marginTop: 24,
  },
  cancelButton: {
    backgroundColor: '#18181D',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    color: COLORS.text,
    fontWeight: '600',
    fontSize: 13,
  },
  deleteConfirmButton: {
    backgroundColor: '#BE123C',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  quickFillChip: {
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: 'rgba(232, 204, 111, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 111, 0.35)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quickFillChipText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  dateHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 8,
  },
  todayChip: {
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  todayChipText: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: '700',
  },
  previewOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  previewCard: {
    width: '100%',
    maxWidth: 760,
    maxHeight: '92%',
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 14,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  previewFileName: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 3,
  },
  previewImageBox: {
    width: '100%',
    height: 420,
    backgroundColor: COLORS.input,
    borderRadius: 12,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewFullImage: {
    width: '100%',
    height: '100%',
  },
  previewFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
});

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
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

import {
  addNote,
  editNote,
  getNoteCategories,
  getNotes,
  removeNote,
} from '../../src/services/notes';

import {
  addAttachment,
  createAttachmentUrl,
  getAttachmentsForOwner,
  removeAttachment,
  revokeAttachmentUrl,
} from '../../src/services/attachments';

import type { NoteCategoryRecord, NoteRecord } from '../../src/db/schema';

type CategoryFilter = 'all' | 'uncategorized' | number;

const COLORS = {
  background: '#000000',
  card: '#0B0B0E',
  input: '#111115',
  border: 'rgba(255, 255, 255, 0.07)',
  text: '#F5F5F7',
  muted: '#8E8E98',
  purple: '#C4B5FD',
  blue: '#93C5FD',
  green: '#34D399',
  red: '#F43F5E',
  gold: '#E8CC6F',
};

interface NoteAttachmentItem {
  id: number;
  noteId: number;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  isImage: boolean;
  objectUrl: string | null;
}

interface PendingAttachment {
  tempId: string;
  file: File;
  fileName: string;
  mimeType: string;
  size: number;
  isImage: boolean;
  previewUrl: string | null;
}

interface PreviewImageState {
  attachmentId: number | null;
  noteId: number | null;
  url: string;
  fileName: string;
  size: number;
  createdAt?: string;
  isPending: boolean;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(value: string): string {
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

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function openWebFilePicker(onFilesSelected: (files: File[]) => void): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return false;
  }

  const input = document.createElement('input');
  input.type = 'file';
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

function triggerWebDownload(url: string, fileName: string) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function NotesScreen() {
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [categories, setCategories] = useState<NoteCategoryRecord[]>([]);
  const [attachmentsByNoteId, setAttachmentsByNoteId] = useState<
    Record<number, NoteAttachmentItem[]>
  >({});

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [screenError, setScreenError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Read / detail modal
  const [viewingNoteId, setViewingNoteId] = useState<number | null>(null);

  // Add / Edit modal
  const [formVisible, setFormVisible] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteRecord | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<PendingAttachment[]>([]);

  // Preview & Delete modals
  const [previewImage, setPreviewImage] = useState<PreviewImageState | null>(
    null,
  );
  const [deleteNoteTarget, setDeleteNoteTarget] = useState<NoteRecord | null>(
    null,
  );
  const [deleteAttachmentTarget, setDeleteAttachmentTarget] =
    useState<NoteAttachmentItem | null>(null);

  const hasLoadedOnceRef = useRef(false);
  const loadedUrlsRef = useRef<string[]>([]);
  const pendingUrlsRef = useRef<string[]>([]);

  const revokeLoadedUrls = useCallback(() => {
    for (const url of loadedUrlsRef.current) {
      revokeAttachmentUrl(url);
    }
    loadedUrlsRef.current = [];
  }, []);

  const clearPendingFiles = useCallback(() => {
    for (const url of pendingUrlsRef.current) {
      revokeAttachmentUrl(url);
    }
    pendingUrlsRef.current = [];
    setPendingFiles([]);
  }, []);

  useEffect(() => {
    return () => {
      revokeLoadedUrls();
      for (const url of pendingUrlsRef.current) {
        revokeAttachmentUrl(url);
      }
      pendingUrlsRef.current = [];
    };
  }, [revokeLoadedUrls]);

  const loadData = useCallback(
    async (isRefresh = false, silent = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }

      setScreenError(null);

      try {
        const [loadedNotes, loadedCategories] = await Promise.all([
          getNotes(),
          getNoteCategories(),
        ]);

        const nextUrls: string[] = [];
        const nextAttachmentsMap: Record<number, NoteAttachmentItem[]> = {};

        await Promise.all(
          loadedNotes.map(async (note) => {
            if (note.id == null) return;
            const records = await getAttachmentsForOwner('note', note.id);

            const items: NoteAttachmentItem[] = [];
            for (const att of records) {
              if (att.id == null) continue;
              let objectUrl: string | null = null;
              if (att.blob instanceof Blob && att.blob.size > 0) {
                try {
                  objectUrl = createAttachmentUrl(att.blob);
                  nextUrls.push(objectUrl);
                } catch {
                  objectUrl = null;
                }
              }

              items.push({
                id: att.id,
                noteId: note.id,
                fileName: att.fileName,
                mimeType: att.mimeType,
                size: att.size,
                createdAt: att.createdAt,
                isImage: att.mimeType.startsWith('image/'),
                objectUrl,
              });
            }

            nextAttachmentsMap[note.id] = items;
          }),
        );

        revokeLoadedUrls();
        loadedUrlsRef.current = nextUrls;

        setNotes(loadedNotes);
        setCategories(loadedCategories);
        setAttachmentsByNoteId(nextAttachmentsMap);
        hasLoadedOnceRef.current = true;
      } catch (err) {
        console.error('Load notes error:', err);
        setScreenError(
          err instanceof Error ? err.message : 'ไม่สามารถโหลดโน้ตได้',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [revokeLoadedUrls],
  );

  useFocusEffect(
    useCallback(() => {
      void loadData(false, hasLoadedOnceRef.current);
    }, [loadData]),
  );

  const categoryNameById = useMemo(() => {
    const map: Record<number, string> = {};
    for (const cat of categories) {
      if (cat.id != null) {
        map[cat.id] = cat.name;
      }
    }
    return map;
  }, [categories]);

  const uncategorizedCount = useMemo(
    () => notes.filter((n) => n.categoryId == null).length,
    [notes],
  );

  const filteredNotes = useMemo(() => {
    const keyword = searchQuery.trim().toLocaleLowerCase();

    return notes.filter((note) => {
      if (categoryFilter === 'uncategorized') {
        if (note.categoryId != null) return false;
      } else if (typeof categoryFilter === 'number') {
        if (note.categoryId !== categoryFilter) return false;
      }

      if (!keyword) return true;

      const catName =
        note.categoryId != null ? categoryNameById[note.categoryId] ?? '' : '';

      return (
        note.title.toLocaleLowerCase().includes(keyword) ||
        note.content.toLocaleLowerCase().includes(keyword) ||
        catName.toLocaleLowerCase().includes(keyword)
      );
    });
  }, [notes, searchQuery, categoryFilter, categoryNameById]);

  const viewingNote = useMemo(
    () => notes.find((n) => n.id === viewingNoteId) ?? null,
    [notes, viewingNoteId],
  );

  const viewingAttachments =
    viewingNote?.id != null ? attachmentsByNoteId[viewingNote.id] ?? [] : [];

  const editingExistingAttachments =
    editingNote?.id != null ? attachmentsByNoteId[editingNote.id] ?? [] : [];

  function handleBack() {
    router.navigate('/life-notes' as never);
  }

  function closeForm() {
    if (saving) return;
    clearPendingFiles();
    setCategoryDropdownOpen(false);
    setModalError(null);
    setFormVisible(false);
  }

  function openAddModal() {
    clearPendingFiles();
    setEditingNote(null);
    setTitle('');
    setContent('');
    setCategoryId(typeof categoryFilter === 'number' ? categoryFilter : null);
    setCategoryDropdownOpen(false);
    setModalError(null);
    setFormVisible(true);
  }

  function openEditModal(note: NoteRecord) {
    clearPendingFiles();
    setViewingNoteId(null);
    setEditingNote(note);
    setTitle(note.title);
    setContent(note.content);
    setCategoryId(note.categoryId);
    setCategoryDropdownOpen(false);
    setModalError(null);
    setFormVisible(true);
  }

  function handlePickAttachments() {
    setModalError(null);

    const opened = openWebFilePicker((files) => {
      if (files.length === 0) return;

      const nextPending: PendingAttachment[] = [];
      let emptyCount = 0;

      for (const file of files) {
        if (!(file instanceof Blob) || file.size <= 0) {
          emptyCount += 1;
          continue;
        }

        const mimeType = file.type?.trim() || 'application/octet-stream';
        const isImage = mimeType.startsWith('image/');
        let previewUrl: string | null = null;

        if (isImage) {
          try {
            previewUrl = createAttachmentUrl(file);
            pendingUrlsRef.current.push(previewUrl);
          } catch {
            previewUrl = null;
          }
        }

        nextPending.push({
          tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          file,
          fileName: file.name?.trim() || `attachment-${Date.now()}`,
          mimeType,
          size: file.size,
          isImage,
          previewUrl,
        });
      }

      if (emptyCount > 0) {
        setModalError(`ข้าม ${emptyCount} ไฟล์ที่ไม่มีข้อมูล`);
      }

      if (nextPending.length > 0) {
        setPendingFiles((prev) => [...prev, ...nextPending]);
      }
    });

    if (!opened) {
      setModalError('การเลือกไฟล์แนบรองรับการใช้งานบนเบราว์เซอร์ PWA');
    }
  }

  function removePendingFile(tempId: string) {
    setPendingFiles((prev) => {
      const target = prev.find((item) => item.tempId === tempId);
      if (target?.previewUrl) {
        revokeAttachmentUrl(target.previewUrl);
        pendingUrlsRef.current = pendingUrlsRef.current.filter(
          (url) => url !== target.previewUrl,
        );
      }
      return prev.filter((item) => item.tempId !== tempId);
    });
  }

  async function handleSaveNote() {
    if (saving) return;
    setModalError(null);

    const cleanTitle = title.trim();
    const cleanContent = content.trim();

    if (!cleanTitle) {
      setModalError('กรุณาระบุหัวข้อโน้ต');
      return;
    }

    if (!cleanContent) {
      setModalError('กรุณาระบุเนื้อหาโน้ต');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        title: cleanTitle,
        content: cleanContent,
        categoryId,
      };

      let savedNoteId: number | null = editingNote?.id ?? null;

      if (editingNote?.id != null) {
        await editNote(editingNote.id, payload);
        savedNoteId = editingNote.id;
      } else {
        savedNoteId = await addNote(payload);
      }

      if (savedNoteId != null && pendingFiles.length > 0) {
        try {
          for (const item of pendingFiles) {
            await addAttachment({
              ownerType: 'note',
              ownerId: savedNoteId,
              fileName: item.fileName,
              mimeType: item.mimeType,
              blob: item.file,
            });
          }
        } catch (attErr) {
          clearPendingFiles();
          setFormVisible(false);
          await loadData(true);
          setScreenError(
            attErr instanceof Error
              ? `บันทึกโน้ตแล้ว แต่แนบไฟล์บางรายการไม่สำเร็จ: ${attErr.message}`
              : 'บันทึกโน้ตแล้ว แต่แนบไฟล์บางรายการไม่สำเร็จ',
          );
          return;
        }
      }

      clearPendingFiles();
      setFormVisible(false);
      await loadData(true);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกโน้ตได้',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDeleteNote() {
    if (deleteNoteTarget?.id == null || deleting) return;

    setDeleting(true);
    setScreenError(null);

    try {
      const deletedId = deleteNoteTarget.id;
      await removeNote(deletedId);
      setDeleteNoteTarget(null);
      if (viewingNoteId === deletedId) {
        setViewingNoteId(null);
      }
      await loadData(true);
    } catch (err) {
      setDeleteNoteTarget(null);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถลบโน้ตได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  async function handleConfirmDeleteAttachment() {
    if (!deleteAttachmentTarget || deleting) return;

    setDeleting(true);
    setScreenError(null);

    try {
      const deletedId = deleteAttachmentTarget.id;
      await removeAttachment(deletedId);
      setDeleteAttachmentTarget(null);

      if (previewImage?.attachmentId === deletedId) {
        setPreviewImage(null);
      }

      await loadData(true);
    } catch (err) {
      setDeleteAttachmentTarget(null);
      setScreenError(
        err instanceof Error ? err.message : 'ไม่สามารถลบไฟล์แนบได้',
      );
    } finally {
      setDeleting(false);
    }
  }

  const selectedCategoryName =
    categoryId != null ? categoryNameById[categoryId] ?? 'ไม่ระบุหมวดหมู่' : 'ไม่ระบุหมวดหมู่';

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
        <View style={styles.topNavRow}>
          <Pressable onPress={handleBack} style={styles.backButton}>
            <Text style={styles.backText}>‹ กลับไปหน้าบันทึกชีวิต</Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/note-categories' as never)}
            style={styles.manageCatButton}
          >
            <Text style={styles.manageCatText}>▦ จัดการหมวดหมู่</Text>
          </Pressable>
        </View>

        <Text style={styles.eyebrow}>LIFE NOTES</Text>
        <Text style={styles.title}>โน้ตส่วนตัว</Text>
        <Text style={styles.subtitle}>
          จดบันทึก จัดหมวดหมู่ ค้นหา และแนบไฟล์ไว้ในอุปกรณ์ของคุณ
        </Text>

        {!!screenError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{screenError}</Text>
            <Pressable onPress={() => setScreenError(null)}>
              <Text style={styles.dismissErrorText}>ปิด</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.searchBox}>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="ค้นหาหัวข้อ เนื้อหา หรือหมวดหมู่..."
            placeholderTextColor={COLORS.muted}
            style={styles.searchInput}
          />
          {searchQuery !== '' && (
            <Pressable
              onPress={() => setSearchQuery('')}
              style={styles.clearSearchButton}
            >
              <Text style={styles.clearSearchText}>✕</Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Pressable
            onPress={() => setCategoryFilter('all')}
            style={[
              styles.filterButton,
              categoryFilter === 'all' && styles.filterButtonActive,
            ]}
          >
            <Text
              style={[
                styles.filterText,
                categoryFilter === 'all' && styles.filterTextActive,
              ]}
            >
              ทั้งหมด ({notes.length})
            </Text>
          </Pressable>

          {categories.map((cat) => {
            if (cat.id == null) return null;
            const active = categoryFilter === cat.id;
            const count = notes.filter((n) => n.categoryId === cat.id).length;

            return (
              <Pressable
                key={cat.id}
                onPress={() => setCategoryFilter(cat.id!)}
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
                  {cat.name} ({count})
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => setCategoryFilter('uncategorized')}
            style={[
              styles.filterButton,
              categoryFilter === 'uncategorized' && styles.filterButtonActive,
            ]}
          >
            <Text
              style={[
                styles.filterText,
                categoryFilter === 'uncategorized' && styles.filterTextActive,
              ]}
            >
              ไม่ระบุหมวดหมู่ ({uncategorizedCount})
            </Text>
          </Pressable>
        </ScrollView>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            รายการโน้ต ({filteredNotes.length})
          </Text>

          <Pressable onPress={openAddModal} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>+ เพิ่มโน้ต</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator
            color={COLORS.purple}
            size="large"
            style={styles.loader}
          />
        ) : filteredNotes.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              {searchQuery.trim()
                ? 'ไม่พบโน้ตที่ตรงกับคำค้นหา'
                : 'ยังไม่มีโน้ตในหมวดหมู่นี้'}
            </Text>
            <Text style={styles.emptyText}>
              {searchQuery.trim()
                ? 'ลองเปลี่ยนคำค้นหาหรือเลือกหมวดหมู่ทั้งหมด'
                : 'กดปุ่ม "+ เพิ่มโน้ต" เพื่อเริ่มจดบันทึก'}
            </Text>
          </View>
        ) : (
          filteredNotes.map((note) => {
            const noteAtts =
              note.id != null ? attachmentsByNoteId[note.id] ?? [] : [];
            const catLabel =
              note.categoryId != null ? categoryNameById[note.categoryId] : null;
            const imageAtts = noteAtts.filter((a) => a.isImage && a.objectUrl);

            return (
              <Pressable
                key={note.id}
                style={styles.noteCard}
                onPress={() => {
                  if (note.id != null) setViewingNoteId(note.id);
                }}
              >
                <View style={styles.noteTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.noteTitle}>{note.title}</Text>
                    <View style={styles.noteMetaRow}>
                      <Text style={styles.noteDate}>
                        {formatDate(note.updatedAt)}
                      </Text>
                      {catLabel && (
                        <View style={styles.categoryBadge}>
                          <Text style={styles.categoryBadgeText}>
                            {catLabel}
                          </Text>
                        </View>
                      )}
                      {noteAtts.length > 0 && (
                        <Text style={styles.attachCountText}>
                          📎 {noteAtts.length} ไฟล์แนบ
                        </Text>
                      )}
                    </View>
                  </View>

                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={(event) => {
                        event.stopPropagation();
                        openEditModal(note);
                      }}
                      style={styles.smallButton}
                    >
                      <Text style={styles.editText}>แก้ไข</Text>
                    </Pressable>

                    <Pressable
                      onPress={(event) => {
                        event.stopPropagation();
                        setDeleteNoteTarget(note);
                      }}
                      style={styles.smallButton}
                    >
                      <Text style={styles.deleteText}>ลบ</Text>
                    </Pressable>
                  </View>
                </View>

                <Text style={styles.noteExcerpt} numberOfLines={3}>
                  {note.content}
                </Text>

                {imageAtts.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.cardThumbRow}
                  >
                    {imageAtts.slice(0, 5).map((img) => (
                      <Image
                        key={img.id}
                        source={{ uri: img.objectUrl! }}
                        style={styles.cardThumbImage}
                        resizeMode="cover"
                      />
                    ))}
                  </ScrollView>
                )}
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Read / Detail Modal */}
      <Modal
        visible={viewingNote !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setViewingNoteId(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.detailModalCard}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle} numberOfLines={2}>
                  {viewingNote?.title}
                </Text>
                <Pressable onPress={() => setViewingNoteId(null)}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              {viewingNote && (
                <>
                  <View style={styles.noteMetaRow}>
                    <Text style={styles.noteDate}>
                      อัปเดตล่าสุด {formatDateTime(viewingNote.updatedAt)}
                    </Text>
                    {viewingNote.categoryId != null &&
                      categoryNameById[viewingNote.categoryId] && (
                        <View style={styles.categoryBadge}>
                          <Text style={styles.categoryBadgeText}>
                            {categoryNameById[viewingNote.categoryId]}
                          </Text>
                        </View>
                      )}
                  </View>

                  <View style={styles.detailContentBox}>
                    <Text style={styles.detailContentText}>
                      {viewingNote.content}
                    </Text>
                  </View>

                  <Text style={styles.fieldLabel}>
                    ไฟล์แนบ ({viewingAttachments.length})
                  </Text>

                  {viewingAttachments.length === 0 ? (
                    <Text style={styles.muted}>ไม่มีไฟล์แนบ</Text>
                  ) : (
                    <View style={styles.attachmentList}>
                      {viewingAttachments.map((att) =>
                        att.isImage && att.objectUrl ? (
                          <View key={att.id} style={styles.attachmentImageRow}>
                            <Pressable
                              onPress={() =>
                                setPreviewImage({
                                  attachmentId: att.id,
                                  noteId: att.noteId,
                                  url: att.objectUrl!,
                                  fileName: att.fileName,
                                  size: att.size,
                                  createdAt: att.createdAt,
                                  isPending: false,
                                })
                              }
                            >
                              <Image
                                source={{ uri: att.objectUrl }}
                                style={styles.detailThumb}
                                resizeMode="cover"
                              />
                            </Pressable>

                            <View style={{ flex: 1 }}>
                              <Text
                                style={styles.attachFileName}
                                numberOfLines={1}
                              >
                                {att.fileName}
                              </Text>
                              <Text style={styles.attachFileMeta}>
                                {formatFileSize(att.size)} · แตะรูปเพื่อขยาย
                              </Text>
                            </View>

                            <Pressable
                              onPress={() => setDeleteAttachmentTarget(att)}
                              style={styles.smallButton}
                            >
                              <Text style={styles.deleteText}>ลบ</Text>
                            </Pressable>
                          </View>
                        ) : (
                          <View key={att.id} style={styles.attachmentFileRow}>
                            <View style={{ flex: 1 }}>
                              <Text
                                style={styles.attachFileName}
                                numberOfLines={1}
                              >
                                📎 {att.fileName}
                              </Text>
                              <Text style={styles.attachFileMeta}>
                                {formatFileSize(att.size)}
                              </Text>
                            </View>

                            {att.objectUrl && Platform.OS === 'web' && (
                              <Pressable
                                onPress={() =>
                                  triggerWebDownload(
                                    att.objectUrl!,
                                    att.fileName,
                                  )
                                }
                                style={styles.smallButton}
                              >
                                <Text style={styles.editText}>ดาวน์โหลด</Text>
                              </Pressable>
                            )}

                            <Pressable
                              onPress={() => setDeleteAttachmentTarget(att)}
                              style={styles.smallButton}
                            >
                              <Text style={styles.deleteText}>ลบ</Text>
                            </Pressable>
                          </View>
                        ),
                      )}
                    </View>
                  )}

                  <View style={styles.modalActions}>
                    <Pressable
                      onPress={() => setDeleteNoteTarget(viewingNote)}
                      style={styles.deleteOutlineButton}
                    >
                      <Text style={styles.deleteText}>ลบโน้ต</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => openEditModal(viewingNote)}
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>แก้ไขโน้ต</Text>
                    </Pressable>
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add / Edit Note Modal */}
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
                  {editingNote ? 'แก้ไขโน้ต' : 'เพิ่มโน้ตใหม่'}
                </Text>
                <Pressable onPress={closeForm} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>หัวข้อโน้ต *</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="ระบุหัวข้อโน้ต"
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>หมวดหมู่โน้ต</Text>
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
                    categoryId === null && { color: COLORS.muted },
                  ]}
                >
                  {selectedCategoryName}
                </Text>
                <Text style={styles.dropdownChevron}>
                  {categoryDropdownOpen ? '▴' : '▾'}
                </Text>
              </Pressable>

              {categoryDropdownOpen && (
                <View style={styles.dropdownMenu}>
                  {categories.map((cat) => {
                    const active = categoryId === cat.id;
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => {
                          setCategoryId(cat.id ?? null);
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
                          {cat.name}
                        </Text>
                        {active && <Text style={styles.dropdownCheck}>✓</Text>}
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

              <Text style={styles.fieldLabel}>เนื้อหา *</Text>
              <TextInput
                value={content}
                onChangeText={setContent}
                placeholder="พิมพ์ข้อความหรือรายละเอียดที่ต้องการบันทึก..."
                placeholderTextColor={COLORS.muted}
                multiline
                textAlignVertical="top"
                style={[styles.input, styles.contentInput]}
              />

              <View style={styles.attachHeaderRow}>
                <Text style={styles.fieldLabelInline}>
                  ไฟล์แนบ (รูปภาพ / เอกสาร)
                </Text>
                <Pressable
                  onPress={handlePickAttachments}
                  disabled={saving}
                  style={styles.addAttachButton}
                >
                  <Text style={styles.addAttachButtonText}>+ แนบไฟล์</Text>
                </Pressable>
              </View>

              {editingExistingAttachments.length > 0 && (
                <View style={styles.attachBlock}>
                  <Text style={styles.subLabel}>
                    ไฟล์ที่บันทึกไว้แล้ว ({editingExistingAttachments.length})
                  </Text>
                  {editingExistingAttachments.map((att) => (
                    <View key={att.id} style={styles.attachmentFileRow}>
                      {att.isImage && att.objectUrl ? (
                        <Pressable
                          onPress={() =>
                            setPreviewImage({
                              attachmentId: att.id,
                              noteId: att.noteId,
                              url: att.objectUrl!,
                              fileName: att.fileName,
                              size: att.size,
                              createdAt: att.createdAt,
                              isPending: false,
                            })
                          }
                        >
                          <Image
                            source={{ uri: att.objectUrl }}
                            style={styles.miniThumb}
                            resizeMode="cover"
                          />
                        </Pressable>
                      ) : null}

                      <View style={{ flex: 1 }}>
                        <Text style={styles.attachFileName} numberOfLines={1}>
                          {att.fileName}
                        </Text>
                        <Text style={styles.attachFileMeta}>
                          {formatFileSize(att.size)}
                        </Text>
                      </View>

                      <Pressable
                        onPress={() => setDeleteAttachmentTarget(att)}
                        style={styles.smallButton}
                      >
                        <Text style={styles.deleteText}>ลบ</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}

              {pendingFiles.length > 0 && (
                <View style={styles.attachBlock}>
                  <Text style={styles.subLabel}>
                    ไฟล์ใหม่ที่รอการบันทึก ({pendingFiles.length})
                  </Text>
                  {pendingFiles.map((item) => (
                    <View key={item.tempId} style={styles.attachmentFileRow}>
                      {item.isImage && item.previewUrl ? (
                        <Pressable
                          onPress={() =>
                            setPreviewImage({
                              attachmentId: null,
                              noteId: null,
                              url: item.previewUrl!,
                              fileName: item.fileName,
                              size: item.size,
                              isPending: true,
                            })
                          }
                        >
                          <Image
                            source={{ uri: item.previewUrl }}
                            style={styles.miniThumb}
                            resizeMode="cover"
                          />
                        </Pressable>
                      ) : null}

                      <View style={{ flex: 1 }}>
                        <Text style={styles.attachFileName} numberOfLines={1}>
                          {item.fileName}
                        </Text>
                        <Text style={styles.attachFileMeta}>
                          {formatFileSize(item.size)} · รอการบันทึก
                        </Text>
                      </View>

                      <Pressable
                        onPress={() => removePendingFile(item.tempId)}
                        style={styles.smallButton}
                      >
                        <Text style={styles.deleteText}>เอาออก</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}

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
                  onPress={() => void handleSaveNote()}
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
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Image Preview Lightbox Modal */}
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

            {previewImage && !previewImage.isPending && (
              <View style={styles.previewFooter}>
                {Platform.OS === 'web' && (
                  <Pressable
                    onPress={() =>
                      triggerWebDownload(
                        previewImage.url,
                        previewImage.fileName,
                      )
                    }
                    style={styles.cancelButton}
                  >
                    <Text style={styles.cancelButtonText}>ดาวน์โหลด</Text>
                  </Pressable>
                )}

                {previewImage.attachmentId != null &&
                  previewImage.noteId != null && (
                    <Pressable
                      onPress={() => {
                        const list =
                          attachmentsByNoteId[previewImage.noteId!] ?? [];
                        const found = list.find(
                          (item) => item.id === previewImage.attachmentId,
                        );
                        if (found) setDeleteAttachmentTarget(found);
                      }}
                      style={styles.deleteConfirmButton}
                    >
                      <Text style={styles.deleteConfirmText}>ลบไฟล์นี้</Text>
                    </Pressable>
                  )}
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Delete Note Confirm Modal */}
      <Modal
        visible={deleteNoteTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteNoteTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>ยืนยันการลบโน้ต</Text>
            <Text style={styles.confirmText}>
              ต้องการลบโน้ต "{deleteNoteTarget?.title}" หรือไม่?
            </Text>
            <Text style={styles.confirmWarning}>
              ไฟล์แนบทั้งหมดของโน้ตนี้จะถูกลบออกไปด้วย
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeleteNoteTarget(null)}
                disabled={deleting}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleConfirmDeleteNote()}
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

      {/* Delete Attachment Confirm Modal */}
      <Modal
        visible={deleteAttachmentTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteAttachmentTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>ยืนยันการลบไฟล์แนบ</Text>
            <Text style={styles.confirmText}>
              ต้องการลบไฟล์ "{deleteAttachmentTarget?.fileName}" หรือไม่?
            </Text>
            <Text style={styles.confirmWarning}>
              ไฟล์แนบจะถูกลบออกจากอุปกรณ์ถาวร
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeleteAttachmentTarget(null)}
                disabled={deleting}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleConfirmDeleteAttachment()}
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
  topNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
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
  manageCatButton: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  manageCatText: {
    color: COLORS.gold,
    fontSize: 12,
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
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 14,
    paddingVertical: 11,
  },
  clearSearchButton: {
    padding: 6,
  },
  clearSearchText: {
    color: COLORS.muted,
    fontSize: 14,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 16,
  },
  filterButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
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
  noteCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
  },
  noteTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  noteTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  noteMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  noteDate: {
    color: COLORS.muted,
    fontSize: 11,
  },
  categoryBadge: {
    borderWidth: 1,
    borderColor: '#A78BFA66',
    backgroundColor: '#A78BFA1A',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  categoryBadgeText: {
    color: COLORS.purple,
    fontSize: 11,
    fontWeight: '700',
  },
  attachCountText: {
    color: COLORS.blue,
    fontSize: 11,
    fontWeight: '600',
  },
  noteExcerpt: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 10,
  },
  cardThumbRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  cardThumbImage: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 6,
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
  deleteOutlineButton: {
    borderWidth: 1,
    borderColor: '#7F1D1D',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  muted: {
    color: COLORS.muted,
    fontSize: 13,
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
    maxWidth: 540,
    maxHeight: '90%',
    backgroundColor: '#0D0D11',
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  detailModalCard: {
    width: '100%',
    maxWidth: 620,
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
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 8,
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
  detailContentBox: {
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
    marginTop: 14,
  },
  detailContentText: {
    color: COLORS.text,
    fontSize: 14,
    lineHeight: 22,
  },
  fieldLabel: {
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
  subLabel: {
    color: COLORS.muted,
    fontSize: 11,
    marginBottom: 6,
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
  contentInput: {
    minHeight: 130,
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
    borderColor: COLORS.purple,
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
    backgroundColor: '#A78BFA22',
  },
  dropdownItemText: {
    color: COLORS.text,
    fontSize: 14,
  },
  dropdownItemTextActive: {
    color: COLORS.purple,
    fontWeight: '700',
  },
  dropdownCheck: {
    color: COLORS.purple,
    fontSize: 14,
    fontWeight: '800',
  },
  attachHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
    gap: 8,
  },
  addAttachButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  addAttachButtonText: {
    color: COLORS.purple,
    fontSize: 12,
    fontWeight: '700',
  },
  attachBlock: {
    marginTop: 4,
    marginBottom: 8,
    gap: 8,
  },
  attachmentList: {
    gap: 8,
  },
  attachmentImageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 8,
  },
  attachmentFileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 9,
  },
  detailThumb: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: COLORS.card,
  },
  miniThumb: {
    width: 44,
    height: 44,
    borderRadius: 7,
    backgroundColor: COLORS.card,
  },
  attachFileName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
  },
  attachFileMeta: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 2,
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
  confirmWarning: {
    color: COLORS.red,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 8,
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
    gap: 10,
  },
});

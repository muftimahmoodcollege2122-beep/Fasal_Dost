// ─────────────────────────────────────────────────────────────────────────────
// mobile/screens/HistoryScreen.tsx
// Displays previous crop disease scans saved on the database (Clean Black & White)
// Identical to src/screens/HistoryScreen.tsx
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Modal,
} from 'react-native';
import {
  ArrowLeft,
  History,
  Trash2,
  AlertTriangle,
  Sprout,
  Leaf,
  CheckCircle2,
  Bug,
  Calendar,
  ChevronRight,
} from 'lucide-react-native';
import { Language, t } from '../utils/i18n';
import { getHistory, clearHistory, deleteHistoryItem, HistoryItem } from '../utils/store';

export function HistoryScreen({
  lang,
  onNavigate,
  onBack,
}: {
  lang: Language;
  onNavigate: (screen: string, params?: any) => void;
  onBack: () => void;
}) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const list = await getHistory();
      setItems(list);
      setLoading(false);
    })();
  }, []);

  const openItem = (item: HistoryItem) => {
    onNavigate('Result', {
      result: item.result || {},
      cropName: item.cropName || '',
      fromHistory: true,
    });
  };

  const handleDeleteItem = async (id: string) => {
    const ok = await deleteHistoryItem(id);
    if (ok) {
      setItems((prev) => prev.filter((i) => i.id !== id));
    }
  };

  const handleClearAll = async () => {
    await clearHistory();
    setItems([]);
    setClearConfirmOpen(false);
  };

  const formatDate = (iso: string) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return iso.split('T')[0] || '';
    }
  };

  const severityColor = (sev?: string) => {
    const s = sev?.toLowerCase();
    if (s === 'high' || s === 'critical') return '#0f172a';
    if (s === 'medium') return '#475569';
    return '#64748b';
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={onBack}>
          <ArrowLeft size={16} color="#334155" />
        </TouchableOpacity>

        <View style={styles.headerTitleRow}>
          <History size={16} color="#1e293b" />
          <Text style={styles.headerTitle}>{t('history', lang)}</Text>
        </View>

        {items.length > 0 ? (
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => setClearConfirmOpen(true)}
          >
            <Trash2 size={16} color="#334155" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {/* Clear Confirmation Modal */}
      <Modal
        visible={clearConfirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setClearConfirmOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconBox}>
              <AlertTriangle size={24} color="#0f172a" />
            </View>
            <Text style={styles.modalTitle}>{t('clearConfirm', lang)}</Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity style={styles.modalConfirmBtn} onPress={handleClearAll}>
                <Text style={styles.modalConfirmText}>{t('yes', lang)}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setClearConfirmOpen(false)}
              >
                <Text style={styles.modalCancelText}>{t('cancel', lang)}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Content */}
      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#94a3b8" />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIconBox}>
            <Sprout size={32} color="#94a3b8" />
          </View>
          <Text style={styles.emptyTitle}>{t('noHistory', lang)}</Text>
          <Text style={styles.emptyDesc}>{t('noHistoryDesc', lang)}</Text>
        </View>
      ) : (
        <View style={styles.listGap}>
          {items.map((item) => {
            const diseases = Array.isArray(item.result?.diseases) ? item.result.diseases : [];
            const firstDisease = diseases[0];
            const isHealthy = item.result?.is_healthy;

            return (
              <TouchableOpacity
                key={item.id}
                style={styles.card}
                onPress={() => openItem(item)}
                activeOpacity={0.85}
              >
                <View style={styles.thumbBox}>
                  <Leaf size={20} color="#94a3b8" />
                </View>

                <View style={styles.cardBody}>
                  <View style={styles.cardTitleRow}>
                    {isHealthy ? (
                      <>
                        <CheckCircle2 size={14} color="#1e293b" />
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {t('healthy', lang)}
                        </Text>
                      </>
                    ) : firstDisease ? (
                      <>
                        <Bug size={14} color="#1e293b" />
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {firstDisease.disease_name_en}
                        </Text>
                      </>
                    ) : (
                      <>
                        <Leaf size={14} color="#1e293b" />
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {t('diagnosis', lang)}
                        </Text>
                      </>
                    )}
                  </View>

                  {!isHealthy && firstDisease?.severity && (
                    <Text
                      style={[
                        styles.severityText,
                        { color: severityColor(firstDisease.severity) },
                      ]}
                    >
                      ● {t(firstDisease.severity, lang)}
                    </Text>
                  )}

                  {diseases.length > 1 && (
                    <Text style={styles.multiText}>
                      +{diseases.length - 1} {t('multipleDetected', lang)}
                    </Text>
                  )}

                  {item.cropName ? (
                    <View style={styles.metaRow}>
                      <Sprout size={12} color="#94a3b8" />
                      <Text style={styles.cropText} numberOfLines={1}>
                        {item.cropName}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.metaRow}>
                    <Calendar size={12} color="#94a3b8" />
                    <Text style={styles.dateText}>{formatDate(item.date)}</Text>
                  </View>
                </View>

                <View style={styles.rightActions}>
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => handleDeleteItem(item.id)}
                  >
                    <Trash2 size={16} color="#94a3b8" />
                  </TouchableOpacity>
                  <ChevronRight size={16} color="#cbd5e1" />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  content: { padding: 16, paddingBottom: 32, gap: 16, flexGrow: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    maxWidth: 320,
    width: '100%',
    padding: 20,
    alignItems: 'center',
    gap: 14,
  },
  modalIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a', textAlign: 'center' },
  modalBtnRow: { flexDirection: 'row', gap: 8, width: '100%' },
  modalConfirmBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    alignItems: 'center',
  },
  modalConfirmText: { color: '#ffffff', fontWeight: '700', fontSize: 12 },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  modalCancelText: { color: '#334155', fontWeight: '600', fontSize: 12 },
  loadingWrap: { paddingVertical: 80, alignItems: 'center', justifyContent: 'center' },
  emptyWrap: {
    paddingVertical: 80,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 8,
  },
  emptyIconBox: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#1e293b' },
  emptyDesc: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    maxWidth: 260,
    lineHeight: 18,
  },
  listGap: { gap: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  thumbBox: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, gap: 2 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a', flex: 1 },
  severityText: { fontSize: 12, fontWeight: '600' },
  multiText: { fontSize: 11, color: '#475569', fontWeight: '500' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  cropText: { fontSize: 12, color: '#475569' },
  dateText: { fontSize: 10, color: '#94a3b8' },
  rightActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  deleteBtn: { padding: 8 },
});

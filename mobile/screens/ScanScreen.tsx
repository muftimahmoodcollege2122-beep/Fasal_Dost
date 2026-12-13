// ─────────────────────────────────────────────────────────────────────────────
// mobile/screens/ScanScreen.tsx
// Crop selector & AI disease detection trigger screen (Clean Black & White)
// Identical to src/screens/ScanScreen.tsx
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  Modal,
  ActivityIndicator,
} from 'react-native';
import {
  ArrowLeft,
  Sparkles,
  Camera,
  RefreshCw,
  Sprout,
  ChevronDown,
  AlertCircle,
  X,
  Image as ImageIcon,
} from 'lucide-react-native';
import { Language, t, getLocalizedCrops } from '../utils/i18n';
import { getImage } from '../utils/store';
import { mobileApi } from '../utils/api';
import { useAppTheme } from '../utils/ThemeContext';

export function ScanScreen({
  lang,
  imageUri: propUri,
  imageBase64: propBase64,
  onNavigate,
  onBack,
  onPickImage,
  onCaptureImage,
}: {
  lang: Language;
  imageUri?: string | null;
  imageBase64?: string | null;
  onNavigate: (screen: string, params?: any) => void;
  onBack: () => void;
  onPickImage?: () => void;
  onCaptureImage?: () => void;
}) {
  const { palette } = useAppTheme();
  const storeImg = getImage();
  const imageUri = propUri || storeImg.uri;
  const imageBase64 = propBase64 || storeImg.base64;

  const [cropInput, setCropInput] = useState('');
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorType, setErrorType] = useState<'unclear' | 'non_plant' | 'general' | null>(null);

  const handleDetect = async () => {
    if (!imageUri || !imageBase64) {
      setErrorMsg(t('noImage', lang));
      setErrorType('general');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setErrorType(null);

    try {
      const result = await mobileApi.diagnostics.scan(imageBase64, cropInput, lang);
      onNavigate('Result', { result, cropName: cropInput });
    } catch (err: any) {
      if (
        err.code === 'UNCLEAR_IMAGE' ||
        err.message === 'UNCLEAR_IMAGE' ||
        err.message?.toLowerCase().includes('clear') ||
        err.message?.toLowerCase().includes('blurry')
      ) {
        setErrorType('unclear');
        setErrorMsg(err.message || t('imageBlurry', lang));
      } else if (
        err.code === 'NON_PLANT_IMAGE' ||
        err.message === 'NON_PLANT_IMAGE' ||
        err.message?.toLowerCase().includes('plant')
      ) {
        setErrorType('non_plant');
        setErrorMsg(err.message || t('imageNotPlant', lang));
      } else {
        setErrorType('general');
        setErrorMsg(err.message || t('networkError', lang));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header matching Web */}
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: palette.bg, borderColor: palette.border }]}
          onPress={onBack}
        >
          <ArrowLeft size={16} color={palette.iconColor} />
        </TouchableOpacity>

        <View style={styles.headerTitleRow}>
          <Sparkles size={16} color={palette.iconColor} />
          <Text style={[styles.headerTitle, { color: palette.text }]}>{t('analyzeBtn', lang)}</Text>
        </View>

        <View style={{ width: 40 }} />
      </View>

      {/* Crop Image Preview */}
      {imageUri ? (
        <TouchableOpacity
          style={[
            styles.previewBox,
            { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
          ]}
          onPress={() => setPhotoSheetOpen(true)}
          activeOpacity={0.9}
        >
          <Image source={{ uri: imageUri }} style={styles.previewImg} />
          <View style={styles.changeBar}>
            <RefreshCw size={14} color="#ffffff" />
            <Text style={styles.changeBarText}>{t('tapToChange', lang)}</Text>
          </View>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={[
            styles.emptyPreview,
            { backgroundColor: palette.surface, borderColor: palette.borderStrong },
          ]}
          onPress={() => setPhotoSheetOpen(true)}
          activeOpacity={0.8}
        >
          <Camera size={32} color={palette.textMuted} />
          <Text style={[styles.emptyPreviewText, { color: palette.textMuted }]}>
            {t('noImage', lang)}
          </Text>
        </TouchableOpacity>
      )}

      {/* Error Banner */}
      {errorMsg ? (
        <View
          style={[
            styles.errorBanner,
            { backgroundColor: palette.surface, borderColor: palette.borderStrong },
          ]}
        >
          <View style={[styles.errorIconBox, { backgroundColor: palette.btnBg }]}>
            <AlertCircle size={16} color={palette.btnText} />
          </View>
          <View style={styles.errorBody}>
            <Text style={[styles.errorTitle, { color: palette.text }]}>
              {errorType === 'unclear'
                ? t('imageNotClearTitle', lang)
                : errorType === 'non_plant'
                ? t('nonPlantDetected', lang)
                : t('noticeTitle', lang)}
            </Text>
            <Text style={[styles.errorDesc, { color: palette.textSecondary }]}>{errorMsg}</Text>
            <TouchableOpacity
              style={[styles.retakeBtn, { backgroundColor: palette.btnBg }]}
              onPress={() => setPhotoSheetOpen(true)}
            >
              <Camera size={14} color={palette.btnText} />
              <Text style={[styles.retakeBtnText, { color: palette.btnText }]}>
                {t('retakeClearPhoto', lang)}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Crop Selector Card */}
      <View
        style={[
          styles.cropCard,
          { backgroundColor: palette.bg, borderColor: palette.border },
        ]}
      >
        <View style={styles.cropLabelRow}>
          <Sprout size={16} color={palette.iconColor} />
          <Text style={[styles.cropLabel, { color: palette.text }]}>{t('selectCrop', lang)}</Text>
        </View>

        <TouchableOpacity
          style={[
            styles.selectorBtn,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
          onPress={() => setCropModalOpen(true)}
        >
          <Text
            style={
              cropInput
                ? [styles.selectorVal, { color: palette.text }]
                : [styles.selectorPH, { color: palette.textMuted }]
            }
          >
            {cropInput || t('cropHint', lang)}
          </Text>
          <ChevronDown size={16} color={palette.textMuted} />
        </TouchableOpacity>

        <Text style={[styles.manualHint, { color: palette.textMuted }]}>
          {t('typeManually', lang)}
        </Text>

        <TextInput
          style={[
            styles.manualInput,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              color: palette.text,
            },
          ]}
          value={cropInput}
          onChangeText={setCropInput}
          placeholder={t('cropHint', lang)}
          placeholderTextColor={palette.textMuted}
        />
      </View>

      {/* Detect Button */}
      <TouchableOpacity
        style={[styles.detectBtn, { backgroundColor: palette.btnBg }, loading && { opacity: 0.6 }]}
        onPress={handleDetect}
        disabled={loading}
        activeOpacity={0.85}
      >
        {loading ? (
          <View style={styles.btnInner}>
            <ActivityIndicator size="small" color={palette.btnText} />
            <Text style={[styles.detectBtnText, { color: palette.btnText }]}>
              {t('analyzing', lang)}...
            </Text>
          </View>
        ) : (
          <View style={styles.btnInner}>
            <Sparkles size={16} color={palette.btnText} />
            <Text style={[styles.detectBtnText, { color: palette.btnText }]}>
              {t('analyzeBtn', lang)}
            </Text>
          </View>
        )}
      </TouchableOpacity>

      {/* Photo Source Chooser Modal */}
      <Modal
        visible={photoSheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoSheetOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                {t('tapToChange', lang)}
              </Text>
              <TouchableOpacity
                style={[styles.closeModalBtn, { backgroundColor: palette.surfaceMuted }]}
                onPress={() => setPhotoSheetOpen(false)}
              >
                <X size={16} color={palette.iconMuted} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[styles.sheetOptionBtn, { backgroundColor: palette.btnBg }]}
              onPress={() => {
                setPhotoSheetOpen(false);
                if (onCaptureImage) onCaptureImage();
              }}
            >
              <Camera size={18} color={palette.btnText} />
              <Text style={[styles.sheetOptionWhite, { color: palette.btnText }]}>
                {t('takePhoto', lang)}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.sheetOptionSecondary,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
              onPress={() => {
                setPhotoSheetOpen(false);
                if (onPickImage) onPickImage();
              }}
            >
              <ImageIcon size={18} color={palette.iconColor} />
              <Text style={[styles.sheetOptionDark, { color: palette.text }]}>
                {t('uploadPhoto', lang)}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Crop Selection Modal */}
      <Modal
        visible={cropModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCropModalOpen(false)}
      >
        <View style={styles.modalOverlayBottom}>
          <View
            style={[
              styles.cropModalCard,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
              <View style={styles.cropLabelRow}>
                <Sprout size={16} color={palette.iconColor} />
                <Text style={[styles.modalTitle, { color: palette.text }]}>
                  {t('selectCrop', lang)}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.closeModalBtn, { backgroundColor: palette.surfaceMuted }]}
                onPress={() => setCropModalOpen(false)}
              >
                <X size={16} color={palette.iconMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.cropList}>
              {getLocalizedCrops(lang).map((crop) => (
                <TouchableOpacity
                  key={crop.en}
                  style={[styles.cropRow, { borderBottomColor: palette.border }]}
                  onPress={() => {
                    setCropInput(crop.name || crop.en);
                    setCropModalOpen(false);
                  }}
                >
                  <Text style={[styles.cropRowText, { color: palette.text }]}>
                    {crop.name || crop.en}
                  </Text>
                  <Text style={[styles.cropSelectHint, { color: palette.textMuted }]}>
                    {t('selectBtn', lang)}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  content: { padding: 16, paddingBottom: 32, gap: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  backBtn: {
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
  previewBox: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f1f5f9',
    height: 224,
    position: 'relative',
  },
  previewImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  changeBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  changeBarText: { color: '#ffffff', fontSize: 12, fontWeight: '600' },
  emptyPreview: {
    height: 176,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 8,
  },
  emptyPreviewText: { fontSize: 12, color: '#64748b', textAlign: 'center', maxWidth: 260 },
  errorBanner: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  errorIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBody: { flex: 1 },
  errorTitle: { fontSize: 12, fontWeight: '900', color: '#0f172a', marginBottom: 4 },
  errorDesc: { fontSize: 12, fontWeight: '600', color: '#334155', lineHeight: 18, marginBottom: 10 },
  retakeBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0f172a',
  },
  retakeBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 12 },
  cropCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    gap: 12,
  },
  cropLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cropLabel: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  selectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  selectorVal: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  selectorPH: { fontSize: 14, color: '#94a3b8' },
  manualHint: { fontSize: 12, color: '#64748b' },
  manualInput: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    fontSize: 14,
    color: '#0f172a',
  },
  detectBtn: {
    paddingVertical: 16,
    borderRadius: 16,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detectBtnText: { fontSize: 16, fontWeight: '800', color: '#ffffff' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 16,
  },
  modalOverlayBottom: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    gap: 10,
  },
  sheetOptionBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  sheetOptionWhite: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  sheetOptionSecondary: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  sheetOptionDark: { color: '#0f172a', fontWeight: '700', fontSize: 14 },
  cropModalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxHeight: '75%',
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    marginBottom: 8,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  closeModalBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropList: { flexGrow: 0 },
  cropRow: {
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cropRowText: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  cropSelectHint: { fontSize: 12, color: '#94a3b8' },
});

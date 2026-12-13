// ─────────────────────────────────────────────────────────────────────────────
// mobile/screens/ResultScreen.tsx
// Displays AI disease diagnosis result with multi-language TTS & share
// Clean Monochrome Black & White UI (Identical to src/screens/ResultScreen.tsx)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Share,
  ActivityIndicator,
} from 'react-native';
import { Audio } from 'expo-av';
import * as Speech from 'expo-speech';
import {
  ArrowLeft,
  Activity,
  Volume2,
  Square,
  Share2,
  CheckCircle2,
  Leaf,
  ShieldCheck,
  Bug,
  Search,
  Pill,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react-native';
import { Language, t, normalizeLanguage, getLocalizedCropName } from '../utils/i18n';
import { getImage, DetectionResult, DiseaseInfo } from '../utils/store';
import { mobileApi } from '../utils/api';
import { useAppTheme } from '../utils/ThemeContext';

export function ResultScreen({
  lang,
  result = {},
  cropName = '',
  fromHistory = false,
  onNavigate,
  onBack,
}: {
  lang: Language;
  result?: DetectionResult;
  cropName?: string;
  fromHistory?: boolean;
  onNavigate: (screen: string, params?: any) => void;
  onBack: () => void;
}) {
  const { palette } = useAppTheme();
  const { uri: storedUri } = getImage();
  const imageUri = fromHistory ? null : storedUri;
  const normLang = normalizeLanguage(lang);

  const [displayResult, setDisplayResult] = useState<DetectionResult>(result);
  const [isTranslating, setIsTranslating] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [shareToast, setShareToast] = useState(false);
  const soundRef = useRef<Audio.Sound | null>(null);
  const audioCacheRef = useRef<Map<string, { base64: string; mimeType: string }>>(new Map());

  useEffect(() => {
    setDisplayResult(result);
  }, [result]);

  useEffect(() => {
    if (!result || Object.keys(result).length === 0) return;
    const activeLang = normalizeLanguage(lang);
    const resultLang = normalizeLanguage(result.language);

    if (activeLang === 'en') {
      setDisplayResult(result);
      setIsTranslating(false);
      return;
    }

    const diseasesList = Array.isArray(result.diseases) ? result.diseases : [];
    const hasLocalizedDisease =
      diseasesList.length === 0 || Boolean(diseasesList[0]?.disease_name_localized);
    const hasLocalizedRoot =
      Boolean(result.prevention_localized || result.rejection_reason_localized);

    if (resultLang === activeLang && hasLocalizedRoot && hasLocalizedDisease) {
      setDisplayResult(result);
      setIsTranslating(false);
      return;
    }

    let cancelled = false;
    setIsTranslating(true);
    mobileApi.diagnostics
      .translate(result, activeLang)
      .then((translated) => {
        if (!cancelled && translated) {
          setDisplayResult(translated);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lang, result]);

  useEffect(() => {
    return () => {
      if (soundRef.current) {
        soundRef.current.stopAsync().catch(() => {});
        soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
      Speech.stop();
    };
  }, []);

  const diseases: DiseaseInfo[] = Array.isArray(displayResult?.diseases)
    ? displayResult.diseases
    : [];
  const currentDisease: DiseaseInfo | null =
    diseases.length > 0 ? diseases[Math.min(activeIndex, diseases.length - 1)] : null;

  const severityBadgeStyles = (sev?: string) => {
    const s = sev?.toLowerCase();
    if (s === 'high' || s === 'critical') {
      return {
        box: { backgroundColor: palette.btnBg, borderColor: palette.btnBg },
        text: { color: palette.btnText },
      };
    }
    if (s === 'medium') {
      return {
        box: { backgroundColor: palette.surfaceMuted, borderColor: palette.borderStrong },
        text: { color: palette.text },
      };
    }
    return {
      box: { backgroundColor: palette.bg, borderColor: palette.borderStrong },
      text: { color: palette.text },
    };
  };

  const buildShareText = () => {
    const d = currentDisease;
    if (!d) {
      return t('shareHealthy', lang);
    }

    const diseaseName =
      (normLang !== 'en' && d.disease_name_localized) ||
      (normLang === 'ur' && d.disease_name_ur) ||
      d.disease_name_en;
    const treatments =
      normLang !== 'en' && d.treatment_localized && d.treatment_localized.length > 0
        ? d.treatment_localized
        : d.treatment_en || [];
    const prevention =
      (normLang !== 'en' && displayResult.prevention_localized) ||
      (normLang === 'ur' && displayResult.prevention_ur) ||
      displayResult.prevention_en;

    return [
      `${t('appName', lang)} — ${t('diagnosis', lang)}`,
      '',
      `${t('disease', lang)}: ${diseaseName}`,
      `${t('severity', lang)}: ${t(d.severity || 'low', lang)}`,
      '',
      `${t('treatment', lang)}:`,
      ...treatments.map((s) => `• ${s}`),
      '',
      `${t('prevention', lang)}: ${prevention || t('sharePreventionFallback', lang)}`,
      '',
      t('shareFooter', lang),
    ].join('\n');
  };

  const handleShare = async () => {
    const message = buildShareText();
    try {
      await Share.share({
        title: `${t('appName', lang)} — ${t('diagnosis', lang)}`,
        message,
      });
    } catch {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(message);
          setShareToast(true);
          setTimeout(() => setShareToast(false), 2500);
        }
      } catch {}
    }
  };

  const buildSpokenText = (targetLang: Language): string => {
    const nLang = normalizeLanguage(targetLang);
    if (displayResult.rejection_code && displayResult.rejection_code !== 'NONE') {
      const reason =
        (nLang !== 'en' && displayResult.rejection_reason_localized) ||
        (nLang === 'ur' && displayResult.rejection_reason_ur) ||
        displayResult.rejection_reason_en ||
        '';
      switch (nLang) {
        case 'ur':
          return `تصویر واضح نہیں ہے یا پودے کی نہیں ہے۔ ${reason}۔ براہ کرم فصل یا پتے کی نئی صاف تصویر لیں۔`;
        case 'zh-CN':
          return `检测未通过：${reason}。请重新拍摄或上传清晰的农作物叶片照片。`;
        case 'hi-IN':
          return `छवि स्पष्ट नहीं है या पौधे की नहीं है। ${reason}। कृपया स्पष्ट नई तस्वीर लें।`;
        case 'es':
          return `Imagen no válida: ${reason}. Por favor tome una foto clara del cultivo.`;
        case 'pt-BR':
          return `Imagem inválida: ${reason}. Por favor, tire uma foto nítida da folha.`;
        case 'ar':
          return `الصورة غير واضحة أو غير نباتية. ${reason}. يرجى التقاط صورة واضحة لورقة النبات.`;
        case 'fr':
          return `Image non valide : ${reason}. Veuillez prendre une photo nette de la feuille.`;
        case 'bn':
          return `ছবি অস্পষ্ট বা উদ্ভিদের নয়। ${reason}। অনুগ্রহ করে পাতার স্পষ্ট ছবি তুলুন।`;
        case 'id':
          return `Gambar tidak valid: ${reason}. Silakan ambil foto daun tanaman yang jelas.`;
        case 'ru':
          return `Изображение не принято: ${reason}. Сделайте чёткое фото листа растения.`;
        case 'de':
          return `Bild ungültig: ${reason}. Bitte machen Sie ein scharfes Foto des Blattes.`;
        default:
          return `Image rejected: ${reason}. Please capture a sharp and clear photograph of a crop leaf.`;
      }
    }

    if (displayResult.is_healthy) {
      const crop =
        (nLang !== 'en' && displayResult.crop_detected_localized) ||
        (nLang === 'ur' && displayResult.crop_detected_ur) ||
        displayResult.crop_detected_en ||
        getLocalizedCropName(cropName, nLang) ||
        '';
      const prev =
        (nLang !== 'en' && displayResult.prevention_localized) ||
        (nLang === 'ur' && displayResult.prevention_ur) ||
        displayResult.prevention_en ||
        '';

      switch (nLang) {
        case 'ur':
          return `آپ کی فصل ${crop ? `(${crop}) ` : ''}مکمل تندرست اور صحت مند ہے۔ کسی قسم کی بیماری یا کیڑوں کے مضر اثرات نہیں پائے گئے۔ ${prev ? `حفاظتی تدابیر: ${prev}۔` : ''}`;
        case 'zh-CN':
          return `您的作物${crop ? `（${crop}）` : ''}非常健康，未检测到任何病虫害。${prev ? `预防建议：${prev}。` : ''}`;
        case 'hi-IN':
          return `आपकी फसल ${crop ? `(${crop}) ` : ''}पूरी तरह स्वस्थ है। कोई रोग या कीट नहीं पाया गया। ${prev ? `रोकथाम सलाह: ${prev}।` : ''}`;
        case 'es':
          return `Su cultivo ${crop ? `(${crop}) ` : ''}está completamente sano. No se detectó ninguna plaga ni enfermedad. ${prev ? `Prevención: ${prev}.` : ''}`;
        case 'pt-BR':
          return `Sua lavoura ${crop ? `(${crop}) ` : ''}está saudável. Nenhuma doença detectada. ${prev ? `Prevenção: ${prev}.` : ''}`;
        case 'ar':
          return `محصولك ${crop ? `(${crop}) ` : ''}سليم تمامًا وصحي. لم يتم اكتشاف أي أمراض أو آفات. ${prev ? `الإرشادات الوقائية: ${prev}.` : ''}`;
        case 'fr':
          return `Votre culture ${crop ? `(${crop}) ` : ''}est saine. Aucune maladie détectée. ${prev ? `Prévention : ${prev}.` : ''}`;
        case 'bn':
          return `আপনার ফসল ${crop ? `(${crop}) ` : ''}সম্পূর্ণ সুস্থ। কোনো রোগ পাওয়া যায়নি। ${prev ? `প্রতিরোধ: ${prev}।` : ''}`;
        case 'id':
          return `Tanaman Anda ${crop ? `(${crop}) ` : ''}sehat. Tidak ada penyakit terdeteksi. ${prev ? `Pencegahan: ${prev}.` : ''}`;
        case 'ru':
          return `Ваше растение ${crop ? `(${crop}) ` : ''}здорово. Болезней не обнаружено. ${prev ? `Профилактика: ${prev}.` : ''}`;
        case 'de':
          return `Ihre Pflanze ${crop ? `(${crop}) ` : ''}ist gesund. Keine Krankheiten erkannt. ${prev ? `Vorbeugung: ${prev}.` : ''}`;
        default:
          return `Your crop ${crop ? `(${crop}) ` : ''}is completely healthy. No disease or pest damage detected. ${prev ? `Prevention: ${prev}.` : ''}`;
      }
    }

    const d = currentDisease;
    if (!d) return '';
    const severityText = t(d.severity || 'low', nLang);

    const crop =
      (nLang === 'ur' ? displayResult.crop_detected_ur?.trim() : '') ||
      (nLang !== 'en' ? displayResult.crop_detected_localized?.trim() : '') ||
      displayResult.crop_detected_en ||
      getLocalizedCropName(cropName, nLang) ||
      'Plant';
    const diseaseName =
      (nLang === 'ur' ? d.disease_name_ur?.trim() : '') ||
      (nLang !== 'en' ? d.disease_name_localized?.trim() : '') ||
      d.disease_name_en;
    const desc =
      (nLang === 'ur' ? d.description_ur?.trim() : '') ||
      (nLang !== 'en' ? d.description_localized?.trim() : '') ||
      d.description_en ||
      '';
    const symptoms =
      nLang === 'ur' && d.symptoms_ur?.length
        ? d.symptoms_ur
        : nLang !== 'en' && d.symptoms_localized?.length
        ? d.symptoms_localized
        : d.symptoms_en || [];
    const treatments =
      nLang === 'ur' && d.treatment_ur?.length
        ? d.treatment_ur
        : nLang !== 'en' && d.treatment_localized?.length
        ? d.treatment_localized
        : d.treatment_en || [];
    const urgency =
      (nLang === 'ur' ? d.urgency_ur?.trim() : '') ||
      (nLang !== 'en' ? d.urgency_localized?.trim() : '') ||
      d.urgency_en ||
      '';
    const prevention =
      (nLang === 'ur' ? displayResult.prevention_ur?.trim() : '') ||
      (nLang !== 'en' ? displayResult.prevention_localized?.trim() : '') ||
      displayResult.prevention_en ||
      '';

    const parts = [
      `${t('cropWord', nLang)}: ${crop}.`,
      `${t('diagnosis', nLang)}: ${diseaseName}.`,
      `${t('severity', nLang)}: ${severityText}.`,
    ];
    if (desc) parts.push(`${t('pathologicalAssessment', nLang)}: ${desc}`);
    if (symptoms.length > 0) parts.push(`${t('symptoms', nLang)}: ${symptoms.join(', ')}.`);
    if (treatments.length > 0) parts.push(`${t('treatment', nLang)}: ${treatments.join('. ')}.`);
    if (urgency) parts.push(`${urgency}.`);
    if (prevention) parts.push(`${t('prevention', nLang)}: ${prevention}.`);
    return parts.join(' ');
  };

  const playBase64Audio = async (base64: string, mimeType: string) => {
    if (soundRef.current) {
      await soundRef.current.stopAsync().catch(() => {});
      await soundRef.current.unloadAsync().catch(() => {});
    }
    const sound = new Audio.Sound();
    await sound.loadAsync({ uri: `data:${mimeType};base64,${base64}` });
    soundRef.current = sound;
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        setIsSpeaking(false);
      }
    });
    setIsSpeaking(true);
    await sound.playAsync();
  };

  const handleSpeak = async () => {
    if (isSpeaking) {
      if (soundRef.current) {
        await soundRef.current.stopAsync().catch(() => {});
        await soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
      Speech.stop();
      setIsSpeaking(false);
      return;
    }

    if (isLoadingAudio) return;
    const text = buildSpokenText(lang);
    if (!text.trim()) return;

    const cacheKey = `${lang}_${result.scanCode || result.crop_detected_en || cropName}_${activeIndex}`;
    const cached = audioCacheRef.current.get(cacheKey);
    if (cached) {
      try {
        await playBase64Audio(cached.base64, cached.mimeType);
        return;
      } catch {}
    }

    setIsLoadingAudio(true);
    try {
      const audioRes = await mobileApi.diagnostics.synthesizeSpeech(text, lang);
      if (audioRes?.audioBase64) {
        const mimeType = audioRes.mimeType || 'audio/wav';
        audioCacheRef.current.set(cacheKey, { base64: audioRes.audioBase64, mimeType });
        await playBase64Audio(audioRes.audioBase64, mimeType);
        setIsLoadingAudio(false);
        return;
      }
    } catch {} finally {
      setIsLoadingAudio(false);
    }

    const speechLangMap: Record<Language, string> = {
      en: 'en-US',
      'zh-CN': 'zh-CN',
      'hi-IN': 'hi-IN',
      es: 'es-ES',
      'pt-BR': 'pt-BR',
      ar: 'ar-SA',
      fr: 'fr-FR',
      bn: 'bn-BD',
      id: 'id-ID',
      ur: 'ur-PK',
      ru: 'ru-RU',
      de: 'de-DE',
    };
    setIsSpeaking(true);
    Speech.speak(text, {
      language: speechLangMap[normLang] || 'en-US',
      rate: normLang === 'ur' || normLang === 'ar' ? 0.88 : 0.95,
      onDone: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const displayedCrop =
    (normLang !== 'en' && displayResult.crop_detected_localized) ||
    (normLang === 'ur' && displayResult.crop_detected_ur) ||
    (displayResult.crop_detected_en
      ? getLocalizedCropName(displayResult.crop_detected_en, lang)
      : '') ||
    getLocalizedCropName(cropName, lang) ||
    '';

  const displayedPrevention =
    (normLang !== 'en' && displayResult.prevention_localized) ||
    (normLang === 'ur' && displayResult.prevention_ur) ||
    displayResult.prevention_en;

  const displayedSymptoms =
    currentDisease &&
    ((normLang !== 'en' &&
      currentDisease.symptoms_localized &&
      currentDisease.symptoms_localized.length > 0
      ? currentDisease.symptoms_localized
      : normLang === 'ur' &&
        currentDisease.symptoms_ur &&
        currentDisease.symptoms_ur.length > 0
      ? currentDisease.symptoms_ur
      : currentDisease.symptoms_en) ||
      []);

  const displayedTreatments =
    currentDisease &&
    ((normLang !== 'en' &&
      currentDisease.treatment_localized &&
      currentDisease.treatment_localized.length > 0
      ? currentDisease.treatment_localized
      : normLang === 'ur' &&
        currentDisease.treatment_ur &&
        currentDisease.treatment_ur.length > 0
      ? currentDisease.treatment_ur
      : currentDisease.treatment_en) ||
      []);

  const primaryDiseaseDisplayName = currentDisease
    ? (normLang !== 'en' && currentDisease.disease_name_localized) ||
      (normLang === 'ur' && currentDisease.disease_name_ur) ||
      currentDisease.disease_name_en
    : '';

  const sevStyle = currentDisease ? severityBadgeStyles(currentDisease.severity) : null;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.content}
    >
      {/* Header matching Web */}
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <TouchableOpacity
          style={[styles.headerBtn, { backgroundColor: palette.bg, borderColor: palette.border }]}
          onPress={onBack}
        >
          <ArrowLeft size={16} color={palette.iconColor} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Activity size={16} color={palette.iconColor} />
          <Text style={[styles.headerTitle, { color: palette.text }]}>{t('diagnosis', lang)}</Text>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={[
              styles.headerBtn,
              { backgroundColor: palette.bg, borderColor: palette.border },
              isLoadingAudio && {
                backgroundColor: palette.surfaceMuted,
                borderColor: palette.borderStrong,
              },
              isSpeaking && {
                backgroundColor: palette.btnBg,
                borderColor: palette.btnBg,
              },
            ]}
            onPress={handleSpeak}
            disabled={isLoadingAudio}
          >
            {isLoadingAudio ? (
              <ActivityIndicator size="small" color={palette.iconColor} />
            ) : isSpeaking ? (
              <Square size={14} color={palette.btnText} />
            ) : (
              <Volume2 size={16} color={palette.iconColor} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.headerBtn, { backgroundColor: palette.bg, borderColor: palette.border }]}
            onPress={handleShare}
          >
            <Share2 size={16} color={palette.iconColor} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Share Toast */}
      {shareToast && (
        <View style={[styles.shareToast, { backgroundColor: palette.btnBg }]}>
          <CheckCircle2 size={16} color={palette.btnText} />
          <Text style={[styles.shareToastText, { color: palette.btnText }]}>
            {t('copiedShare', lang)}
          </Text>
        </View>
      )}

      {isTranslating && (
        <View
          style={[
            styles.translatingBar,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <ActivityIndicator size="small" color={palette.textSecondary} />
          <Text style={[styles.translatingText, { color: palette.textSecondary }]}>
            {t('translatingDiagnosis', lang)}
          </Text>
        </View>
      )}

      {/* Crop Thumbnail */}
      {imageUri ? (
        <View
          style={[
            styles.imageBox,
            { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
          ]}
        >
          <Image source={{ uri: imageUri }} style={styles.cropImage} />
        </View>
      ) : (
        <View
          style={[
            styles.imagePlaceholder,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Leaf size={32} color={palette.textMuted} />
        </View>
      )}

      {/* Case 1: Rejection */}
      {displayResult.rejection_code && displayResult.rejection_code !== 'NONE' ? (
        <View
          style={[
            styles.rejectionCard,
            { backgroundColor: palette.surface, borderColor: palette.borderStrong },
          ]}
        >
          <View
            style={[
              styles.rejectionIconBox,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <AlertTriangle size={28} color={palette.iconColor} />
          </View>
          <Text style={[styles.rejectionTitle, { color: palette.text }]}>
            {displayResult.rejection_code === 'NON_PLANT_IMAGE'
              ? t('nonPlantDetected', lang)
              : t('imageNotClearTitle', lang)}
          </Text>
          <Text style={[styles.rejectionDesc, { color: palette.textSecondary }]}>
            {(normLang !== 'en' && displayResult.rejection_reason_localized) ||
              (normLang === 'ur' && displayResult.rejection_reason_ur) ||
              displayResult.rejection_reason_en ||
              t('imageNotPlant', lang)}
          </Text>
          <TouchableOpacity
            style={[styles.retakeBtn, { backgroundColor: palette.btnBg }]}
            onPress={() => onNavigate('Scan')}
          >
            <RefreshCw size={16} color={palette.btnText} />
            <Text style={[styles.retakeBtnText, { color: palette.btnText }]}>
              {t('retakeClearPhoto', lang)}
            </Text>
          </TouchableOpacity>
        </View>
      ) : displayResult.is_healthy ? (
        /* Case 2: Healthy Crop */
        <View
          style={[
            styles.healthyCard,
            { backgroundColor: palette.surface, borderColor: palette.borderStrong },
          ]}
        >
          <CheckCircle2 size={44} color={palette.iconColor} />
          {displayedCrop ? (
            <View style={[styles.healthyCropBadge, { backgroundColor: palette.btnBg }]}>
              <Text style={[styles.healthyCropBadgeText, { color: palette.btnText }]}>
                {displayedCrop}
              </Text>
            </View>
          ) : null}
          <Text style={[styles.healthyTitle, { color: palette.text }]}>{t('healthy', lang)}</Text>
          <Text style={[styles.healthyDesc, { color: palette.textSecondary }]}>
            {t('healthySummary', lang)}
          </Text>

          {displayedPrevention ? (
            <View style={[styles.healthyPrevBox, { borderTopColor: palette.border }]}>
              <View style={styles.sectionIconHeading}>
                <ShieldCheck size={16} color={palette.iconColor} />
                <Text style={[styles.sectionHeadingText, { color: palette.text }]}>
                  {t('prevention', lang)}
                </Text>
              </View>
              <Text style={[styles.prevBody, { color: palette.textSecondary }]}>
                {displayedPrevention}
              </Text>
            </View>
          ) : null}
        </View>
      ) : (
        /* Case 3: Disease Detail */
        <>
          {diseases.length > 1 && (
            <View style={styles.multiSection}>
              <Text style={[styles.multiLabel, { color: palette.textMuted }]}>
                {t('multipleDetected', lang)} ({diseases.length})
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.multiTabsRow}
              >
                {diseases.map((d, i) => {
                  const active = activeIndex === i;
                  const tabName =
                    (normLang !== 'en' && d.disease_name_localized) ||
                    (normLang === 'ur' && d.disease_name_ur) ||
                    d.disease_name_en.split('(')[0].trim() ||
                    `${t('disease', lang)} ${i + 1}`;
                  return (
                    <TouchableOpacity
                      key={i}
                      style={[
                        styles.multiTab,
                        { backgroundColor: palette.bg, borderColor: palette.border },
                        active && { backgroundColor: palette.btnBg, borderColor: palette.btnBg },
                      ]}
                      onPress={() => setActiveIndex(i)}
                    >
                      <Text
                        style={[
                          styles.multiTabText,
                          { color: active ? palette.btnText : palette.textSecondary },
                        ]}
                      >
                        {tabName}
                      </Text>
                      {typeof d.confidence === 'number' && d.confidence > 0 && (
                        <View
                          style={[
                            styles.confPill,
                            {
                              backgroundColor: active
                                ? palette.isDark
                                  ? 'rgba(0,0,0,0.12)'
                                  : 'rgba(255,255,255,0.2)'
                                : palette.surfaceMuted,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.confPillText,
                              { color: active ? palette.btnText : palette.textSecondary },
                            ]}
                          >
                            {d.confidence}%
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {currentDisease ? (
            <View
              style={[
                styles.diseaseCard,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
            >
              {(displayedCrop ||
                (typeof currentDisease.confidence === 'number' &&
                  currentDisease.confidence > 0)) && (
                <View style={styles.tagsRow}>
                  {displayedCrop ? (
                    <View
                      style={[
                        styles.cropTag,
                        { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                      ]}
                    >
                      <Text style={[styles.cropTagText, { color: palette.textSecondary }]}>
                        {displayedCrop}
                      </Text>
                    </View>
                  ) : null}
                  {typeof currentDisease.confidence === 'number' &&
                    currentDisease.confidence > 0 && (
                      <View
                        style={[
                          styles.confTag,
                          { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                        ]}
                      >
                        <Text style={[styles.confTagText, { color: palette.text }]}>
                          {currentDisease.confidence}% {t('confidence', lang)}
                        </Text>
                      </View>
                    )}
                </View>
              )}

              <View style={styles.titleSevRow}>
                <View style={{ flex: 1 }}>
                  <View style={styles.diseaseTitleRow}>
                    <Bug size={16} color={palette.iconColor} />
                    <Text style={[styles.diseaseTitle, { color: palette.text }]}>
                      {primaryDiseaseDisplayName}
                    </Text>
                  </View>
                  {normLang !== 'en' &&
                    primaryDiseaseDisplayName &&
                    primaryDiseaseDisplayName !== currentDisease.disease_name_en && (
                      <Text style={[styles.diseaseEnSub, { color: palette.textMuted }]}>
                        {currentDisease.disease_name_en}
                      </Text>
                    )}
                </View>

                {sevStyle && (
                  <View style={[styles.severityBadge, sevStyle.box]}>
                    <Text style={[styles.severityBadgeText, sevStyle.text]}>
                      ● {t(currentDisease.severity || 'low', lang)}
                    </Text>
                  </View>
                )}
              </View>

              {((normLang !== 'en' && currentDisease.description_localized) ||
                (normLang === 'ur' && currentDisease.description_ur) ||
                currentDisease.description_en) ? (
                <View
                  style={[
                    styles.softBox,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.softBoxHeading, { color: palette.text }]}>
                    {t('pathologicalAssessment', lang)}
                  </Text>
                  <Text style={[styles.softBoxText, { color: palette.textSecondary }]}>
                    {(normLang !== 'en' && currentDisease.description_localized) ||
                      (normLang === 'ur' && currentDisease.description_ur) ||
                      currentDisease.description_en}
                  </Text>
                </View>
              ) : null}

              {displayedSymptoms && displayedSymptoms.length > 0 && (
                <View
                  style={[
                    styles.softBox,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.sectionIconHeading}>
                    <Search size={14} color={palette.iconColor} />
                    <Text style={[styles.sectionHeadingText, { color: palette.text }]}>
                      {t('symptoms', lang)}
                    </Text>
                  </View>
                  <View style={styles.listGap}>
                    {displayedSymptoms.map((s, idx) => (
                      <View key={idx} style={styles.bulletItem}>
                        <Text style={[styles.bulletDot, { color: palette.text }]}>•</Text>
                        <Text style={[styles.bulletText, { color: palette.textSecondary }]}>
                          {s}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {displayedTreatments && displayedTreatments.length > 0 && (
                <View>
                  <View style={styles.sectionIconHeading}>
                    <Pill size={14} color={palette.iconColor} />
                    <Text style={[styles.sectionHeadingText, { color: palette.text }]}>
                      {t('treatment', lang)}
                    </Text>
                  </View>
                  <View style={styles.treatmentList}>
                    {displayedTreatments.map((step, idx) => (
                      <View
                        key={idx}
                        style={[
                          styles.treatmentStepCard,
                          { backgroundColor: palette.surface, borderColor: palette.border },
                        ]}
                      >
                        <View style={[styles.stepNumCircle, { backgroundColor: palette.btnBg }]}>
                          <Text style={[styles.stepNumText, { color: palette.btnText }]}>
                            {idx + 1}
                          </Text>
                        </View>
                        <Text style={[styles.treatmentStepText, { color: palette.text }]}>
                          {step}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {((normLang !== 'en' && currentDisease.urgency_localized) ||
                (normLang === 'ur' && currentDisease.urgency_ur) ||
                currentDisease.urgency_en) ? (
                <View style={[styles.urgencyBanner, { backgroundColor: palette.btnBg }]}>
                  <AlertTriangle size={16} color={palette.btnText} />
                  <Text style={[styles.urgencyText, { color: palette.btnText }]}>
                    {(normLang !== 'en' && currentDisease.urgency_localized) ||
                      (normLang === 'ur' && currentDisease.urgency_ur) ||
                      currentDisease.urgency_en}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <Text style={[styles.emptyFallback, { color: palette.textMuted }]}>
              {t('error', lang)}
            </Text>
          )}

          {displayedPrevention ? (
            <View
              style={[
                styles.preventionCard,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
            >
              <View style={styles.sectionIconHeading}>
                <ShieldCheck size={16} color={palette.iconColor} />
                <Text style={[styles.sectionHeadingText, { color: palette.text }]}>
                  {t('prevention', lang)}
                </Text>
              </View>
              <Text style={[styles.prevBody, { color: palette.textSecondary }]}>
                {displayedPrevention}
              </Text>
            </View>
          ) : null}
        </>
      )}

      {/* Scan Again Button */}
      <TouchableOpacity
        style={[styles.scanAgainBtn, { backgroundColor: palette.btnBg }]}
        onPress={() => onNavigate('Home')}
        activeOpacity={0.85}
      >
        <RefreshCw size={16} color={palette.btnText} />
        <Text style={[styles.scanAgainText, { color: palette.btnText }]}>
          {t('scanAgain', lang)}
        </Text>
      </TouchableOpacity>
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
  headerBtnLoading: { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' },
  headerBtnSpeaking: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  headerCenter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shareToast: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  shareToastText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  translatingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  translatingText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  imageBox: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f1f5f9',
    height: 208,
  },
  cropImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  imagePlaceholder: {
    height: 96,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectionCard: {
    padding: 24,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    gap: 12,
  },
  rejectionIconBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectionTitle: { fontSize: 18, fontWeight: '900', color: '#0f172a', textAlign: 'center' },
  rejectionDesc: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
    lineHeight: 18,
  },
  retakeBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  retakeBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '800' },
  healthyCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    gap: 8,
  },
  healthyCropBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#0f172a',
  },
  healthyCropBadgeText: { fontSize: 11, fontWeight: '700', color: '#ffffff' },
  healthyTitle: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  healthyDesc: { fontSize: 12, color: '#475569', textAlign: 'center', lineHeight: 18 },
  healthyPrevBox: {
    width: '100%',
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  multiSection: { gap: 6 },
  multiLabel: { fontSize: 11, color: '#64748b', fontWeight: '600' },
  multiTabsRow: { gap: 8, paddingBottom: 4 },
  multiTab: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  multiTabActive: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  multiTabText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  confPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
  },
  confPillActive: { backgroundColor: 'rgba(255,255,255,0.2)' },
  confPillText: { fontSize: 10, fontWeight: '700', color: '#334155' },
  textWhite: { color: '#ffffff' },
  diseaseCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    gap: 14,
  },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cropTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cropTagText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: '#334155',
  },
  confTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  confTagText: { fontSize: 10, fontWeight: '700', color: '#1e293b' },
  titleSevRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  diseaseTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  diseaseTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a', flexShrink: 1 },
  diseaseEnSub: { fontSize: 12, fontWeight: '600', color: '#64748b', marginTop: 2 },
  severityBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  severityBadgeText: { fontSize: 11, fontWeight: '700' },
  softBox: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  softBoxHeading: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f172a',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  softBoxText: { fontSize: 12, color: '#334155', lineHeight: 18 },
  sectionIconHeading: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  sectionHeadingText: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  listGap: { gap: 6 },
  bulletItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  bulletDot: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  bulletText: { fontSize: 12, color: '#334155', flex: 1, lineHeight: 18 },
  treatmentList: { gap: 8 },
  treatmentStepCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  stepNumCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepNumText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  treatmentStepText: { fontSize: 12, color: '#1e293b', fontWeight: '500', flex: 1, lineHeight: 18 },
  urgencyBanner: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  urgencyText: { fontSize: 12, color: '#ffffff', fontWeight: '600', flex: 1, lineHeight: 18 },
  emptyFallback: { padding: 24, textAlign: 'center', fontSize: 12, color: '#64748b' },
  preventionCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  prevBody: { fontSize: 12, color: '#475569', lineHeight: 18 },
  scanAgainBtn: {
    paddingVertical: 16,
    borderRadius: 16,
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  scanAgainText: { fontSize: 14, fontWeight: '800', color: '#ffffff' },
});

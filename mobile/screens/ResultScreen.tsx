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
import { Language, t } from '../utils/i18n';
import { getImage, DetectionResult, DiseaseInfo } from '../utils/store';
import { mobileApi } from '../utils/api';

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
  const { uri: storedUri } = getImage();
  const imageUri = fromHistory ? null : storedUri;

  const [activeIndex, setActiveIndex] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [shareToast, setShareToast] = useState(false);
  const soundRef = useRef<Audio.Sound | null>(null);
  const audioCacheRef = useRef<Map<string, { base64: string; mimeType: string }>>(new Map());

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

  const diseases: DiseaseInfo[] = Array.isArray(result?.diseases) ? result.diseases : [];
  const currentDisease: DiseaseInfo | null =
    diseases.length > 0 ? diseases[Math.min(activeIndex, diseases.length - 1)] : null;

  const severityBadgeStyles = (sev?: string) => {
    const s = sev?.toLowerCase();
    if (s === 'high' || s === 'critical') {
      return {
        box: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
        text: { color: '#ffffff' },
      };
    }
    if (s === 'medium') {
      return {
        box: { backgroundColor: '#e2e8f0', borderColor: '#cbd5e1' },
        text: { color: '#0f172a' },
      };
    }
    return {
      box: { backgroundColor: '#ffffff', borderColor: '#cbd5e1' },
      text: { color: '#0f172a' },
    };
  };

  const buildShareText = () => {
    const d = currentDisease;
    if (!d) {
      return lang === 'ur'
        ? 'فصل دوست: فصل مکمل صحت مند اور بیماریوں سے پاک ہے۔'
        : 'FasalDost: Crop is healthy and free of disease.';
    }

    const diseaseName =
      (lang !== 'en' && d.disease_name_localized) ||
      (lang === 'ur' && d.disease_name_ur) ||
      d.disease_name_en;
    const treatments =
      lang !== 'en' && d.treatment_localized && d.treatment_localized.length > 0
        ? d.treatment_localized
        : d.treatment_en || [];
    const prevention =
      (lang !== 'en' && result.prevention_localized) ||
      (lang === 'ur' && result.prevention_ur) ||
      result.prevention_en;

    return [
      `FasalDost — ${t('diagnosis', lang)}`,
      '',
      `${t('disease', lang)}: ${diseaseName}`,
      `${t('severity', lang)}: ${t(d.severity || 'low', lang)}`,
      '',
      `${t('treatment', lang)}:`,
      ...treatments.map((s) => `• ${s}`),
      '',
      `${t('prevention', lang)}: ${prevention || 'Follow crop rotation and hygiene.'}`,
      '',
      '— Generated via FasalDost Agritech',
    ].join('\n');
  };

  const handleShare = async () => {
    const message = buildShareText();
    try {
      await Share.share({
        title: 'FasalDost Diagnosis',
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
    if (result.rejection_code && result.rejection_code !== 'NONE') {
      const reason =
        (targetLang !== 'en' && result.rejection_reason_localized) ||
        (targetLang === 'ur' && result.rejection_reason_ur) ||
        result.rejection_reason_en ||
        '';
      switch (targetLang) {
        case 'ur':
          return `تصویر واضح نہیں ہے یا پودے کی نہیں ہے۔ ${reason}۔ براہ کرم فصل یا پتے کی نئی صاف تصویر لیں۔`;
        case 'zh':
          return `检测未通过：${reason}。请重新拍摄或上传清晰的农作物叶片照片。`;
        case 'hi':
          return `छवि स्पष्ट नहीं है या पौधे की नहीं है। ${reason}। कृपया स्पष्ट नई तस्वीर लें।`;
        case 'es':
          return `Imagen no válida: ${reason}. Por favor tome una foto clara del cultivo.`;
        case 'ar':
          return `الصورة غير واضحة أو غير نباتية. ${reason}. يرجى التقاط صورة واضحة لورقة النبات.`;
        default:
          return `Image rejected: ${reason}. Please capture a sharp and clear photograph of a crop leaf.`;
      }
    }

    if (result.is_healthy) {
      const crop =
        (targetLang !== 'en' && result.crop_detected_localized) ||
        (targetLang === 'ur' && result.crop_detected_ur) ||
        result.crop_detected_en ||
        cropName ||
        '';
      const prev =
        (targetLang !== 'en' && result.prevention_localized) ||
        (targetLang === 'ur' && result.prevention_ur) ||
        result.prevention_en ||
        '';

      switch (targetLang) {
        case 'ur':
          return `آپ کی فصل ${crop ? `(${crop}) ` : ''}مکمل تندرست اور صحت مند ہے۔ کسی قسم کی بیماری یا کیڑوں کے مضر اثرات نہیں پائے گئے۔ ${prev ? `حفاظتی تدابیر: ${prev}۔` : ''}`;
        case 'zh':
          return `您的作物${crop ? `（${crop}）` : ''}非常健康，未检测到任何病虫害。${prev ? `预防建议：${prev}。` : ''}`;
        case 'hi':
          return `आपकी फसल ${crop ? `(${crop}) ` : ''}पूरी तरह स्वस्थ है। कोई रोग या कीट नहीं पाया गया। ${prev ? `रोकथाम सलाह: ${prev}।` : ''}`;
        case 'es':
          return `Su cultivo ${crop ? `(${crop}) ` : ''}está completamente sano. No se detectó ninguna plaga ni enfermedad. ${prev ? `Prevención: ${prev}.` : ''}`;
        case 'ar':
          return `محصولك ${crop ? `(${crop}) ` : ''}سليم تمامًا وصحي. لم يتم اكتشاف أي أمراض أو آفات. ${prev ? `الإرشادات الوقائية: ${prev}.` : ''}`;
        default:
          return `Your crop ${crop ? `(${crop}) ` : ''}is completely healthy. No disease or pest damage detected. ${prev ? `Prevention: ${prev}.` : ''}`;
      }
    }

    const d = currentDisease;
    if (!d) return '';
    const severityText = t(d.severity || 'low', targetLang);

    if (targetLang === 'ur') {
      const crop =
        result.crop_detected_ur?.trim() ||
        result.crop_detected_localized?.trim() ||
        result.crop_detected_en ||
        cropName ||
        'پودا';
      const diseaseName =
        d.disease_name_ur?.trim() || d.disease_name_localized?.trim() || d.disease_name_en;
      const desc = d.description_ur?.trim() || d.description_localized?.trim() || d.description_en || '';
      const symptoms =
        d.symptoms_ur?.length
          ? d.symptoms_ur
          : d.symptoms_localized?.length
          ? d.symptoms_localized
          : d.symptoms_en || [];
      const treatments =
        d.treatment_ur?.length
          ? d.treatment_ur
          : d.treatment_localized?.length
          ? d.treatment_localized
          : d.treatment_en || [];
      const urgency = d.urgency_ur?.trim() || d.urgency_localized?.trim() || d.urgency_en || '';
      const prevention =
        result.prevention_ur?.trim() ||
        result.prevention_localized?.trim() ||
        result.prevention_en ||
        '';
      const parts = [
        `فصل: ${crop}۔`,
        `تشخیص شدہ بیماری: ${diseaseName}۔`,
        `خطرے کی شدت: ${severityText}۔`,
      ];
      if (desc) parts.push(`طبی معائنہ: ${desc}۔`);
      if (symptoms.length > 0) parts.push(`علامات: ${symptoms.join('، ')}۔`);
      if (treatments.length > 0) parts.push(`تجویز کردہ علاج: ${treatments.join('۔ ')}۔`);
      if (urgency) parts.push(`کارروائی کا وقت: ${urgency}۔`);
      if (prevention) parts.push(`حفاظتی تدابیر: ${prevention}۔`);
      return parts.join(' ');
    }

    const crop = result.crop_detected_localized || result.crop_detected_en || cropName || 'Plant';
    const diseaseName = d.disease_name_localized || d.disease_name_en;
    const desc = d.description_localized || d.description_en || '';
    const symptoms =
      d.symptoms_localized?.length ? d.symptoms_localized : d.symptoms_en || [];
    const treatments =
      d.treatment_localized?.length ? d.treatment_localized : d.treatment_en || [];
    const urgency = d.urgency_localized || d.urgency_en || '';
    const prevention = result.prevention_localized || result.prevention_en || '';

    const parts = [
      `Crop: ${crop}.`,
      `Diagnosis: ${diseaseName}.`,
      `Risk level: ${severityText}.`,
    ];
    if (desc) parts.push(`Pathological assessment: ${desc}`);
    if (symptoms.length > 0) parts.push(`Symptoms observed: ${symptoms.join(', ')}.`);
    if (treatments.length > 0) parts.push(`Recommended treatments: ${treatments.join('. ')}.`);
    if (urgency) parts.push(`Action timeline: ${urgency}.`);
    if (prevention) parts.push(`Prevention advice: ${prevention}.`);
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
      ur: 'ur-PK',
      zh: 'zh-CN',
      hi: 'hi-IN',
      es: 'es-ES',
      ar: 'ar-SA',
    };
    setIsSpeaking(true);
    Speech.speak(text, {
      language: speechLangMap[lang] || 'en-US',
      rate: lang === 'ur' || lang === 'ar' ? 0.88 : 0.95,
      onDone: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const displayedCrop =
    (lang !== 'en' && result.crop_detected_localized) ||
    (lang === 'ur' && result.crop_detected_ur) ||
    result.crop_detected_en ||
    cropName ||
    '';

  const displayedPrevention =
    (lang !== 'en' && result.prevention_localized) ||
    (lang === 'ur' && result.prevention_ur) ||
    result.prevention_en;

  const displayedSymptoms =
    currentDisease &&
    ((lang !== 'en' &&
      currentDisease.symptoms_localized &&
      currentDisease.symptoms_localized.length > 0
      ? currentDisease.symptoms_localized
      : currentDisease.symptoms_en) ||
      []);

  const displayedTreatments =
    currentDisease &&
    ((lang !== 'en' &&
      currentDisease.treatment_localized &&
      currentDisease.treatment_localized.length > 0
      ? currentDisease.treatment_localized
      : currentDisease.treatment_en) ||
      []);

  const sevStyle = currentDisease ? severityBadgeStyles(currentDisease.severity) : null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header matching Web */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={onBack}>
          <ArrowLeft size={16} color="#334155" />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Activity size={16} color="#1e293b" />
          <Text style={styles.headerTitle}>{t('diagnosis', lang)}</Text>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={[
              styles.headerBtn,
              isLoadingAudio && styles.headerBtnLoading,
              isSpeaking && styles.headerBtnSpeaking,
            ]}
            onPress={handleSpeak}
            disabled={isLoadingAudio}
          >
            {isLoadingAudio ? (
              <ActivityIndicator size="small" color="#1e293b" />
            ) : isSpeaking ? (
              <Square size={14} color="#ffffff" />
            ) : (
              <Volume2 size={16} color="#334155" />
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.headerBtn} onPress={handleShare}>
            <Share2 size={16} color="#334155" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Share Toast */}
      {shareToast && (
        <View style={styles.shareToast}>
          <CheckCircle2 size={16} color="#ffffff" />
          <Text style={styles.shareToastText}>Diagnosis copied to clipboard</Text>
        </View>
      )}

      {/* Crop Thumbnail */}
      {imageUri ? (
        <View style={styles.imageBox}>
          <Image source={{ uri: imageUri }} style={styles.cropImage} />
        </View>
      ) : (
        <View style={styles.imagePlaceholder}>
          <Leaf size={32} color="#94a3b8" />
        </View>
      )}

      {/* Case 1: Rejection */}
      {result.rejection_code && result.rejection_code !== 'NONE' ? (
        <View style={styles.rejectionCard}>
          <View style={styles.rejectionIconBox}>
            <AlertTriangle size={28} color="#0f172a" />
          </View>
          <Text style={styles.rejectionTitle}>
            {result.rejection_code === 'NON_PLANT_IMAGE'
              ? lang === 'ur'
                ? 'تصویر پودے یا فصل کی نہیں ہے'
                : lang === 'zh'
                ? '检测到非植物图片'
                : lang === 'hi'
                ? 'गैर-पौधे की छवि पाई गई'
                : lang === 'es'
                ? 'Imagen no vegetal detectada'
                : lang === 'ar'
                ? 'تم اكتشاف صورة غير نباتية'
                : 'Non-Plant Image Detected'
              : lang === 'ur'
              ? 'تصویر واضح نہیں ہے'
              : lang === 'zh'
              ? '图片不清晰'
              : lang === 'hi'
              ? 'छवि स्पष्ट नहीं है'
              : lang === 'es'
              ? 'La imagen no es clara'
              : lang === 'ar'
              ? 'الصورة غير واضحة'
              : 'Image Is Not Clear'}
          </Text>
          <Text style={styles.rejectionDesc}>
            {(lang !== 'en' && result.rejection_reason_localized) ||
              (lang === 'ur' && result.rejection_reason_ur) ||
              result.rejection_reason_en ||
              'Please choose a correct image of the crop leaf.'}
          </Text>
          <TouchableOpacity
            style={styles.retakeBtn}
            onPress={() => onNavigate('Scan')}
          >
            <RefreshCw size={16} color="#ffffff" />
            <Text style={styles.retakeBtnText}>
              {lang === 'ur'
                ? 'نئی صاف تصویر اسکین کریں'
                : lang === 'zh'
                ? '重新拍摄清晰照片'
                : lang === 'hi'
                ? 'नई स्पष्ट तस्वीर लें'
                : lang === 'es'
                ? 'Tomar nueva foto clara'
                : lang === 'ar'
                ? 'التقاط صورة واضحة جديدة'
                : 'Take or Select New Photo'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : result.is_healthy ? (
        /* Case 2: Healthy Crop */
        <View style={styles.healthyCard}>
          <CheckCircle2 size={44} color="#0f172a" />
          {displayedCrop ? (
            <View style={styles.healthyCropBadge}>
              <Text style={styles.healthyCropBadgeText}>{displayedCrop}</Text>
            </View>
          ) : null}
          <Text style={styles.healthyTitle}>{t('healthy', lang)}</Text>
          <Text style={styles.healthyDesc}>
            {lang === 'ur'
              ? 'اس پتے پر فنگس، بیکٹیریا، وائرس یا کیڑوں کے کوئی مضر اثرات نہیں پائے گئے۔ پودے کے خلیات اور رنگت مکمل صحت مند ہے۔'
              : lang === 'zh'
              ? '该作物叶片组织完好，叶绿素分布均匀，未检测到真菌、细菌、病毒或害虫侵害。'
              : lang === 'hi'
              ? 'इस फसल की पत्ती पर कोई फंगल, बैक्टीरियल, वायरल या कीट क्षति नहीं पाई गई है। पत्ती के ऊतक पूरी तरह स्वस्थ हैं।'
              : lang === 'es'
              ? 'No se detectaron daños por hongos, bacterias, virus o plagas en este follaje. El espécimen muestra tejido foliar sano.'
              : lang === 'ar'
              ? 'لم يتم اكتشاف أي أضرار فطرية أو بكتيرية أو فيروسية أو حشرية على هذه الأوراق. العينة تُظهر أنسجة نباتية سليمة تمامًا.'
              : 'No active fungal, bacterial, viral, or insect damage identified on this foliage. The specimen exhibits intact leaf tissue and active pigmentation.'}
          </Text>

          {displayedPrevention ? (
            <View style={styles.healthyPrevBox}>
              <View style={styles.sectionIconHeading}>
                <ShieldCheck size={16} color="#1e293b" />
                <Text style={styles.sectionHeadingText}>{t('prevention', lang)}</Text>
              </View>
              <Text style={styles.prevBody}>{displayedPrevention}</Text>
            </View>
          ) : null}
        </View>
      ) : (
        /* Case 3: Disease Detail */
        <>
          {diseases.length > 1 && (
            <View style={styles.multiSection}>
              <Text style={styles.multiLabel}>
                {t('multipleDetected', lang)} ({diseases.length}{' '}
                {lang === 'ur'
                  ? 'امراض'
                  : lang === 'zh'
                  ? '种病害'
                  : lang === 'hi'
                  ? 'रोग'
                  : lang === 'es'
                  ? 'patógenos'
                  : lang === 'ar'
                  ? 'أمراض'
                  : 'pathogens'}
                )
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.multiTabsRow}
              >
                {diseases.map((d, i) => {
                  const active = activeIndex === i;
                  const tabName =
                    (lang !== 'en' && d.disease_name_localized) ||
                    (lang === 'ur' && d.disease_name_ur) ||
                    d.disease_name_en.split('(')[0].trim() ||
                    `Pathogen ${i + 1}`;
                  return (
                    <TouchableOpacity
                      key={i}
                      style={[styles.multiTab, active && styles.multiTabActive]}
                      onPress={() => setActiveIndex(i)}
                    >
                      <Text style={[styles.multiTabText, active && styles.textWhite]}>
                        {tabName}
                      </Text>
                      {typeof d.confidence === 'number' && d.confidence > 0 && (
                        <View style={[styles.confPill, active && styles.confPillActive]}>
                          <Text
                            style={[styles.confPillText, active && styles.textWhite]}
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
            <View style={styles.diseaseCard}>
              {(displayedCrop ||
                (typeof currentDisease.confidence === 'number' &&
                  currentDisease.confidence > 0)) && (
                <View style={styles.tagsRow}>
                  {displayedCrop ? (
                    <View style={styles.cropTag}>
                      <Text style={styles.cropTagText}>{displayedCrop}</Text>
                    </View>
                  ) : null}
                  {typeof currentDisease.confidence === 'number' &&
                    currentDisease.confidence > 0 && (
                      <View style={styles.confTag}>
                        <Text style={styles.confTagText}>
                          {currentDisease.confidence}% {t('confidence', lang)}
                        </Text>
                      </View>
                    )}
                </View>
              )}

              <View style={styles.titleSevRow}>
                <View style={{ flex: 1 }}>
                  <View style={styles.diseaseTitleRow}>
                    <Bug size={16} color="#1e293b" />
                    <Text style={styles.diseaseTitle}>
                      {(lang !== 'en' && currentDisease.disease_name_localized) ||
                        (lang === 'ur' && currentDisease.disease_name_ur) ||
                        currentDisease.disease_name_en}
                    </Text>
                  </View>
                  {((lang !== 'en' && currentDisease.disease_name_localized) ||
                    currentDisease.disease_name_ur) && (
                    <Text style={styles.diseaseEnSub}>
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

              {((lang !== 'en' && currentDisease.description_localized) ||
                currentDisease.description_en) ? (
                <View style={styles.softBox}>
                  <Text style={styles.softBoxHeading}>
                    {lang === 'ur'
                      ? 'طبی معائنہ'
                      : lang === 'zh'
                      ? '病理评估'
                      : lang === 'hi'
                      ? 'रोग मूल्यांकन'
                      : lang === 'es'
                      ? 'Evaluación Patológica'
                      : lang === 'ar'
                      ? 'التقييم المرضي'
                      : 'Pathological Assessment'}
                  </Text>
                  <Text style={styles.softBoxText}>
                    {(lang !== 'en' && currentDisease.description_localized) ||
                      currentDisease.description_en}
                  </Text>
                </View>
              ) : null}

              {displayedSymptoms && displayedSymptoms.length > 0 && (
                <View style={styles.softBox}>
                  <View style={styles.sectionIconHeading}>
                    <Search size={14} color="#1e293b" />
                    <Text style={styles.sectionHeadingText}>
                      {t('symptoms', lang)}
                    </Text>
                  </View>
                  <View style={styles.listGap}>
                    {displayedSymptoms.map((s, idx) => (
                      <View key={idx} style={styles.bulletItem}>
                        <Text style={styles.bulletDot}>•</Text>
                        <Text style={styles.bulletText}>{s}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {displayedTreatments && displayedTreatments.length > 0 && (
                <View>
                  <View style={styles.sectionIconHeading}>
                    <Pill size={14} color="#1e293b" />
                    <Text style={styles.sectionHeadingText}>
                      {t('treatment', lang)}
                    </Text>
                  </View>
                  <View style={styles.treatmentList}>
                    {displayedTreatments.map((step, idx) => (
                      <View key={idx} style={styles.treatmentStepCard}>
                        <View style={styles.stepNumCircle}>
                          <Text style={styles.stepNumText}>{idx + 1}</Text>
                        </View>
                        <Text style={styles.treatmentStepText}>{step}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {((lang !== 'en' && currentDisease.urgency_localized) ||
                currentDisease.urgency_en) ? (
                <View style={styles.urgencyBanner}>
                  <AlertTriangle size={16} color="#ffffff" />
                  <Text style={styles.urgencyText}>
                    {(lang !== 'en' && currentDisease.urgency_localized) ||
                      currentDisease.urgency_en}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <Text style={styles.emptyFallback}>{t('error', lang)}</Text>
          )}

          {displayedPrevention ? (
            <View style={styles.preventionCard}>
              <View style={styles.sectionIconHeading}>
                <ShieldCheck size={16} color="#1e293b" />
                <Text style={styles.sectionHeadingText}>
                  {t('prevention', lang)}
                </Text>
              </View>
              <Text style={styles.prevBody}>{displayedPrevention}</Text>
            </View>
          ) : null}
        </>
      )}

      {/* Scan Again Button */}
      <TouchableOpacity
        style={styles.scanAgainBtn}
        onPress={() => onNavigate('Home')}
        activeOpacity={0.85}
      >
        <RefreshCw size={16} color="#ffffff" />
        <Text style={styles.scanAgainText}>{t('scanAgain', lang)}</Text>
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

// ─────────────────────────────────────────────────────────────────────────────
// src/screens/ResultScreen.tsx
// Displays AI disease diagnosis result with multi-language TTS & share
// Clean Monochrome Black & White UI
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect, useRef } from 'react';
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
  Loader2,
} from 'lucide-react';
import { Language, t, normalizeLanguage, getLocalizedCropName } from '../utils/i18n';
import {
  getImage,
  saveToHistory,
  DetectionResult,
  DiseaseInfo,
} from '../utils/store';
import { apiClient } from '../shared/services/apiClient';

interface ResultScreenProps {
  lang: Language;
  result: DetectionResult;
  cropName: string;
  fromHistory?: boolean;
  onNavigate: (screen: string, params?: any) => void;
  onBack: () => void;
}

export const ResultScreen: React.FC<ResultScreenProps> = ({
  lang,
  result = {},
  cropName = '',
  fromHistory = false,
  onNavigate,
  onBack,
}) => {
  const { uri: imageUri } = getImage();
  const normLang = normalizeLanguage(lang);
  const [displayResult, setDisplayResult] = useState<DetectionResult>(result);
  const [isTranslating, setIsTranslating] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [shareToast, setShareToast] = useState(false);
  const savedRef = useRef(false);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());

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
    apiClient.diagnostics
      .translate(result, activeLang)
      .then((translated) => {
        if (!cancelled && translated) {
          setDisplayResult(translated);
        }
      })
      .catch((err) => {
        console.warn('[ResultScreen] Diagnosis translation fallback:', err);
      })
      .finally(() => {
        if (!cancelled) setIsTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lang, result]);

  useEffect(() => {
    if (savedRef.current) return;
    savedRef.current = true;
    if (fromHistory) return;

    if (result && Object.keys(result).length > 0) {
      saveToHistory({ imageUri, cropName, result }).catch((e) =>
        console.warn('ResultScreen auto-save error:', e)
      );
    }
  }, []);

  useEffect(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      const onVoicesChanged = () => {
        window.speechSynthesis.getVoices();
      };
      window.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);
      return () => {
        window.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
      };
    }
  }, []);

  useEffect(() => {
    return () => {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const diseases: DiseaseInfo[] = Array.isArray(displayResult?.diseases)
    ? displayResult.diseases
    : [];
  const currentDisease: DiseaseInfo | null =
    diseases.length > 0 ? diseases[Math.min(activeIndex, diseases.length - 1)] : null;

  const severityBadgeClass = (sev?: string) => {
    const s = sev?.toLowerCase();
    if (s === 'high' || s === 'critical') return 'bg-slate-900 border-slate-900 text-white';
    if (s === 'medium') return 'bg-slate-200 border-slate-300 text-slate-900';
    return 'bg-white border-slate-300 text-slate-900';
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
        : (normLang === 'ur' && d.treatment_ur && d.treatment_ur.length > 0
            ? d.treatment_ur
            : d.treatment_en) || [];
    const prevention =
      (normLang !== 'en' && displayResult.prevention_localized) ||
      (normLang === 'ur' && displayResult.prevention_ur) ||
      displayResult.prevention_en;

    const lines = [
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
    ];
    return lines.join('\n');
  };

  const handleShare = async () => {
    const text = buildShareText();
    if (navigator.share) {
      try {
        await navigator.share({ title: `${t('appName', lang)} — ${t('diagnosis', lang)}`, text });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(text);
      setShareToast(true);
      setTimeout(() => setShareToast(false), 2500);
    } catch {
      setShareToast(true);
      setTimeout(() => setShareToast(false), 2500);
    }
  };

  const buildSpokenText = (targetLang: Language): string => {
    const l = normalizeLanguage(targetLang);

    if (displayResult.rejection_code && displayResult.rejection_code !== 'NONE') {
      const reason =
        (l !== 'en' && displayResult.rejection_reason_localized) ||
        (l === 'ur' && displayResult.rejection_reason_ur) ||
        displayResult.rejection_reason_en ||
        '';
      switch (l) {
        case 'ur':
          return `تصویر واضح نہیں ہے یا پودے کی نہیں ہے۔ ${reason}۔ براہ کرم فصل یا پتے کی نئی صاف تصویر لیں۔`;
        case 'zh-CN':
          return `检测未通过：${reason}。请重新拍摄或上传清晰的农作物叶片照片。`;
        case 'hi-IN':
          return `छवि स्पष्ट नहीं है या पौधे की नहीं है। ${reason}। कृपया स्पष्ट नई तस्वीर लें।`;
        case 'es':
          return `Imagen no válida: ${reason}. Por favor tome una foto clara del cultivo.`;
        case 'pt-BR':
          return `Imagem inválida: ${reason}. Por favor, tire uma foto nítida da planta.`;
        case 'ar':
          return `الصورة غير واضحة أو غير نباتية. ${reason}. يرجى التقاط صورة واضحة لورقة النبات.`;
        case 'fr':
          return `Image non valide : ${reason}. Veuillez prendre une photo nette de la feuille.`;
        case 'bn':
          return `ছবি স্পষ্ট নয় বা উদ্ভিদের নয়। ${reason}। অনুগ্রহ করে পরিষ্কার পাতার ছবি তুলুন।`;
        case 'id':
          return `Gambar tidak valid: ${reason}. Silakan ambil foto daun tanaman yang jelas.`;
        case 'ru':
          return `Изображение недействительно: ${reason}. Сделайте четкое фото листа.`;
        case 'de':
          return `Bild ungültig: ${reason}. Bitte machen Sie ein scharfes Foto des Pflanzenblatts.`;
        case 'en':
        default:
          return `Image rejected: ${reason}. Please capture a sharp and clear photograph of a crop leaf.`;
      }
    }

    const localizedCropFallback = cropName ? getLocalizedCropName(cropName, l) : '';

    if (displayResult.is_healthy) {
      const crop =
        (l !== 'en' && displayResult.crop_detected_localized) ||
        (l === 'ur' && displayResult.crop_detected_ur) ||
        (displayResult.crop_detected_en ? getLocalizedCropName(displayResult.crop_detected_en, l) : '') ||
        localizedCropFallback;
      const prev =
        (l !== 'en' && displayResult.prevention_localized) ||
        (l === 'ur' && displayResult.prevention_ur) ||
        displayResult.prevention_en ||
        '';

      switch (l) {
        case 'ur':
          return `آپ کی فصل ${crop ? `(${crop}) ` : ''}مکمل تندرست اور صحت مند ہے۔ کسی قسم کی بیماری یا کیڑوں کے مضر اثرات نہیں پائے گئے۔ ${prev ? `حفاظتی تدابیر: ${prev}۔` : ''}`;
        case 'zh-CN':
          return `您的作物${crop ? `（${crop}）` : ''}非常健康，未检测到任何病虫害。${prev ? `预防建议：${prev}。` : ''}`;
        case 'hi-IN':
          return `आपकी फसल ${crop ? `(${crop}) ` : ''}पूरी तरह स्वस्थ है। कोई रोग या कीट नहीं पाया गया। ${prev ? `रोकथाम सलाह: ${prev}।` : ''}`;
        case 'es':
          return `Su cultivo ${crop ? `(${crop}) ` : ''}está completamente sano. No se detectó ninguna plaga ni enfermedad. ${prev ? `Prevención: ${prev}.` : ''}`;
        case 'pt-BR':
          return `Sua lavoura ${crop ? `(${crop}) ` : ''}está totalmente saudável. Nenhuma praga ou doença foi detectada. ${prev ? `Prevenção: ${prev}.` : ''}`;
        case 'ar':
          return `محصولك ${crop ? `(${crop}) ` : ''}سليم تمامًا وصحي. لم يتم اكتشاف أي أمراض أو آفات. ${prev ? `الإرشادات الوقائية: ${prev}.` : ''}`;
        case 'fr':
          return `Votre culture ${crop ? `(${crop}) ` : ''}est en bonne santé. Aucune maladie détectée. ${prev ? `Prévention : ${prev}.` : ''}`;
        case 'bn':
          return `আপনার ফসল ${crop ? `(${crop}) ` : ''}সম্পূর্ণ সুস্থ। কোনো রোগ বা পোকামাকড় পাওয়া যায়নি। ${prev ? `প্রতিরোধ: ${prev}।` : ''}`;
        case 'id':
          return `Tanaman Anda ${crop ? `(${crop}) ` : ''}sehat sepenuhnya. Tidak ada penyakit terdeteksi. ${prev ? `Pencegahan: ${prev}.` : ''}`;
        case 'ru':
          return `Ваша культура ${crop ? `(${crop}) ` : ''}полностью здорова. Заболевания не выявлены. ${prev ? `Профилактика: ${prev}.` : ''}`;
        case 'de':
          return `Ihre Kultur ${crop ? `(${crop}) ` : ''}ist völlig gesund. Keine Krankheit erkannt. ${prev ? `Vorbeugung: ${prev}.` : ''}`;
        case 'en':
        default:
          return `Your crop ${crop ? `(${crop}) ` : ''}is completely healthy. No disease or pest damage detected. ${prev ? `Prevention: ${prev}.` : ''}`;
      }
    }

    const d = currentDisease;
    if (!d) return '';

    const severityText = t(d.severity || 'low', l);
    const crop =
      (l !== 'en' && displayResult.crop_detected_localized) ||
      (l === 'ur' && displayResult.crop_detected_ur) ||
      (displayResult.crop_detected_en ? getLocalizedCropName(displayResult.crop_detected_en, l) : '') ||
      localizedCropFallback;
    const diseaseName =
      (l !== 'en' && d.disease_name_localized) ||
      (l === 'ur' && d.disease_name_ur) ||
      d.disease_name_en;
    const desc =
      (l !== 'en' && d.description_localized) ||
      (l === 'ur' && d.description_ur) ||
      d.description_en ||
      '';
    const symptoms =
      (l !== 'en' && d.symptoms_localized && d.symptoms_localized.length > 0
        ? d.symptoms_localized
        : l === 'ur' && d.symptoms_ur && d.symptoms_ur.length > 0
        ? d.symptoms_ur
        : d.symptoms_en) || [];
    const treatments =
      (l !== 'en' && d.treatment_localized && d.treatment_localized.length > 0
        ? d.treatment_localized
        : l === 'ur' && d.treatment_ur && d.treatment_ur.length > 0
        ? d.treatment_ur
        : d.treatment_en) || [];
    const urgency =
      (l !== 'en' && d.urgency_localized) ||
      (l === 'ur' && d.urgency_ur) ||
      d.urgency_en ||
      '';
    const prevention =
      (l !== 'en' && displayResult.prevention_localized) ||
      (l === 'ur' && displayResult.prevention_ur) ||
      displayResult.prevention_en ||
      '';

    if (l === 'ur') {
      const parts = [
        `فصل: ${crop || 'پودا'}۔`,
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

    if (l === 'zh-CN') {
      const parts = [
        `作物：${crop}。`,
        `诊断结果：${diseaseName}。`,
        `严重程度：${severityText}。`,
      ];
      if (desc) parts.push(`病情评估：${desc}。`);
      if (symptoms.length > 0) parts.push(`观察症状：${symptoms.join('，')}。`);
      if (treatments.length > 0) parts.push(`推荐防治方案：${treatments.join('；')}。`);
      if (urgency) parts.push(`处理时效：${urgency}。`);
      if (prevention) parts.push(`预防措施：${prevention}。`);
      return parts.join(' ');
    }

    if (l === 'hi-IN') {
      const parts = [
        `फसल: ${crop}।`,
        `रोग निदान: ${diseaseName}।`,
        `गंभीरता: ${severityText}।`,
      ];
      if (desc) parts.push(`मूल्यांकन: ${desc}।`);
      if (symptoms.length > 0) parts.push(`लक्षण: ${symptoms.join('। ')}।`);
      if (treatments.length > 0) parts.push(`अनुशंसित उपचार: ${treatments.join('। ')}।`);
      if (urgency) parts.push(`समय सीमा: ${urgency}।`);
      if (prevention) parts.push(`रोकथाम सलाह: ${prevention}।`);
      return parts.join(' ');
    }

    if (l === 'es') {
      const parts = [
        `Cultivo: ${crop}.`,
        `Diagnóstico: ${diseaseName}.`,
        `Nivel de riesgo: ${severityText}.`,
      ];
      if (desc) parts.push(`Evaluación: ${desc}`);
      if (symptoms.length > 0) parts.push(`Síntomas: ${symptoms.join(', ')}.`);
      if (treatments.length > 0) parts.push(`Tratamiento recomendado: ${treatments.join('. ')}.`);
      if (urgency) parts.push(`Plazo de acción: ${urgency}.`);
      if (prevention) parts.push(`Prevención: ${prevention}.`);
      return parts.join(' ');
    }

    if (l === 'pt-BR') {
      const parts = [
        `Cultura: ${crop}.`,
        `Diagnóstico: ${diseaseName}.`,
        `Nível de risco: ${severityText}.`,
      ];
      if (desc) parts.push(`Avaliação: ${desc}`);
      if (symptoms.length > 0) parts.push(`Sintomas observados: ${symptoms.join(', ')}.`);
      if (treatments.length > 0) parts.push(`Tratamento recomendado: ${treatments.join('. ')}.`);
      if (urgency) parts.push(`Prazo de ação: ${urgency}.`);
      if (prevention) parts.push(`Prevenção: ${prevention}.`);
      return parts.join(' ');
    }

    if (l === 'ar') {
      const parts = [
        `المحصول: ${crop}.`,
        `التشخيص: ${diseaseName}.`,
        `مستوى الخطورة: ${severityText}.`,
      ];
      if (desc) parts.push(`التقييم: ${desc}`);
      if (symptoms.length > 0) parts.push(`الأعراض: ${symptoms.join('، ')}.`);
      if (treatments.length > 0) parts.push(`خطة العلاج: ${treatments.join('، ')}.`);
      if (urgency) parts.push(`الجدول الزمني: ${urgency}.`);
      if (prevention) parts.push(`الوقاية: ${prevention}.`);
      return parts.join(' ');
    }

    if (l === 'fr') {
      const parts = [
        `Culture : ${crop}.`,
        `Diagnostic : ${diseaseName}.`,
        `Gravité : ${severityText}.`,
      ];
      if (desc) parts.push(`Évaluation : ${desc}`);
      if (symptoms.length > 0) parts.push(`Symptômes : ${symptoms.join(', ')}.`);
      if (treatments.length > 0) parts.push(`Traitement recommandé : ${treatments.join('. ')}.`);
      if (urgency) parts.push(`Délai d'action : ${urgency}.`);
      if (prevention) parts.push(`Prévention : ${prevention}.`);
      return parts.join(' ');
    }

    if (l === 'bn') {
      const parts = [
        `ফসল: ${crop}।`,
        `রোগ নির্ণয়: ${diseaseName}।`,
        `ঝুঁকির মাত্রা: ${severityText}।`,
      ];
      if (desc) parts.push(`মূল্যায়ন: ${desc}।`);
      if (symptoms.length > 0) parts.push(`লক্ষণসমূহ: ${symptoms.join(', ')}।`);
      if (treatments.length > 0) parts.push(`চিকিৎসা পরিকল্পনা: ${treatments.join('। ')}।`);
      if (urgency) parts.push(`জরুরি সময়সীমা: ${urgency}।`);
      if (prevention) parts.push(`প্রতিরোধ পরামর্শ: ${prevention}।`);
      return parts.join(' ');
    }

    if (l === 'id') {
      const parts = [
        `Tanaman: ${crop}.`,
        `Diagnosis: ${diseaseName}.`,
        `Tingkat risiko: ${severityText}.`,
      ];
      if (desc) parts.push(`Evaluasi: ${desc}`);
      if (symptoms.length > 0) parts.push(`Gejala teramati: ${symptoms.join(', ')}.`);
      if (treatments.length > 0) parts.push(`Rencana pengobatan: ${treatments.join('. ')}.`);
      if (urgency) parts.push(`Batas waktu tindakan: ${urgency}.`);
      if (prevention) parts.push(`Saran pencegahan: ${prevention}.`);
      return parts.join(' ');
    }

    if (l === 'ru') {
      const parts = [
        `Культура: ${crop}.`,
        `Диагноз: ${diseaseName}.`,
        `Степень риска: ${severityText}.`,
      ];
      if (desc) parts.push(`Оценка: ${desc}`);
      if (symptoms.length > 0) parts.push(`Симптомы: ${symptoms.join(', ')}.`);
      if (treatments.length > 0) parts.push(`Рекомендуемое лечение: ${treatments.join('. ')}.`);
      if (urgency) parts.push(`Срок действий: ${urgency}.`);
      if (prevention) parts.push(`Профилактика: ${prevention}.`);
      return parts.join(' ');
    }

    if (l === 'de') {
      const parts = [
        `Kultur: ${crop}.`,
        `Diagnose: ${diseaseName}.`,
        `Risikostufe: ${severityText}.`,
      ];
      if (desc) parts.push(`Bewertung: ${desc}`);
      if (symptoms.length > 0) parts.push(`Symptome: ${symptoms.join(', ')}.`);
      if (treatments.length > 0) parts.push(`Empfohlene Behandlung: ${treatments.join('. ')}.`);
      if (urgency) parts.push(`Zeitrahmen: ${urgency}.`);
      if (prevention) parts.push(`Vorbeugung: ${prevention}.`);
      return parts.join(' ');
    }

    const parts = [
      `Crop: ${crop || 'Plant'}.`,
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

  const handleSpeak = async () => {
    if (isSpeaking) {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsSpeaking(false);
      return;
    }

    if (isLoadingAudio) return;

    const text = buildSpokenText(normLang);
    if (!text || !text.trim()) return;

    const cacheKey = `${normLang}_${displayResult.scanCode || displayResult.crop_detected_en || cropName}_${activeIndex}`;
    const cachedAudio = audioCacheRef.current.get(cacheKey);

    if (cachedAudio) {
      try {
        if (audioPlayerRef.current) {
          audioPlayerRef.current.pause();
        }
        const audio = new Audio(`data:audio/wav;base64,${cachedAudio}`);
        audioPlayerRef.current = audio;
        audio.onended = () => setIsSpeaking(false);
        audio.onerror = () => setIsSpeaking(false);
        setIsSpeaking(true);
        await audio.play();
        return;
      } catch (err) {
        console.warn('[ResultScreen] Cached audio play error, regenerating:', err);
      }
    }

    setIsLoadingAudio(true);
    try {
      const audioRes = await apiClient.diagnostics.synthesizeSpeech(text, normLang);
      if (audioRes && audioRes.audioBase64) {
        audioCacheRef.current.set(cacheKey, audioRes.audioBase64);
        if (audioPlayerRef.current) {
          audioPlayerRef.current.pause();
        }
        const audio = new Audio(`data:${audioRes.mimeType || 'audio/wav'};base64,${audioRes.audioBase64}`);
        audioPlayerRef.current = audio;
        audio.onended = () => setIsSpeaking(false);
        audio.onerror = () => setIsSpeaking(false);
        setIsSpeaking(true);
        await audio.play();
        setIsLoadingAudio(false);
        return;
      }
    } catch (apiErr) {
      console.warn('[ResultScreen] TTS fallback to Web Speech:', apiErr);
    } finally {
      setIsLoadingAudio(false);
    }

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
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
      const targetSpeechLang = speechLangMap[normLang] || 'en-US';
      utterance.lang = targetSpeechLang;
      utterance.rate = normLang === 'ur' || normLang === 'ar' ? 0.88 : 0.95;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      if (voices && voices.length > 0) {
        if (normLang === 'ur') {
          const urVoice =
            voices.find((v) => v.lang.toLowerCase() === 'ur-pk' || v.lang.toLowerCase() === 'ur_pk') ||
            voices.find((v) => v.lang.toLowerCase().startsWith('ur')) ||
            voices.find((v) => v.name.toLowerCase().includes('urdu') || v.name.includes('اردو') || v.name.toLowerCase().includes('pakistan')) ||
            voices.find((v) => v.lang.toLowerCase().startsWith('hi') || v.name.toLowerCase().includes('hindi')) ||
            voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
          if (urVoice) utterance.voice = urVoice;
        } else {
          const langCode = targetSpeechLang.split('-')[0].toLowerCase();
          const matchedVoice =
            voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(targetSpeechLang.toLowerCase())) ||
            voices.find((v) => v.lang.toLowerCase().startsWith(langCode));
          if (matchedVoice) utterance.voice = matchedVoice;
        }
      }

      setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    }
  };

  const detectedCropLabel =
    (normLang !== 'en' && displayResult.crop_detected_localized) ||
    (normLang === 'ur' && displayResult.crop_detected_ur) ||
    (displayResult.crop_detected_en ? getLocalizedCropName(displayResult.crop_detected_en, normLang) : '') ||
    (cropName ? getLocalizedCropName(cropName, normLang) : '') ||
    '';

  const primaryDiseaseDisplayName = currentDisease
    ? (normLang !== 'en' && currentDisease.disease_name_localized) ||
      (normLang === 'ur' && currentDisease.disease_name_ur) ||
      currentDisease.disease_name_en
    : '';

  const diseaseDescription = currentDisease
    ? (normLang !== 'en' && currentDisease.description_localized) ||
      (normLang === 'ur' && currentDisease.description_ur) ||
      currentDisease.description_en
    : '';

  const diseaseSymptoms = currentDisease
    ? (normLang !== 'en' && currentDisease.symptoms_localized && currentDisease.symptoms_localized.length > 0
        ? currentDisease.symptoms_localized
        : normLang === 'ur' && currentDisease.symptoms_ur && currentDisease.symptoms_ur.length > 0
        ? currentDisease.symptoms_ur
        : currentDisease.symptoms_en) || []
    : [];

  const diseaseTreatments = currentDisease
    ? (normLang !== 'en' && currentDisease.treatment_localized && currentDisease.treatment_localized.length > 0
        ? currentDisease.treatment_localized
        : normLang === 'ur' && currentDisease.treatment_ur && currentDisease.treatment_ur.length > 0
        ? currentDisease.treatment_ur
        : currentDisease.treatment_en) || []
    : [];

  const diseaseUrgency = currentDisease
    ? (normLang !== 'en' && currentDisease.urgency_localized) ||
      (normLang === 'ur' && currentDisease.urgency_ur) ||
      currentDisease.urgency_en
    : '';

  const preventionText =
    (normLang !== 'en' && displayResult.prevention_localized) ||
    (normLang === 'ur' && displayResult.prevention_ur) ||
    displayResult.prevention_en;

  return (
    <div className="flex flex-col min-h-full pb-8 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between py-2 border-b border-slate-100 pb-3">
        <button
          onClick={onBack}
          className="w-10 h-10 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
        </button>

        <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-1.5">
          <Activity className="w-4 h-4 text-slate-800" />
          <span>{t('diagnosis', lang)}</span>
        </h2>

        <div className="flex items-center gap-2">
          <button
            onClick={handleSpeak}
            disabled={isLoadingAudio}
            title={t('voiceTtsPref', lang)}
            className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
              isLoadingAudio
                ? 'bg-slate-100 text-slate-800 border-slate-300'
                : isSpeaking
                ? 'bg-slate-900 text-white border-slate-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isLoadingAudio ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-800" />
            ) : isSpeaking ? (
              <Square className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>

          <button
            onClick={handleShare}
            title={t('share', lang)}
            className="w-10 h-10 rounded-full border border-slate-200 bg-white text-slate-700 flex items-center justify-center hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Share Toast */}
      {shareToast && (
        <div className="p-2.5 rounded-xl bg-slate-900 text-white text-center text-xs font-bold inline-flex items-center justify-center gap-1.5 w-full">
          <CheckCircle2 className="w-4 h-4" />
          <span>{t('copiedShare', lang)}</span>
        </div>
      )}

      {isTranslating && (
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>{t('translatingDiagnosis', lang)}</span>
        </div>
      )}

      {/* Crop Thumbnail */}
      {imageUri ? (
        <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 h-52">
          <img
            src={imageUri}
            alt="Scanned Crop"
            className="w-full h-full object-cover"
          />
        </div>
      ) : (
        <div className="h-24 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400">
          <Leaf className="w-8 h-8" />
        </div>
      )}

      {/* Rejection / Healthy / Disease Content */}
      {displayResult.rejection_code && displayResult.rejection_code !== 'NONE' ? (
        <div className="p-6 rounded-3xl border border-slate-300 bg-slate-50 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200 flex items-center justify-center mx-auto text-slate-900">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-lg font-black text-slate-900 mb-1">
              {displayResult.rejection_code === 'NON_PLANT_IMAGE'
                ? t('nonPlantDetected', lang)
                : t('imageNotClearTitle', lang)}
            </h3>
            <p className="text-xs font-semibold text-slate-600 leading-relaxed max-w-xs mx-auto">
              {(normLang !== 'en' && displayResult.rejection_reason_localized) ||
                (normLang === 'ur' && displayResult.rejection_reason_ur) ||
                displayResult.rejection_reason_en ||
                t('imageNotPlant', lang)}
            </p>
          </div>
          <button
            onClick={() => onNavigate('Scan')}
            className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{t('retakeClearPhoto', lang)}</span>
          </button>
        </div>
      ) : displayResult.is_healthy ? (
        <div className="p-5 rounded-2xl border border-slate-300 bg-slate-50 text-center space-y-2">
          <CheckCircle2 className="w-11 h-11 text-slate-900 mx-auto" />
          {detectedCropLabel && (
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-bold">
              {detectedCropLabel}
            </span>
          )}
          <h3 className="text-xl font-extrabold text-slate-900">
            {t('healthy', lang)}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {t('healthySummary', lang)}
          </p>

          {preventionText && (
            <div className="mt-3 text-left rtl:text-right border-t border-slate-200 pt-3">
              <h4 className="text-xs font-bold text-slate-900 mb-1 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-slate-800" />
                <span>{t('prevention', lang)}</span>
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                {preventionText}
              </p>
            </div>
          )}
        </div>
      ) : (
        <>
          {diseases.length > 1 && (
            <div>
              <span className="text-[11px] text-slate-500 block mb-1.5 font-semibold">
                {t('multipleDetected', lang)} ({diseases.length})
              </span>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {diseases.map((d, i) => {
                  const tabName =
                    (normLang !== 'en' && d.disease_name_localized) ||
                    (normLang === 'ur' && d.disease_name_ur) ||
                    d.disease_name_en.split('(')[0].trim() ||
                    `${t('disease', lang)} ${i + 1}`;
                  return (
                    <button
                      key={i}
                      onClick={() => setActiveIndex(i)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all border flex items-center gap-1.5 cursor-pointer ${
                        activeIndex === i
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span>{tabName}</span>
                      {typeof d.confidence === 'number' && d.confidence > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                            activeIndex === i
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {d.confidence}%
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {currentDisease ? (
            <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3.5">
              {(detectedCropLabel ||
                (typeof currentDisease.confidence === 'number' &&
                  currentDisease.confidence > 0)) && (
                <div className="flex flex-wrap gap-1.5">
                  {detectedCropLabel && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold uppercase text-slate-700">
                      {detectedCropLabel}
                    </span>
                  )}
                  {typeof currentDisease.confidence === 'number' &&
                    currentDisease.confidence > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-800">
                        {currentDisease.confidence}% {t('confidence', lang)}
                      </span>
                    )}
                </div>
              )}

              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <h3 className="text-base font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                    <Bug className="w-4 h-4 text-slate-800 shrink-0" />
                    <span>{primaryDiseaseDisplayName}</span>
                  </h3>
                  {normLang !== 'en' &&
                    primaryDiseaseDisplayName !== currentDisease.disease_name_en && (
                      <div className="text-xs font-semibold text-slate-500 mt-0.5">
                        {currentDisease.disease_name_en}
                      </div>
                    )}
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap shrink-0 ${severityBadgeClass(
                    currentDisease.severity
                  )}`}
                >
                  ● {t(currentDisease.severity || 'low', lang)}
                </span>
              </div>

              {diseaseDescription && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed">
                  <div className="font-bold text-slate-900 mb-1 text-[11px] uppercase">
                    {t('pathologicalAssessment', lang)}
                  </div>
                  <p>{diseaseDescription}</p>
                </div>
              )}

              {diseaseSymptoms.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                  <h4 className="text-xs font-bold text-slate-900 mb-2 inline-flex items-center gap-1.5">
                    <Search className="w-3.5 h-3.5 text-slate-800" />
                    <span>{t('symptoms', lang)}</span>
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {diseaseSymptoms.map((s, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-slate-900 font-bold shrink-0">•</span>
                        <span className="leading-relaxed">{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {diseaseTreatments.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-900 mb-2 inline-flex items-center gap-1.5">
                    <Pill className="w-3.5 h-3.5 text-slate-800" />
                    <span>{t('treatment', lang)}</span>
                  </h4>
                  <div className="space-y-2">
                    {diseaseTreatments.map((step, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                      >
                        <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <p className="text-xs text-slate-800 leading-relaxed font-medium">
                          {step}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {diseaseUrgency && (
                <div className="p-3.5 rounded-xl bg-slate-900 text-xs text-white font-semibold leading-relaxed flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-white shrink-0" />
                  <span>{diseaseUrgency}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="p-6 text-center text-xs text-slate-500">
              {t('error', lang)}
            </div>
          )}

          {preventionText && (
            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <h4 className="text-xs font-bold text-slate-900 mb-1.5 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-slate-800" />
                <span>{t('prevention', lang)}</span>
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                {preventionText}
              </p>
            </div>
          )}
        </>
      )}

      {/* Scan Again Button */}
      <button
        onClick={() => onNavigate('Home')}
        className="w-full py-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm transition-all active:scale-[0.98] inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        <RefreshCw className="w-4 h-4" />
        <span>{t('scanAgain', lang)}</span>
      </button>
    </div>
  );
};

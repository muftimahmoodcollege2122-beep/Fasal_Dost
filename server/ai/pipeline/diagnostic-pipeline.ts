// ─────────────────────────────────────────────────────────────────────────────
// server/ai/pipeline/diagnostic-pipeline.ts
// Multi-Stage Validated Crop Disease Diagnostic Pipeline
// Stage 1: Input Validation & Triage
// Stage 2: Specialized Vision Model Orchestration
// Stage 3: Clinical Schema & Safety Validation
// ─────────────────────────────────────────────────────────────────────────────

import type {
  DiagnosticResultDto,
  DiseaseDetailDto,
} from '../../modules/diagnostics/diagnostics.interface';
import { AI_LIMITS } from '../ai.reliability';

export const PIPELINE_VERSION = '2.0.0';

export type BackendLanguage =
  | 'en'
  | 'zh-CN'
  | 'hi-IN'
  | 'es'
  | 'pt-BR'
  | 'ar'
  | 'fr'
  | 'bn'
  | 'id'
  | 'ur'
  | 'ru'
  | 'de';

export const SUPPORTED_BACKEND_LANGUAGES: BackendLanguage[] = [
  'en',
  'zh-CN',
  'hi-IN',
  'es',
  'pt-BR',
  'ar',
  'fr',
  'bn',
  'id',
  'ur',
  'ru',
  'de',
];

export function normalizeBackendLang(raw?: string | null): BackendLanguage {
  if (!raw) return 'en';
  const trimmed = raw.trim();
  if ((SUPPORTED_BACKEND_LANGUAGES as string[]).includes(trimmed)) {
    return trimmed as BackendLanguage;
  }
  const lower = trimmed.toLowerCase();
  if (lower === 'zh' || lower.startsWith('zh-')) return 'zh-CN';
  if (lower === 'hi' || lower.startsWith('hi-')) return 'hi-IN';
  if (lower === 'pt' || lower.startsWith('pt-')) return 'pt-BR';
  if (lower === 'es' || lower.startsWith('es-')) return 'es';
  if (lower === 'ar' || lower.startsWith('ar-')) return 'ar';
  if (lower === 'fr' || lower.startsWith('fr-')) return 'fr';
  if (lower === 'bn' || lower.startsWith('bn-')) return 'bn';
  if (lower === 'id' || lower.startsWith('id-') || lower === 'in') return 'id';
  if (lower === 'ur' || lower.startsWith('ur-')) return 'ur';
  if (lower === 'ru' || lower.startsWith('ru-')) return 'ru';
  if (lower === 'de' || lower.startsWith('de-')) return 'de';
  return 'en';
}

export const LANGUAGE_NAMES: Record<BackendLanguage, string> = {
  en: 'English',
  'zh-CN': 'Mandarin Chinese (简体中文)',
  'hi-IN': 'Hindi (हिन्दी)',
  es: 'Spanish (Español)',
  'pt-BR': 'Brazilian Portuguese (Português)',
  ar: 'Arabic (العربية)',
  fr: 'French (Français)',
  bn: 'Bengali (বাংলা)',
  id: 'Indonesian (Bahasa Indonesia)',
  ur: 'Urdu (اردو)',
  ru: 'Russian (Русский)',
  de: 'German (Deutsch)',
};

export const LOCALIZED_AI_MESSAGES: Record<
  BackendLanguage,
  {
    imageRequired: string;
    unclearImage: string;
    nonPlantImage: string;
    aiFailed: string;
    unclearPrevention: string;
    nonPlantPrevention: string;
  }
> = {
  en: {
    imageRequired: 'Leaf or crop image is required.',
    unclearImage: 'The image is not clear or is too blurry. Please take a new clear close-up photograph under daylight.',
    nonPlantImage: 'Please choose a correct image. The uploaded photo does not appear to contain a plant or crop leaf.',
    aiFailed: 'AI vision models were unable to process this image right now. Please verify your connection or try with a clearer photo.',
    unclearPrevention: 'Please take a well-focused close-up photograph of the crop leaf under good daylight.',
    nonPlantPrevention: 'Please capture a clear photo of an affected crop leaf or plant stem.',
  },
  'zh-CN': {
    imageRequired: '必须提供植物或农作物叶片照片。',
    unclearImage: '图像不清晰或模糊。请在充足日光下重新拍摄一张清晰的农作物近照。',
    nonPlantImage: '请选择正确的图片。上传的照片似乎不包含植物或农作物叶片。',
    aiFailed: '人工智能视觉模型目前无法处理此图像。请检查网络连接或更换更清晰的照片。',
    unclearPrevention: '请在日光下拍摄农作物叶片清晰对焦的近距离照片。',
    nonPlantPrevention: '请拍摄受影响的农作物叶片或植物茎部的清晰照片。',
  },
  'hi-IN': {
    imageRequired: 'पौधे या फसल की तस्वीर आवश्यक है।',
    unclearImage: 'छवि स्पष्ट नहीं है या धुंधली है। कृपया दिन के उजाले में फसल की पत्ती की एक नई स्पष्ट तस्वीर लें।',
    nonPlantImage: 'कृपया सही छवि चुनें। अपलोड की गई तस्वीर में कोई पौधा या फसल की पत्ती दिखाई नहीं दे रही है।',
    aiFailed: 'एआई विज़न मॉडल अभी इस छवि को प्रोसेस करने में असमर्थ है। कृपया अपना कनेक्शन जांचें या अधिक स्पष्ट फोटो के साथ प्रयास करें।',
    unclearPrevention: 'कृपया दिन के उजाले में फसल की पत्ती की स्पष्ट फोकस वाली क्लोज़-अप तस्वीर लें।',
    nonPlantPrevention: 'कृपया प्रभावित फसल की पत्ती या तने की स्पष्ट तस्वीर लें।',
  },
  es: {
    imageRequired: 'Se requiere una imagen de la hoja o cultivo.',
    unclearImage: 'La imagen no es clara o está borrosa. Por favor, tome una nueva fotografía clara en primer plano bajo luz diurna.',
    nonPlantImage: 'Por favor, elija una imagen correcta. La foto cargada no parece contener una planta o hoja de cultivo.',
    aiFailed: 'Los modelos de visión por IA no pudieron procesar esta imagen en este momento. Verifique su conexión o intente con una foto más clara.',
    unclearPrevention: 'Tome una fotografía enfocada y en primer plano de la hoja del cultivo bajo luz natural.',
    nonPlantPrevention: 'Capture una foto clara de una hoja o tallo de cultivo afectado.',
  },
  'pt-BR': {
    imageRequired: 'É necessária uma imagem da folha ou plantação.',
    unclearImage: 'A imagem não está nítida ou está desfocada. Tire uma nova foto em close-up bem iluminada.',
    nonPlantImage: 'Escolha uma imagem correta. A foto enviada não parece conter uma planta ou folha agrícola.',
    aiFailed: 'Os modelos de visão por IA não conseguiram processar esta imagem agora. Verifique sua conexão ou tente uma foto mais nítida.',
    unclearPrevention: 'Tire uma foto bem focada da folha da plantação sob luz natural.',
    nonPlantPrevention: 'Capture uma foto clara da folha ou caule afetado.',
  },
  ar: {
    imageRequired: 'صورة النبات أو المحصول مطلوبة.',
    unclearImage: 'الصورة غير واضحة أو ضبابية. يرجى التقاط صورة مكبرة واضحة جديدة في ضوء النهار.',
    nonPlantImage: 'يرجى اختيار صورة صحيحة. لا يبدو أن الصورة المرفوعة تحتوي على نبات أو ورقة محصول.',
    aiFailed: 'تعذر على نماذج الرؤية بالذكاء الاصطناعي معالجة هذه الصورة حاليًا. يرجى التحقق من الاتصال أو المحاولة بصورة أكثر وضوحًا.',
    unclearPrevention: 'يرجى التقاط صورة مقربة واضحة ومحددة لورقة المحصول في ضوء النهار.',
    nonPlantPrevention: 'يرجى التقاط صورة واضحة لورقة المحصول أو الساق المصابة.',
  },
  fr: {
    imageRequired: 'Une image de la feuille ou de la culture est requise.',
    unclearImage: "L'image n'est pas nette ou est floue. Veuillez prendre une nouvelle photo nette à la lumière du jour.",
    nonPlantImage: 'Veuillez choisir une image valide. La photo ne semble contenir aucune plante ni feuille.',
    aiFailed: "Les modèles d'analyse IA n'ont pas pu traiter cette image. Vérifiez votre connexion ou essayez avec une photo plus nette.",
    unclearPrevention: 'Prenez une photo nette et rapprochée de la feuille sous la lumière du jour.',
    nonPlantPrevention: "Capturez une photo claire d'une feuille ou tige affectée.",
  },
  bn: {
    imageRequired: 'পাতা বা ফসলের ছবি প্রয়োজন।',
    unclearImage: 'ছবিটি স্পষ্ট নয় বা ঝাপসা। অনুগ্রহ করে দিনের আলোতে পাতার একটি স্পষ্ট কাছের ছবি তুলুন।',
    nonPlantImage: 'অনুগ্রহ করে সঠিক ছবি নির্বাচন করুন। আপলোড করা ছবিতে কোনো উদ্ভিদ বা ফসল দেখা যাচ্ছে না।',
    aiFailed: 'এই মুহূর্তে এআই মডেল ছবিটি বিশ্লেষণ করতে পারেনি। আপনার সংযোগ পরীক্ষা করুন বা স্পষ্ট ছবি দিন।',
    unclearPrevention: 'দিনের আলোতে ফসলের পাতার স্পষ্ট ও ফোকাস করা কাছের ছবি তুলুন।',
    nonPlantPrevention: 'আক্রান্ত পাতা বা কাণ্ডের একটি স্পষ্ট ছবি তুলুন।',
  },
  id: {
    imageRequired: 'Foto daun atau tanaman diperlukan.',
    unclearImage: 'Gambar tidak jelas atau buram. Silakan ambil foto jarak dekat yang tajam di bawah sinar matahari.',
    nonPlantImage: 'Pilih gambar yang sesuai. Foto yang diunggah tampaknya tidak memuat tanaman atau daun.',
    aiFailed: 'Model visi AI tidak dapat memproses gambar ini sekarang. Periksa koneksi Anda atau coba foto yang lebih jelas.',
    unclearPrevention: 'Ambil foto jarak dekat daun tanaman yang fokus di bawah cahaya alami.',
    nonPlantPrevention: 'Ambil foto yang jelas dari daun atau batang tanaman yang terdampak.',
  },
  ur: {
    imageRequired: 'پودے یا فصل کی تصویر کا ہونا ضروری ہے۔',
    unclearImage: 'تصویر واضح یا صاف نہیں ہے۔ براہ کرم دن کی روشنی میں فصل کے پتے کی صاف، واضح تصویر لیں۔',
    nonPlantImage: 'براہ کرم فصل یا پودے کی درست تصویر منتخب کریں۔ اپ لوڈ کردہ تصویر کسی پودے کی نہیں ہے۔',
    aiFailed: 'اے آئی وژن ماڈل اس وقت اس تصویر کا تجزیہ نہیں کر سکا۔ براہ کرم انٹرنیٹ کنیکشن چیک کریں یا مزید واضح تصویر لیں۔',
    unclearPrevention: 'براہ کرم دن کی روشنی میں متاثرہ پتے کی قریب سے صاف تصویر بنائیں۔',
    nonPlantPrevention: 'براہ کرم فصل کے متاثرہ حصے یا تنے کی تصویر لیں تاکہ درست تشخیص ہو سکے۔',
  },
  ru: {
    imageRequired: 'Требуется изображение листа или растения.',
    unclearImage: 'Изображение нечеткое или размытое. Пожалуйста, сделайте четкое фото крупным планом при дневном свете.',
    nonPlantImage: 'Пожалуйста, выберите подходящее изображение. На фото не обнаружено растений или листьев.',
    aiFailed: 'Модели ИИ не смогли обработать изображение. Проверьте подключение или сделайте более четкое фото.',
    unclearPrevention: 'Сделайте четкое фото пораженного листа крупным планом при хорошем дневном освещении.',
    nonPlantPrevention: 'Сделайте четкое фото пораженного листа или стебля растения.',
  },
  de: {
    imageRequired: 'Ein Bild des Blattes oder der Pflanze ist erforderlich.',
    unclearImage: 'Das Bild ist unscharf oder unklar. Bitte machen Sie eine neue scharfe Nahaufnahme bei Tageslicht.',
    nonPlantImage: 'Bitte wählen Sie ein passendes Bild aus. Das hochgeladene Foto scheint keine Pflanze zu zeigen.',
    aiFailed: 'Die KI-Bildmodelle konnten dieses Bild derzeit nicht verarbeiten. Prüfen Sie Ihre Verbindung oder nutzen Sie ein schärferes Foto.',
    unclearPrevention: 'Machen Sie eine scharfe Nahaufnahme des Pflanzenblatts bei gutem Tageslicht.',
    nonPlantPrevention: 'Machen Sie ein klares Foto eines betroffenen Pflanzenblatts oder Stängels.',
  },
};

export function getLocalizedAiMessage(
  lang = 'en',
  key: keyof (typeof LOCALIZED_AI_MESSAGES)['en']
): string {
  const norm = normalizeBackendLang(lang);
  return LOCALIZED_AI_MESSAGES[norm][key] || LOCALIZED_AI_MESSAGES.en[key];
}

export const STRICT_DIAGNOSTIC_PROMPT = `You are Dr. Fasal, Chief Plant Pathologist and Senior Agronomist at the Agricultural Research Council.
Examine the provided photograph of a plant or crop specimen and perform an authentic botanical disease and pathology diagnosis.

BOTANICAL DIAGNOSTIC DIRECTIVES:
1. SPECIMEN ACCEPTANCE:
- Damaged, necrotic, diseased, fungal-infected, yellowed, pest-infested, wilted, curling, chlorotic, or spotty leaves and stems ARE VALID CROP SPECIMENS and MUST BE EXAMINED AND DIAGNOSED.
- Accept any plant foliage, leaf, branch, stem, fruit, vegetable, or seedling (including leaves held by human hands/fingers or growing in fields/pots).
- Set rejection_code: "NON_PLANT_IMAGE" ONLY if the photo contains ZERO plant or agricultural material whatsoever (such as human face selfie, animal, car, electronics, furniture, building).
- Set rejection_code: "UNCLEAR_IMAGE" ONLY if the photo is pitch black, 100% blank, or completely corrupted.

2. PATHOLOGY & DISEASE DIAGNOSIS:
- If the foliage is clean and healthy: "is_healthy": true, "rejection_code": "NONE", "diseases": [].
- If diseased, infected, chlorotic, or pest-damaged: "is_healthy": false, "rejection_code": "NONE".
  Identify the specific disease name (including pathogen like fungus/bacteria/virus/pest/nutrient deficiency), severity ('low' | 'medium' | 'high' | 'critical'), realistic AI diagnostic confidence score (65 to 99), clinical pathology description, foliar symptoms observed, actionable chemical and organic treatments with exact active ingredients & dosages, and urgency timeline.

Return ONLY a valid JSON object matching:
{
  "crop_detected_en": "Crop/Plant Name in English",
  "crop_detected_localized": "Crop/Plant Name in ACTIVE USER LANGUAGE",
  "is_healthy": boolean,
  "overall_confidence": number,
  "rejection_code": "NONE" | "UNCLEAR_IMAGE" | "NON_PLANT_IMAGE",
  "rejection_reason_en": "Rejection reason if any in English",
  "rejection_reason_localized": "Rejection reason in ACTIVE USER LANGUAGE",
  "diseases": [
    {
      "disease_name_en": "Disease / Pathogen Name in English",
      "disease_name_localized": "Disease / Pathogen Name in ACTIVE USER LANGUAGE",
      "severity": "low" | "medium" | "high" | "critical",
      "confidence": number,
      "description_en": "Clinical pathology assessment in English",
      "description_localized": "Clinical pathology assessment in ACTIVE USER LANGUAGE",
      "symptoms_en": ["Symptom 1 in English", "Symptom 2 in English"],
      "symptoms_localized": ["Symptom 1 in ACTIVE USER LANGUAGE", "Symptom 2 in ACTIVE USER LANGUAGE"],
      "treatment_en": ["Chemical Treatment 1 with active ingredient & dosage in English", "Organic / Biological Control in English"],
      "treatment_localized": ["Chemical Treatment 1 in ACTIVE USER LANGUAGE", "Organic Control in ACTIVE USER LANGUAGE"],
      "urgency_en": "Urgency timeline in English",
      "urgency_localized": "Urgency timeline in ACTIVE USER LANGUAGE"
    }
  ],
  "prevention_en": "Preventive agronomic practices in English",
  "prevention_localized": "Preventive agronomic practices in ACTIVE USER LANGUAGE"
}`;

export interface SanitizedImageInput {
  cleanBase64: string;
  mimeType: string;
  isViable: boolean;
  oversized?: boolean;
  triageRejection?: DiagnosticResultDto;
}

export function validateAndSanitizeImageInput(
  imageBase64: string,
  userLang = 'en'
): SanitizedImageInput {
  const normLang = normalizeBackendLang(userLang);
  let mimeType = 'image/jpeg';
  const match = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
  if (match && match[1]) {
    mimeType = match[1];
  }

  const cleanBase64 = imageBase64
    .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '')
    .replace(/\s+/g, '');

  if (cleanBase64.length > AI_LIMITS.MAX_IMAGE_BASE64_CHARS) {
    return {
      cleanBase64: '',
      mimeType,
      isViable: false,
      oversized: true,
    };
  }

  if (cleanBase64.length < 300) {
    return {
      cleanBase64,
      mimeType,
      isViable: false,
      triageRejection: {
        scanCode: `SCAN-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
        is_valid_plant: false,
        is_image_clear: false,
        rejection_code: 'UNCLEAR_IMAGE',
        rejection_reason_en: 'The image is not clear or is too small. Please take a new clear photo.',
        rejection_reason_ur: normLang === 'ur' ? getLocalizedAiMessage('ur', 'unclearImage') : undefined,
        rejection_reason_localized: getLocalizedAiMessage(normLang, 'unclearImage'),
        image_quality: 'unclear',
        crop_detected_en: 'Unclear Specimen',
        crop_detected_ur: normLang === 'ur' ? 'غیر واضح نمونہ' : undefined,
        crop_detected_localized: 'Unclear Specimen',
        overall_confidence: 0,
        is_healthy: false,
        diseases: [],
        prevention_en: 'Please take a clear, well-focused close-up photograph of the crop leaf under daylight.',
        prevention_ur: normLang === 'ur' ? getLocalizedAiMessage('ur', 'unclearPrevention') : undefined,
        prevention_localized: getLocalizedAiMessage(normLang, 'unclearPrevention'),
        language: normLang,
        ai_provider: 'local-triage',
        ai_model: 'input-validator-v2',
        createdAt: new Date().toISOString(),
      },
    };
  }

  return {
    cleanBase64,
    mimeType,
    isViable: true,
  };
}

export function buildDiagnosticPrompt(cropName?: string, userLang = 'en'): string {
  const normLang = normalizeBackendLang(userLang);
  const langName = LANGUAGE_NAMES[normLang] || 'English';
  const cropHint = cropName?.trim() || '';
  const userPrompt = cropHint
    ? `The crop is reported as: ${cropHint}. Perform an authentic botanical pathology examination.`
    : 'Examine the specimen, identify the crop species, and perform an authentic botanical pathology examination.';

  const langDirective = `ACTIVE USER LANGUAGE: "${langName}" (${normLang}).
IMPORTANT: You MUST populate EVERY *_localized field (crop_detected_localized, rejection_reason_localized, disease_name_localized, description_localized, symptoms_localized, treatment_localized, urgency_localized, prevention_localized) in fluent, natural ${langName}. Keep English fields (*_en) in English.`;

  return `${STRICT_DIAGNOSTIC_PROMPT}\n\n${userPrompt}\n${langDirective}\nDiagnose this crop specimen now.`;
}

function parseJsonObjectFromRaw(rawText: string): any | null {
  if (!rawText || !rawText.trim()) return null;
  const clean = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  let parsed: any = null;
  try {
    parsed = JSON.parse(clean);
  } catch {
    const jsonMatch = clean.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        parsed = JSON.parse(jsonMatch[0]);
      } catch {
        // Ignore unparseable JSON fragment
      }
    }
  }

  if (!parsed || typeof parsed !== 'object') return null;
  if (Array.isArray(parsed)) parsed = parsed[0] || {};
  return parsed;
}

export function validateClinicalDiagnosisOutput(
  rawText: string,
  cropHint = '',
  userLang = 'en'
): DiagnosticResultDto | null {
  const normLang = normalizeBackendLang(userLang);
  const parsed = parseJsonObjectFromRaw(rawText);
  if (!parsed) return null;

  const isUr = normLang === 'ur';
  const hasDiseases =
    (Array.isArray(parsed.diseases) && parsed.diseases.length > 0) ||
    !!parsed.disease_name_en ||
    !!parsed.disease_name ||
    !!parsed.disease;
  const isExplicitlyHealthy = parsed.is_healthy === true || parsed.health_status === 'healthy';

  if (
    !hasDiseases &&
    !isExplicitlyHealthy &&
    (parsed.rejection_code === 'NON_PLANT_IMAGE' ||
      (parsed.is_plant === false && parsed.is_valid_plant === false))
  ) {
    return {
      is_valid_plant: false,
      is_image_clear: true,
      rejection_code: 'NON_PLANT_IMAGE',
      rejection_reason_en:
        parsed.rejection_reason_en ||
        'Please choose a correct image. The uploaded photo does not appear to contain a plant or crop leaf.',
      rejection_reason_ur: isUr
        ? parsed.rejection_reason_ur ||
          parsed.rejection_reason_localized ||
          getLocalizedAiMessage('ur', 'nonPlantImage')
        : undefined,
      rejection_reason_localized:
        parsed.rejection_reason_localized ||
        (isUr ? parsed.rejection_reason_ur : undefined) ||
        getLocalizedAiMessage(normLang, 'nonPlantImage'),
      image_quality: 'unclear',
      crop_detected_en: parsed.crop_detected_en || 'Non-Plant Object',
      crop_detected_ur: isUr
        ? parsed.crop_detected_ur || parsed.crop_detected_localized || 'غیر نباتاتی چیز'
        : undefined,
      crop_detected_localized:
        parsed.crop_detected_localized || parsed.crop_detected_en || 'Non-Plant Object',
      overall_confidence: 0,
      is_healthy: false,
      diseases: [],
      prevention_en: 'Please capture a clear photo of an affected crop leaf or plant stem.',
      prevention_localized:
        parsed.prevention_localized || getLocalizedAiMessage(normLang, 'nonPlantPrevention'),
      language: normLang,
    };
  }

  if (
    !hasDiseases &&
    !isExplicitlyHealthy &&
    (parsed.rejection_code === 'UNCLEAR_IMAGE' ||
      (parsed.is_clear === false && parsed.is_valid_plant === false))
  ) {
    return {
      is_valid_plant: true,
      is_image_clear: false,
      rejection_code: 'UNCLEAR_IMAGE',
      rejection_reason_en:
        parsed.rejection_reason_en ||
        'The image is not clear. Please take a new clear, well-focused image.',
      rejection_reason_ur: isUr
        ? parsed.rejection_reason_ur ||
          parsed.rejection_reason_localized ||
          getLocalizedAiMessage('ur', 'unclearImage')
        : undefined,
      rejection_reason_localized:
        parsed.rejection_reason_localized ||
        (isUr ? parsed.rejection_reason_ur : undefined) ||
        getLocalizedAiMessage(normLang, 'unclearImage'),
      image_quality: 'blurry',
      crop_detected_en: parsed.crop_detected_en || cropHint || 'Unclear Specimen',
      crop_detected_ur: isUr
        ? parsed.crop_detected_ur || parsed.crop_detected_localized || 'غیر واضح نمونہ'
        : undefined,
      crop_detected_localized:
        parsed.crop_detected_localized ||
        parsed.crop_detected_en ||
        cropHint ||
        'Unclear Specimen',
      overall_confidence: 0,
      is_healthy: false,
      diseases: [],
      prevention_en: 'Please take a well-focused close-up photograph under good daylight.',
      prevention_localized:
        parsed.prevention_localized || getLocalizedAiMessage(normLang, 'unclearPrevention'),
      language: normLang,
    };
  }

  const cropDetected =
    parsed.crop_detected_en || parsed.crop || parsed.plant || cropHint || 'Plant Specimen';
  const isHealthy =
    !hasDiseases &&
    (parsed.is_healthy === true ||
      parsed.health_status === 'healthy' ||
      (Array.isArray(parsed.diseases) && parsed.diseases.length === 0));

  let diseases: DiseaseDetailDto[] = [];
  if (Array.isArray(parsed.diseases) && parsed.diseases.length > 0) {
    diseases = parsed.diseases.map((d: any) => {
      const diseaseNameEn = d.disease_name_en || d.disease_name || d.name || 'Foliar Pathology';
      const descEn =
        d.description_en ||
        d.description ||
        'Pathological lesions and tissue necrosis identified on specimen foliage.';
      const symptomsEn = Array.isArray(d.symptoms_en)
        ? d.symptoms_en
        : Array.isArray(d.symptoms)
          ? d.symptoms
          : ['Foliar chlorosis and lesion development'];
      const treatmentEn = Array.isArray(d.treatment_en)
        ? d.treatment_en
        : Array.isArray(d.treatment)
          ? d.treatment
          : ['Apply targeted fungicide or bactericide foliar treatment'];
      const urgencyEn = d.urgency_en || d.urgency || 'Treat within 48-72 hours to prevent spread';

      return {
        disease_name_en: diseaseNameEn,
        disease_name_ur: isUr
          ? d.disease_name_ur || d.disease_name_localized || ''
          : d.disease_name_ur || '',
        disease_name_localized:
          d.disease_name_localized ||
          (isUr ? d.disease_name_ur : undefined) ||
          diseaseNameEn,
        severity: ['low', 'medium', 'high', 'critical'].includes(d.severity?.toLowerCase())
          ? d.severity.toLowerCase()
          : 'medium',
        confidence:
          typeof d.confidence === 'number' && d.confidence > 0
            ? Math.min(100, Math.max(10, Math.round(d.confidence)))
            : parsed.overall_confidence || 88,
        description_en: descEn,
        description_ur: isUr
          ? d.description_ur || d.description_localized || ''
          : d.description_ur || '',
        description_localized:
          d.description_localized ||
          (isUr ? d.description_ur : undefined) ||
          descEn,
        symptoms_en: symptomsEn,
        symptoms_ur: isUr && Array.isArray(d.symptoms_localized)
          ? d.symptoms_ur && d.symptoms_ur.length > 0
            ? d.symptoms_ur
            : d.symptoms_localized
          : Array.isArray(d.symptoms_ur)
            ? d.symptoms_ur
            : [],
        symptoms_localized: Array.isArray(d.symptoms_localized)
          ? d.symptoms_localized
          : isUr && Array.isArray(d.symptoms_ur) && d.symptoms_ur.length > 0
            ? d.symptoms_ur
            : symptomsEn,
        treatment_en: treatmentEn,
        treatment_ur: isUr && Array.isArray(d.treatment_localized)
          ? d.treatment_ur && d.treatment_ur.length > 0
            ? d.treatment_ur
            : d.treatment_localized
          : Array.isArray(d.treatment_ur)
            ? d.treatment_ur
            : [],
        treatment_localized: Array.isArray(d.treatment_localized)
          ? d.treatment_localized
          : isUr && Array.isArray(d.treatment_ur) && d.treatment_ur.length > 0
            ? d.treatment_ur
            : treatmentEn,
        urgency_en: urgencyEn,
        urgency_ur: isUr
          ? d.urgency_ur || d.urgency_localized || ''
          : d.urgency_ur || '',
        urgency_localized:
          d.urgency_localized ||
          (isUr ? d.urgency_ur : undefined) ||
          urgencyEn,
      };
    });
  } else if (!isHealthy && (parsed.disease_name_en || parsed.disease_name || parsed.disease)) {
    const dNameEn = parsed.disease_name_en || parsed.disease_name || parsed.disease;
    const descEn =
      parsed.description_en ||
      parsed.description ||
      'Pathological condition identified on specimen tissue.';
    const symptomsEn = Array.isArray(parsed.symptoms_en)
      ? parsed.symptoms_en
      : Array.isArray(parsed.symptoms)
        ? parsed.symptoms
        : ['Foliar symptoms visible on leaf surface'];
    const treatmentEn = Array.isArray(parsed.treatment_en)
      ? parsed.treatment_en
      : Array.isArray(parsed.treatment)
        ? parsed.treatment
        : ['Apply targeted crop protection treatment'];
    const urgencyEn =
      parsed.urgency_en || parsed.urgency || 'Apply timely treatment within 48 hours';

    diseases = [
      {
        disease_name_en: dNameEn,
        disease_name_ur: isUr
          ? parsed.disease_name_ur || parsed.disease_name_localized || ''
          : parsed.disease_name_ur || '',
        disease_name_localized:
          parsed.disease_name_localized ||
          (isUr ? parsed.disease_name_ur : undefined) ||
          dNameEn,
        severity: ['low', 'medium', 'high', 'critical'].includes(parsed.severity?.toLowerCase())
          ? parsed.severity.toLowerCase()
          : 'medium',
        confidence:
          typeof parsed.confidence === 'number' && parsed.confidence > 0
            ? Math.min(100, Math.max(10, Math.round(parsed.confidence)))
            : parsed.overall_confidence || 88,
        description_en: descEn,
        description_ur: isUr
          ? parsed.description_ur || parsed.description_localized || ''
          : parsed.description_ur || '',
        description_localized:
          parsed.description_localized ||
          (isUr ? parsed.description_ur : undefined) ||
          descEn,
        symptoms_en: symptomsEn,
        symptoms_ur: isUr && Array.isArray(parsed.symptoms_localized)
          ? parsed.symptoms_ur && parsed.symptoms_ur.length > 0
            ? parsed.symptoms_ur
            : parsed.symptoms_localized
          : Array.isArray(parsed.symptoms_ur)
            ? parsed.symptoms_ur
            : [],
        symptoms_localized: Array.isArray(parsed.symptoms_localized)
          ? parsed.symptoms_localized
          : isUr && Array.isArray(parsed.symptoms_ur) && parsed.symptoms_ur.length > 0
            ? parsed.symptoms_ur
            : symptomsEn,
        treatment_en: treatmentEn,
        treatment_ur: isUr && Array.isArray(parsed.treatment_localized)
          ? parsed.treatment_ur && parsed.treatment_ur.length > 0
            ? parsed.treatment_ur
            : parsed.treatment_localized
          : Array.isArray(parsed.treatment_ur)
            ? parsed.treatment_ur
            : [],
        treatment_localized: Array.isArray(parsed.treatment_localized)
          ? parsed.treatment_localized
          : isUr && Array.isArray(parsed.treatment_ur) && parsed.treatment_ur.length > 0
            ? parsed.treatment_ur
            : treatmentEn,
        urgency_en: urgencyEn,
        urgency_ur: isUr
          ? parsed.urgency_ur || parsed.urgency_localized || ''
          : parsed.urgency_ur || '',
        urgency_localized:
          parsed.urgency_localized ||
          (isUr ? parsed.urgency_ur : undefined) ||
          urgencyEn,
      },
    ];
  }

  if (diseases.length > 1) {
    diseases.sort((a, b) => (b.confidence || 0) - (a.confidence || 0));
  }

  const preventionEn =
    parsed.prevention_en ||
    parsed.prevention ||
    'Maintain optimal soil drainage, balanced fertilization, and monitor for vectors.';

  return {
    is_valid_plant: true,
    is_image_clear: true,
    rejection_code: 'NONE',
    image_quality: 'good',
    crop_detected_en: cropDetected,
    crop_detected_ur: isUr
      ? parsed.crop_detected_ur || parsed.crop_detected_localized || ''
      : parsed.crop_detected_ur || '',
    crop_detected_localized:
      parsed.crop_detected_localized ||
      (isUr ? parsed.crop_detected_ur : undefined) ||
      cropDetected,
    overall_confidence:
      typeof parsed.overall_confidence === 'number' && parsed.overall_confidence > 0
        ? Math.min(100, Math.max(10, Math.round(parsed.overall_confidence)))
        : isHealthy
          ? 95
          : diseases[0]?.confidence || 88,
    is_healthy: isHealthy,
    diseases: isHealthy ? [] : diseases,
    prevention_en: preventionEn,
    prevention_ur: isUr
      ? parsed.prevention_ur || parsed.prevention_localized || ''
      : parsed.prevention_ur || '',
    prevention_localized:
      parsed.prevention_localized ||
      (isUr ? parsed.prevention_ur : undefined) ||
      preventionEn,
    language: normLang,
  };
}

export function buildDiagnosisTranslationPrompt(
  diagnosis: DiagnosticResultDto,
  targetLang: string
): string {
  const normLang = normalizeBackendLang(targetLang);
  const langName = LANGUAGE_NAMES[normLang] || 'English';

  const sourcePayload = {
    crop_detected_en: diagnosis.crop_detected_en || '',
    rejection_reason_en: diagnosis.rejection_reason_en || '',
    prevention_en: diagnosis.prevention_en || '',
    diseases: (diagnosis.diseases || []).map((d) => ({
      disease_name_en: d.disease_name_en || '',
      description_en: d.description_en || '',
      symptoms_en: Array.isArray(d.symptoms_en) ? d.symptoms_en : [],
      treatment_en: Array.isArray(d.treatment_en) ? d.treatment_en : [],
      urgency_en: d.urgency_en || '',
    })),
  };

  return `You are an expert agricultural pathologist and multilingual translator.
Translate the following crop disease diagnosis accurately into fluent, natural ${langName} (${normLang}), keeping agricultural chemical names and dosages clear and easy for farmers to understand.

Source JSON:
${JSON.stringify(sourcePayload)}

Return ONLY a valid JSON object with the exact same structure and array lengths:
{
  "crop_detected_localized": "string",
  "rejection_reason_localized": "string",
  "prevention_localized": "string",
  "diseases": [
    {
      "disease_name_localized": "string",
      "description_localized": "string",
      "symptoms_localized": ["string"],
      "treatment_localized": ["string"],
      "urgency_localized": "string"
    }
  ]
}`;
}

export function mergeTranslatedDiagnosis(
  original: DiagnosticResultDto,
  rawText: string,
  targetLang: string
): DiagnosticResultDto {
  const normLang = normalizeBackendLang(targetLang);
  const parsed = parseJsonObjectFromRaw(rawText);
  if (!parsed) return original;

  const isUr = normLang === 'ur';
  const translatedDiseasesRaw = Array.isArray(parsed.diseases) ? parsed.diseases : [];

  const mergedDiseases: DiseaseDetailDto[] = (original.diseases || []).map((origDisease, idx) => {
    const td = translatedDiseasesRaw[idx] || {};
    const localizedName =
      typeof td.disease_name_localized === 'string' && td.disease_name_localized.trim()
        ? td.disease_name_localized.trim()
        : origDisease.disease_name_en;
    const localizedDesc =
      typeof td.description_localized === 'string' && td.description_localized.trim()
        ? td.description_localized.trim()
        : origDisease.description_en;
    const localizedSymptoms =
      Array.isArray(td.symptoms_localized) && td.symptoms_localized.length > 0
        ? td.symptoms_localized.map((s: any) => String(s))
        : origDisease.symptoms_en;
    const localizedTreatment =
      Array.isArray(td.treatment_localized) && td.treatment_localized.length > 0
        ? td.treatment_localized.map((s: any) => String(s))
        : origDisease.treatment_en;
    const localizedUrgency =
      typeof td.urgency_localized === 'string' && td.urgency_localized.trim()
        ? td.urgency_localized.trim()
        : origDisease.urgency_en;

    return {
      ...origDisease,
      disease_name_localized: localizedName,
      description_localized: localizedDesc,
      symptoms_localized: localizedSymptoms,
      treatment_localized: localizedTreatment,
      urgency_localized: localizedUrgency,
      ...(isUr
        ? {
            disease_name_ur: localizedName,
            description_ur: localizedDesc,
            symptoms_ur: localizedSymptoms,
            treatment_ur: localizedTreatment,
            urgency_ur: localizedUrgency,
          }
        : {}),
    };
  });

  const cropLoc =
    typeof parsed.crop_detected_localized === 'string' && parsed.crop_detected_localized.trim()
      ? parsed.crop_detected_localized.trim()
      : original.crop_detected_en;
  const rejLoc =
    typeof parsed.rejection_reason_localized === 'string' &&
    parsed.rejection_reason_localized.trim()
      ? parsed.rejection_reason_localized.trim()
      : original.rejection_reason_en;
  const prevLoc =
    typeof parsed.prevention_localized === 'string' && parsed.prevention_localized.trim()
      ? parsed.prevention_localized.trim()
      : original.prevention_en;

  return {
    ...original,
    crop_detected_localized: cropLoc,
    rejection_reason_localized: rejLoc,
    prevention_localized: prevLoc,
    ...(isUr
      ? {
          crop_detected_ur: cropLoc,
          rejection_reason_ur: rejLoc,
          prevention_ur: prevLoc,
        }
      : {}),
    diseases: mergedDiseases,
    language: normLang,
  };
}

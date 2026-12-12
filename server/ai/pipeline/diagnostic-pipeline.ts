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

export const PIPELINE_VERSION = '2.0.0';

export const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  ur: 'Urdu (اردو)',
  zh: 'Mandarin Chinese (中文)',
  hi: 'Hindi (हिन्दी)',
  es: 'Spanish (Español)',
  ar: 'Arabic (العربية)',
};

export const LOCALIZED_AI_MESSAGES: Record<
  string,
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
  ur: {
    imageRequired: 'پودے یا فصل کی تصویر کا ہونا ضروری ہے۔',
    unclearImage: 'تصویر واضح یا صاف نہیں ہے۔ براہ کرم دن کی روشنی میں فصل کے پتے کی صاف، واضح تصویر لیں۔',
    nonPlantImage: 'براہ کرم فصل یا پودے کی درست تصویر منتخب کریں۔ اپ لوڈ کردہ تصویر کسی پودے کی نہیں ہے۔',
    aiFailed: 'اے آئی وژن ماڈل اس وقت اس تصویر کا تجزیہ نہیں کر سکا۔ براہ کرم انٹرنیٹ کنیکشن چیک کریں یا مزید واضح تصویر لیں۔',
    unclearPrevention: 'براہ کرم دن کی روشنی میں متاثرہ پتے کی قریب سے صاف تصویر بنائیں۔',
    nonPlantPrevention: 'براہ کرم فصل کے متاثرہ حصے یا تنے کی تصویر لیں تاکہ درست تشخیص ہو سکے۔',
  },
  zh: {
    imageRequired: '必须提供植物或农作物叶片照片。',
    unclearImage: '图像不清晰或模糊。请在充足日光下重新拍摄一张清晰的农作物近照。',
    nonPlantImage: '请选择正确的图片。上传的照片似乎不包含植物或农作物叶片。',
    aiFailed: '人工智能视觉模型目前无法处理此图像。请检查网络连接或更换更清晰的照片。',
    unclearPrevention: '请在日光下拍摄农作物叶片清晰对焦的近距离照片。',
    nonPlantPrevention: '请拍摄受影响的农作物叶片或植物茎部的清晰照片。',
  },
  hi: {
    imageRequired: 'पौधे या फसल की तस्वीर आवश्यक है।',
    unclearImage: 'छवि स्पष्ट या धुंधली नहीं है। कृपया दिन के उजाले में फसल की पत्ती की एक नई स्पष्ट तस्वीर लें।',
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
  ar: {
    imageRequired: 'صورة النبات أو المحصول مطلوبة.',
    unclearImage: 'الصورة غير واضحة أو ضبابية. يرجى التقاط صورة مكبرة واضحة جديدة في ضوء النهار.',
    nonPlantImage: 'يرجى اختيار صورة صحيحة. لا يبدو أن الصورة المرفوعة تحتوي على نبات أو ورقة محصول.',
    aiFailed: 'تعذر على نماذج الرؤية بالذكاء الاصطناعي معالجة هذه الصورة حاليًا. يرجى التحقق من الاتصال أو المحاولة بصورة أوسع وضوحًا.',
    unclearPrevention: 'يرجى التقاط صورة مقربة واضحة ومحددة لورقة المحصول في ضوء النهار.',
    nonPlantPrevention: 'يرجى التقاط صورة واضحة لورقة المحصول أو الساق المصابة.',
  },
};

export function getLocalizedAiMessage(
  lang = 'en',
  key: keyof (typeof LOCALIZED_AI_MESSAGES)['en']
): string {
  const langKey = LOCALIZED_AI_MESSAGES[lang] ? lang : 'en';
  return LOCALIZED_AI_MESSAGES[langKey][key] || LOCALIZED_AI_MESSAGES.en[key];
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
  "crop_detected_localized": "Crop/Plant Name in user active language",
  "crop_detected_ur": "فصل کا نام اردو میں",
  "is_healthy": boolean,
  "overall_confidence": number,
  "rejection_code": "NONE" | "UNCLEAR_IMAGE" | "NON_PLANT_IMAGE",
  "rejection_reason_en": "Rejection reason if any in English",
  "rejection_reason_localized": "Rejection reason in user active language",
  "diseases": [
    {
      "disease_name_en": "Disease / Pathogen Name in English",
      "disease_name_localized": "Disease / Pathogen Name in user active language",
      "disease_name_ur": "بیماری کا نام اردو میں",
      "severity": "low" | "medium" | "high" | "critical",
      "confidence": number,
      "description_en": "Clinical pathology assessment in English",
      "description_localized": "Clinical pathology assessment in user active language",
      "symptoms_en": ["Symptom 1 in English", "Symptom 2 in English"],
      "symptoms_localized": ["Symptom 1 in user active language", "Symptom 2 in user active language"],
      "treatment_en": ["Chemical Treatment 1 with active ingredient & dosage in English", "Organic / Biological Control in English"],
      "treatment_localized": ["Chemical Treatment 1 in user active language", "Organic Control in user active language"],
      "urgency_en": "Urgency timeline in English",
      "urgency_localized": "Urgency timeline in user active language"
    }
  ],
  "prevention_en": "Preventive agronomic practices in English",
  "prevention_localized": "Preventive agronomic practices in user active language",
  "prevention_ur": "حفاظتی تدابیر اور دیکھ بھال"
}`;

export interface SanitizedImageInput {
  cleanBase64: string;
  mimeType: string;
  isViable: boolean;
  triageRejection?: DiagnosticResultDto;
}

export function validateAndSanitizeImageInput(
  imageBase64: string,
  userLang = 'en'
): SanitizedImageInput {
  let mimeType = 'image/jpeg';
  const match = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
  if (match && match[1]) {
    mimeType = match[1];
  }

  const cleanBase64 = imageBase64
    .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '')
    .replace(/\s+/g, '');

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
        rejection_reason_ur: 'تصویر واضح یا صاف نہیں ہے۔ براہ کرم نئی صاف تصویر لیں۔',
        rejection_reason_localized: getLocalizedAiMessage(userLang, 'unclearImage'),
        image_quality: 'unclear',
        crop_detected_en: 'Unclear Specimen',
        crop_detected_ur: 'غیر واضح نمونہ',
        crop_detected_localized: 'Unclear Specimen',
        overall_confidence: 0,
        is_healthy: false,
        diseases: [],
        prevention_en: 'Please take a clear, well-focused close-up photograph of the crop leaf under daylight.',
        prevention_ur: 'براہ کرم دن کی روشنی میں متاثرہ پتے یا تنے کی صاف تصویر لیں۔',
        prevention_localized: getLocalizedAiMessage(userLang, 'unclearPrevention'),
        language: userLang,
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
  const langName = LANGUAGE_NAMES[userLang] || 'English';
  const cropHint = cropName?.trim() || '';
  const userPrompt = cropHint
    ? `The crop is reported as: ${cropHint}. Perform an authentic botanical pathology examination.`
    : 'Examine the specimen, identify the crop species, and perform an authentic botanical pathology examination.';

  const langDirective = `ACTIVE USER LANGUAGE: "${langName}" (${userLang}).
IMPORTANT: You MUST write the localized fields (crop_detected_localized, disease_name_localized, description_localized, symptoms_localized, treatment_localized, urgency_localized, prevention_localized) in fluent, natural ${langName}.`;

  return `${STRICT_DIAGNOSTIC_PROMPT}\n\n${userPrompt}\n${langDirective}\nDiagnose this crop specimen now.`;
}

export function validateClinicalDiagnosisOutput(
  rawText: string,
  cropHint = '',
  userLang = 'en'
): DiagnosticResultDto | null {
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

  if (Array.isArray(parsed)) {
    parsed = parsed[0] || {};
  }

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
      rejection_reason_ur:
        parsed.rejection_reason_ur ||
        'براہ کرم پودوں یا فصل سے متعلق درست تصویر منتخب کریں۔ اپ لوڈ کردہ تصویر کسی فصل یا پودے کی نہیں ہے۔',
      rejection_reason_localized:
        parsed.rejection_reason_localized ||
        parsed.rejection_reason_en ||
        getLocalizedAiMessage(userLang, 'nonPlantImage'),
      image_quality: 'unclear',
      crop_detected_en: parsed.crop_detected_en || 'Non-Plant Object',
      crop_detected_ur: parsed.crop_detected_ur || 'غیر نباتاتی چیز',
      crop_detected_localized:
        parsed.crop_detected_localized || parsed.crop_detected_en || 'Non-Plant Object',
      overall_confidence: 0,
      is_healthy: false,
      diseases: [],
      prevention_en: 'Please capture a clear photo of an affected crop leaf or plant stem.',
      prevention_localized:
        parsed.prevention_localized || getLocalizedAiMessage(userLang, 'nonPlantPrevention'),
      language: userLang,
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
      rejection_reason_ur:
        parsed.rejection_reason_ur ||
        'تصویر واضح یا صاف نہیں ہے۔ براہ کرم نئی صاف تصویر لیں۔',
      rejection_reason_localized:
        parsed.rejection_reason_localized ||
        parsed.rejection_reason_en ||
        getLocalizedAiMessage(userLang, 'unclearImage'),
      image_quality: 'blurry',
      crop_detected_en: parsed.crop_detected_en || cropHint || 'Unclear Specimen',
      crop_detected_ur: parsed.crop_detected_ur || 'غیر واضح نمونہ',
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
        parsed.prevention_localized || getLocalizedAiMessage(userLang, 'unclearPrevention'),
      language: userLang,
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
    diseases = parsed.diseases.map((d: any) => ({
      disease_name_en: d.disease_name_en || d.disease_name || d.name || 'Foliar Pathology',
      disease_name_ur:
        d.disease_name_ur || (userLang === 'ur' ? d.disease_name_localized : '') || '',
      disease_name_localized:
        d.disease_name_localized ||
        d.disease_name_ur ||
        d.disease_name_en ||
        d.disease_name ||
        'Foliar Pathology',
      severity: ['low', 'medium', 'high', 'critical'].includes(d.severity?.toLowerCase())
        ? d.severity.toLowerCase()
        : 'medium',
      confidence:
        typeof d.confidence === 'number' && d.confidence > 0
          ? Math.min(100, Math.max(10, Math.round(d.confidence)))
          : parsed.overall_confidence || 88,
      description_en:
        d.description_en ||
        d.description ||
        'Pathological lesions and tissue necrosis identified on specimen foliage.',
      description_ur:
        d.description_ur || (userLang === 'ur' ? d.description_localized || d.description : '') || '',
      description_localized:
        d.description_localized ||
        d.description_ur ||
        d.description_en ||
        d.description ||
        'Pathological lesions and tissue necrosis identified on specimen foliage.',
      symptoms_en: Array.isArray(d.symptoms_en)
        ? d.symptoms_en
        : Array.isArray(d.symptoms)
          ? d.symptoms
          : ['Foliar chlorosis and lesion development'],
      symptoms_ur: Array.isArray(d.symptoms_ur)
        ? d.symptoms_ur
        : userLang === 'ur' && Array.isArray(d.symptoms_localized)
          ? d.symptoms_localized
          : [],
      symptoms_localized: Array.isArray(d.symptoms_localized)
        ? d.symptoms_localized
        : Array.isArray(d.symptoms_ur)
          ? d.symptoms_ur
          : Array.isArray(d.symptoms_en)
            ? d.symptoms_en
            : Array.isArray(d.symptoms)
              ? d.symptoms
              : ['Foliar chlorosis and lesion development'],
      treatment_en: Array.isArray(d.treatment_en)
        ? d.treatment_en
        : Array.isArray(d.treatment)
          ? d.treatment
          : ['Apply targeted fungicide or bactericide foliar treatment'],
      treatment_ur: Array.isArray(d.treatment_ur)
        ? d.treatment_ur
        : userLang === 'ur' && Array.isArray(d.treatment_localized)
          ? d.treatment_localized
          : [],
      treatment_localized: Array.isArray(d.treatment_localized)
        ? d.treatment_localized
        : Array.isArray(d.treatment_ur)
          ? d.treatment_ur
          : Array.isArray(d.treatment_en)
            ? d.treatment_en
            : Array.isArray(d.treatment)
              ? d.treatment
              : ['Apply targeted fungicide or bactericide foliar treatment'],
      urgency_en: d.urgency_en || d.urgency || 'Treat within 48-72 hours to prevent spread',
      urgency_ur: d.urgency_ur || (userLang === 'ur' ? d.urgency_localized || d.urgency : '') || '',
      urgency_localized:
        d.urgency_localized ||
        d.urgency_ur ||
        d.urgency_en ||
        d.urgency ||
        'Treat within 48-72 hours to prevent spread',
    }));
  } else if (!isHealthy && (parsed.disease_name_en || parsed.disease_name || parsed.disease)) {
    const dNameEn = parsed.disease_name_en || parsed.disease_name || parsed.disease;
    diseases = [
      {
        disease_name_en: dNameEn,
        disease_name_ur:
          parsed.disease_name_ur || (userLang === 'ur' ? parsed.disease_name_localized : '') || '',
        disease_name_localized: parsed.disease_name_localized || parsed.disease_name_ur || dNameEn,
        severity: ['low', 'medium', 'high', 'critical'].includes(parsed.severity?.toLowerCase())
          ? parsed.severity.toLowerCase()
          : 'medium',
        confidence:
          typeof parsed.confidence === 'number' && parsed.confidence > 0
            ? Math.min(100, Math.max(10, Math.round(parsed.confidence)))
            : parsed.overall_confidence || 88,
        description_en:
          parsed.description_en ||
          parsed.description ||
          'Pathological condition identified on specimen tissue.',
        description_ur:
          parsed.description_ur ||
          (userLang === 'ur' ? parsed.description_localized || parsed.description : '') ||
          '',
        description_localized:
          parsed.description_localized ||
          parsed.description_ur ||
          parsed.description_en ||
          parsed.description ||
          'Pathological condition identified on specimen tissue.',
        symptoms_en: Array.isArray(parsed.symptoms_en)
          ? parsed.symptoms_en
          : Array.isArray(parsed.symptoms)
            ? parsed.symptoms
            : ['Foliar symptoms visible on leaf surface'],
        symptoms_ur: Array.isArray(parsed.symptoms_ur)
          ? parsed.symptoms_ur
          : userLang === 'ur' && Array.isArray(parsed.symptoms_localized)
            ? parsed.symptoms_localized
            : [],
        symptoms_localized: Array.isArray(parsed.symptoms_localized)
          ? parsed.symptoms_localized
          : Array.isArray(parsed.symptoms_ur)
            ? parsed.symptoms_ur
            : Array.isArray(parsed.symptoms_en)
              ? parsed.symptoms_en
              : ['Foliar symptoms visible on leaf surface'],
        treatment_en: Array.isArray(parsed.treatment_en)
          ? parsed.treatment_en
          : Array.isArray(parsed.treatment)
            ? parsed.treatment
            : ['Apply targeted crop protection treatment'],
        treatment_ur: Array.isArray(parsed.treatment_ur)
          ? parsed.treatment_ur
          : userLang === 'ur' && Array.isArray(parsed.treatment_localized)
            ? parsed.treatment_localized
            : [],
        treatment_localized: Array.isArray(parsed.treatment_localized)
          ? parsed.treatment_localized
          : Array.isArray(parsed.treatment_ur)
            ? parsed.treatment_ur
            : Array.isArray(parsed.treatment_en)
              ? parsed.treatment_en
              : ['Apply targeted crop protection treatment'],
        urgency_en:
          parsed.urgency_en || parsed.urgency || 'Apply timely treatment within 48 hours',
        urgency_ur:
          parsed.urgency_ur ||
          (userLang === 'ur' ? parsed.urgency_localized || parsed.urgency : '') ||
          '',
        urgency_localized:
          parsed.urgency_localized ||
          parsed.urgency_ur ||
          parsed.urgency_en ||
          parsed.urgency ||
          'Apply timely treatment within 48 hours',
      },
    ];
  }

  return {
    is_valid_plant: true,
    is_image_clear: true,
    rejection_code: 'NONE',
    image_quality: 'good',
    crop_detected_en: cropDetected,
    crop_detected_ur:
      parsed.crop_detected_ur || (userLang === 'ur' ? parsed.crop_detected_localized : '') || '',
    crop_detected_localized:
      parsed.crop_detected_localized || parsed.crop_detected_ur || cropDetected,
    overall_confidence:
      typeof parsed.overall_confidence === 'number' && parsed.overall_confidence > 0
        ? Math.min(100, Math.max(10, Math.round(parsed.overall_confidence)))
        : isHealthy
          ? 95
          : diseases[0]?.confidence || 88,
    is_healthy: isHealthy,
    diseases: isHealthy ? [] : diseases,
    prevention_en:
      parsed.prevention_en ||
      parsed.prevention ||
      'Maintain optimal soil drainage, balanced fertilization, and monitor for vectors.',
    prevention_ur:
      parsed.prevention_ur || (userLang === 'ur' ? parsed.prevention_localized : '') || '',
    prevention_localized:
      parsed.prevention_localized ||
      parsed.prevention_ur ||
      parsed.prevention_en ||
      'Maintain optimal soil drainage, balanced fertilization, and monitor for vectors.',
    language: userLang,
  };
}

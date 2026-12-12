// ─────────────────────────────────────────────────────────────────────────────
// mobile/screens/OnboardingScreen.tsx
// 4-Point Farmer Onboarding Flow (Clean Monochrome Black & White)
// Identical to src/screens/OnboardingScreen.tsx
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import {
  User,
  Phone,
  MapPin,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Globe,
} from 'lucide-react-native';
import { Language, PROVINCES, SUPPORTED_LANGUAGES } from '../utils/i18n';
import { saveFarmerProfile, setLang } from '../utils/store';

export function OnboardingScreen({
  currentLang,
  onLanguageChange,
  onComplete,
}: {
  currentLang: Language;
  onLanguageChange: (lang: Language) => void;
  onComplete: () => void;
}) {
  const [step, setStep] = useState(1);
  const [selectedLanguage, setSelectedLanguage] = useState<Language>(currentLang);

  const handleSelectLanguage = (langCode: Language) => {
    setSelectedLanguage(langCode);
    setLang(langCode);
    onLanguageChange(langCode);
  };

  const activeLang = selectedLanguage || currentLang || 'en';

  const txts: Record<Language, any> = {
    ur: {
      title: 'کسان پروفائل سیٹ اپ',
      step1Heading: 'اپنی زبان منتخب کریں',
      step1Sub: 'زرعی مشوروں اور ایپ کے استعمال کے لیے اپنی پسندیدہ زبان کا انتخاب کریں',
      step2Heading: 'آپ کا نام کیا ہے؟',
      step2Sub: 'براہ کرم اپنا مکمل نام درج کریں',
      step2Label: 'مکمل نام *',
      step2Placeholder: 'مثلاً محمد طارق خان',
      step2Help: 'آپ کا نام آپ کے پروفائل پر ظاہر ہوگا',
      step3Heading: 'آپ کا موبائل نمبر',
      step3Sub: 'بیماریوں کے الرٹ اور زرعی معلومات کے لیے فعال نمبر',
      step3Label: 'موبائل نمبر *',
      step3Placeholder: '0300 1234567',
      step3Help: 'پاکستان کے تمام نیٹ ورکس پر کارآمد',
      step4Heading: 'گاؤں اور فارم کا لوکیشن',
      step4Sub: 'علاقائی موسم اور زرعی الرٹس کی معلومات کے لیے',
      villageLabel: 'گاؤں / چک / علاقے کا نام *',
      villagePlaceholder: 'مثلاً چک نمبر 204 آر بی، منانوالہ',
      provinceLabel: 'صوبہ *',
      districtLabel: 'ضلع *',
      districtPlaceholder: 'مثلاً فیصل آباد',
      tehsilLabel: 'تحصیل',
      tehsilPlaceholder: 'مثلاً جڑانوالہ',
      continueBtn: 'آگے بڑھیں',
      finishBtn: 'سیٹ اپ مکمل کریں',
      saving: 'سیٹ اپ مکمل ہو رہا ہے...',
    },
    en: {
      title: 'Farmer Setup',
      step1Heading: 'Select Your Language',
      step1Sub: 'Choose your preferred language for advice and app interface',
      step2Heading: 'What is your Name?',
      step2Sub: 'Please enter your full name',
      step2Label: 'Full Name *',
      step2Placeholder: 'e.g. Muhammad Tariq Khan',
      step2Help: 'Your name will appear on your farmer profile',
      step3Heading: 'Your Mobile Number',
      step3Sub: 'Active contact number for crop disease advisories',
      step3Label: 'Mobile Number *',
      step3Placeholder: '0300 1234567',
      step3Help: 'Supports all active mobile networks',
      step4Heading: 'Village & Farm Location',
      step4Sub: 'Locate your farm for tailored regional disease alerts',
      villageLabel: 'Village / Chak / Area Name *',
      villagePlaceholder: 'e.g. Chak 204 RB, Manawala',
      provinceLabel: 'Province *',
      districtLabel: 'District *',
      districtPlaceholder: 'e.g. Faisalabad',
      tehsilLabel: 'Tehsil',
      tehsilPlaceholder: 'e.g. Jaranwala',
      continueBtn: 'Continue',
      finishBtn: 'Complete Setup & Enter App',
      saving: 'Finalizing Setup...',
    },
    zh: {
      title: '农户设置',
      step1Heading: '选择您的语言',
      step1Sub: '选择您希望的农艺建议和界面语言',
      step2Heading: '您的姓名是什么？',
      step2Sub: '请输入您的完整姓名',
      step2Label: '完整姓名 *',
      step2Placeholder: '例如：张伟',
      step2Help: '您的姓名将显示在农户主页中',
      step3Heading: '您的手机号码',
      step3Sub: '用于接收病虫害预警',
      step3Label: '手机号码 *',
      step3Placeholder: '0300 1234567',
      step3Help: '支持所有主要移动网络',
      step4Heading: '村庄与农场位置',
      step4Sub: '定位农场以获取区域预警和天气',
      villageLabel: '村庄 / 区域名称 *',
      villagePlaceholder: '例如：曼纳瓦拉',
      provinceLabel: '省份 *',
      districtLabel: '地区/县 *',
      districtPlaceholder: '例如：费萨拉巴德',
      tehsilLabel: '乡镇/街道',
      tehsilPlaceholder: '例如：贾兰瓦拉',
      continueBtn: '继续',
      finishBtn: '完成设置并进入',
      saving: '正在完成设置...',
    },
    hi: {
      title: 'किसान सेटअप',
      step1Heading: 'अपनी भाषा चुनें',
      step1Sub: 'कृषि सलाह और इंटरफेस के लिए अपनी भाषा चुनें',
      step2Heading: 'आपका नाम क्या है?',
      step2Sub: 'कृपया अपना पूरा नाम दर्ज करें',
      step2Label: 'पूरा नाम *',
      step2Placeholder: 'उदा. मोहम्मद तारिक खान',
      step2Help: 'आपका नाम किसान प्रोफाइल पर दिखाई देगा',
      step3Heading: 'आपका मोबाइल नंबर',
      step3Sub: 'फसल सलाह के लिए सक्रिय नंबर',
      step3Label: 'मोबाइल नंबर *',
      step3Placeholder: '0300 1234567',
      step3Help: 'सभी मोबाइल नेटवर्क पर चालू',
      step4Heading: 'गांव और खेत का स्थान',
      step4Sub: 'स्थानीय मौसम और सलाह प्राप्त करने के लिए स्थान दर्ज करें',
      villageLabel: 'गांव / क्षेत्र का नाम *',
      villagePlaceholder: 'उदा. मनावाला',
      provinceLabel: 'प्रांत / राज्य *',
      districtLabel: 'जिला *',
      districtPlaceholder: 'उदा. फैसलाबाद',
      tehsilLabel: 'तहसील',
      tehsilPlaceholder: 'उदा. जरांवाला',
      continueBtn: 'आगे बढ़ें',
      finishBtn: 'सेटअप पूरा करें',
      saving: 'अंतिम रूप दिया जा रहा है...',
    },
    es: {
      title: 'Configuración de Agricultor',
      step1Heading: 'Seleccione su idioma',
      step1Sub: 'Elija su idioma preferido para consejos e interfaz',
      step2Heading: '¿Cuál es su nombre?',
      step2Sub: 'Ingrese su nombre completo',
      step2Label: 'Nombre completo *',
      step2Placeholder: 'ej. Muhammad Tariq Khan',
      step2Help: 'Su nombre aparecerá en su perfil de agricultor',
      step3Heading: 'Su número de teléfono móvil',
      step3Sub: 'Contacto para alertas agrícolas',
      step3Label: 'Número de teléfono *',
      step3Placeholder: '0300 1234567',
      step3Help: 'Soporta redes móviles',
      step4Heading: 'Ubicación de la finca',
      step4Sub: 'Para datos climáticos y alertas regionales',
      villageLabel: 'Nombre de la aldea / zona *',
      villagePlaceholder: 'ej. Manawala',
      provinceLabel: 'Provincia *',
      districtLabel: 'Distrito *',
      districtPlaceholder: 'ej. Faisalabad',
      tehsilLabel: 'Municipio',
      tehsilPlaceholder: 'ej. Jaranwala',
      continueBtn: 'Continuar',
      finishBtn: 'Completar e ingresar',
      saving: 'Finalizando...',
    },
    ar: {
      title: 'إعداد المزارع',
      step1Heading: 'اختر لغتك المفضلة',
      step1Sub: 'اختر اللغة المناسبة للحصول على الإرشادات والواجهة',
      step2Heading: 'ما هو اسمك؟',
      step2Sub: 'يرجى إدخال اسمك الكامل',
      step2Label: 'الاسم الكامل *',
      step2Placeholder: 'مثال: محمد طارق خان',
      step2Help: 'سيظهر اسمك في ملفك الشخصي',
      step3Heading: 'رقم هاتفك المحمول',
      step3Sub: 'رقم اتصال لتنبيهات أمراض المحاصيل',
      step3Label: 'رقم الهاتف المحمول *',
      step3Placeholder: '0300 1234567',
      step3Help: 'يدعم جميع شبكات الهاتف المحمول',
      step4Heading: 'موقع المزرعة والقرية',
      step4Sub: 'تحديد موقع مزرعتك للحصول على التنبيهات الإقليمية',
      villageLabel: 'اسم القرية / المنطقة *',
      villagePlaceholder: 'مثال: ماناولا',
      provinceLabel: 'المحافظة / الإقليم *',
      districtLabel: 'المنطقة *',
      districtPlaceholder: 'مثال: فيصل آباد',
      tehsilLabel: 'المركز / النواحي',
      tehsilPlaceholder: 'مثال: جرانوالا',
      continueBtn: 'متابعة',
      finishBtn: 'إكمال الإعداد والدخول',
      saving: 'جاري إنهاء الإعداد...',
    },
  };

  const tVal = txts[activeLang] || txts.en;

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [province, setProvince] = useState('Punjab');
  const [district, setDistrict] = useState('');
  const [tehsil, setTehsil] = useState('');
  const [villageArea, setVillageArea] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validateCurrentStep = (): boolean => {
    setErrorMsg('');
    if (step === 1) {
      if (!selectedLanguage) {
        setErrorMsg('Please select your preferred language.');
        return false;
      }
      return true;
    }
    if (step === 2) {
      if (!fullName.trim() || fullName.trim().length < 2) {
        setErrorMsg('Please enter your full name.');
        return false;
      }
      return true;
    }
    if (step === 3) {
      const cleanPhone = phoneNumber.replace(/[\s-]/g, '');
      if (!cleanPhone || cleanPhone.length < 10) {
        setErrorMsg('Please enter a valid active mobile phone number.');
        return false;
      }
      return true;
    }
    if (step === 4) {
      if (!villageArea.trim()) {
        setErrorMsg('Please enter your village, town, or local area.');
        return false;
      }
      if (!district.trim()) {
        setErrorMsg('Please enter your district.');
        return false;
      }
      return true;
    }
    return true;
  };

  const handleNext = async () => {
    if (!validateCurrentStep()) return;
    if (step < 4) {
      setStep((s) => s + 1);
    } else {
      await handleFinishOnboarding();
    }
  };

  const handlePrev = () => {
    setErrorMsg('');
    if (step > 1) setStep((s) => s - 1);
  };

  const handleFinishOnboarding = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      setLang(selectedLanguage as Language);
      await saveFarmerProfile({
        name: fullName.trim(),
        phone: phoneNumber.trim(),
        province,
        district: district.trim(),
        tehsil: tehsil.trim(),
        village: villageArea.trim(),
        savedAt: new Date().toISOString(),
      });
      onComplete();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save information. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      keyboardShouldPersistTaps="handled"
    >
      <View>
        {/* Top Bar */}
        <View style={styles.header}>
          {step > 1 ? (
            <TouchableOpacity style={styles.backBtn} onPress={handlePrev}>
              <ArrowLeft size={16} color="#334155" />
            </TouchableOpacity>
          ) : (
            <View style={styles.fdBadge}>
              <Text style={styles.fdBadgeText}>FD</Text>
            </View>
          )}
          <Text style={styles.headerTitle}>
            {tVal.title} · {step}/4
          </Text>
          <Text style={styles.pctText}>{Math.round((step / 4) * 100)}%</Text>
        </View>

        {/* 4-Step Progress Bar */}
        <View style={styles.progressRow}>
          {[1, 2, 3, 4].map((s) => (
            <View
              key={s}
              style={[styles.progressSegment, s <= step && styles.progressSegmentActive]}
            />
          ))}
        </View>

        {errorMsg ? (
          <View style={styles.errorBox}>
            <AlertCircle size={16} color="#0f172a" />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        ) : null}

        {/* STEP 1: LANGUAGE */}
        {step === 1 && (
          <View>
            <View style={styles.stepHeader}>
              <View style={styles.stepIconBox}>
                <Globe size={24} color="#0f172a" />
              </View>
              <Text style={styles.stepTitle}>{tVal.step1Heading}</Text>
              <Text style={styles.stepSub}>{tVal.step1Sub}</Text>
            </View>

            <View style={styles.langGrid}>
              {SUPPORTED_LANGUAGES.map((langItem) => {
                const isSelected = selectedLanguage === langItem.code;
                return (
                  <TouchableOpacity
                    key={langItem.code}
                    style={[styles.langCard, isSelected && styles.langCardSelected]}
                    onPress={() => handleSelectLanguage(langItem.code)}
                  >
                    <View style={styles.langTopRow}>
                      <Text style={[styles.langName, isSelected && styles.langNameSelected]}>
                        {langItem.name}
                      </Text>
                      {isSelected && <CheckCircle2 size={16} color="#ffffff" />}
                    </View>
                    <Text style={[styles.langNative, isSelected && styles.textWhite]}>
                      {langItem.native}
                    </Text>
                    <Text style={[styles.langPop, isSelected && styles.langPopSelected]}>
                      {langItem.population}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* STEP 2: FULL NAME */}
        {step === 2 && (
          <View>
            <View style={styles.stepHeader}>
              <View style={styles.stepIconBox}>
                <User size={24} color="#0f172a" />
              </View>
              <Text style={styles.stepTitle}>{tVal.step2Heading}</Text>
              <Text style={styles.stepSub}>{tVal.step2Sub}</Text>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.inputLabel}>{tVal.step2Label}</Text>
              <View style={styles.inputRow}>
                <User size={16} color="#94a3b8" style={styles.inputIcon} />
                <TextInput
                  style={styles.textInput}
                  placeholder={tVal.step2Placeholder}
                  placeholderTextColor="#94a3b8"
                  value={fullName}
                  onChangeText={setFullName}
                />
              </View>
              <Text style={styles.helperText}>{tVal.step2Help}</Text>
            </View>
          </View>
        )}

        {/* STEP 3: PHONE NUMBER */}
        {step === 3 && (
          <View>
            <View style={styles.stepHeader}>
              <View style={styles.stepIconBox}>
                <Phone size={24} color="#0f172a" />
              </View>
              <Text style={styles.stepTitle}>{tVal.step3Heading}</Text>
              <Text style={styles.stepSub}>{tVal.step3Sub}</Text>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.inputLabel}>{tVal.step3Label}</Text>
              <View style={styles.inputRow}>
                <Phone size={16} color="#94a3b8" style={styles.inputIcon} />
                <TextInput
                  style={styles.textInput}
                  placeholder={tVal.step3Placeholder}
                  placeholderTextColor="#94a3b8"
                  keyboardType="phone-pad"
                  value={phoneNumber}
                  onChangeText={setPhoneNumber}
                />
              </View>
              <Text style={styles.helperText}>{tVal.step3Help}</Text>
            </View>
          </View>
        )}

        {/* STEP 4: VILLAGE & FARM LOCATION */}
        {step === 4 && (
          <View>
            <View style={styles.stepHeader}>
              <View style={styles.stepIconBox}>
                <MapPin size={24} color="#0f172a" />
              </View>
              <Text style={styles.stepTitle}>{tVal.step4Heading}</Text>
              <Text style={styles.stepSub}>{tVal.step4Sub}</Text>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.inputLabel}>{tVal.villageLabel}</Text>
              <TextInput
                style={styles.simpleInput}
                placeholder={tVal.villagePlaceholder}
                placeholderTextColor="#94a3b8"
                value={villageArea}
                onChangeText={setVillageArea}
              />

              <Text style={[styles.inputLabel, { marginTop: 12 }]}>{tVal.provinceLabel}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.provinceRow}
              >
                {PROVINCES.map((p) => {
                  const active = province === p;
                  return (
                    <TouchableOpacity
                      key={p}
                      style={[styles.provinceChip, active && styles.provinceChipActive]}
                      onPress={() => setProvince(p)}
                    >
                      <Text style={[styles.provinceText, active && styles.textWhite]}>
                        {p}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.twoCol}>
                <View style={styles.colItem}>
                  <Text style={styles.inputLabel}>{tVal.districtLabel}</Text>
                  <TextInput
                    style={styles.simpleInput}
                    placeholder={tVal.districtPlaceholder}
                    placeholderTextColor="#94a3b8"
                    value={district}
                    onChangeText={setDistrict}
                  />
                </View>
                <View style={styles.colItem}>
                  <Text style={styles.inputLabel}>{tVal.tehsilLabel}</Text>
                  <TextInput
                    style={styles.simpleInput}
                    placeholder={tVal.tehsilPlaceholder}
                    placeholderTextColor="#94a3b8"
                    value={tehsil}
                    onChangeText={setTehsil}
                  />
                </View>
              </View>
            </View>
          </View>
        )}
      </View>

      <TouchableOpacity
        style={[styles.continueBtn, submitting && styles.disabledBtn]}
        onPress={handleNext}
        disabled={submitting}
      >
        {submitting ? (
          <View style={styles.btnContent}>
            <ActivityIndicator size="small" color="#ffffff" />
            <Text style={styles.continueText}>{tVal.saving}</Text>
          </View>
        ) : step === 4 ? (
          <View style={styles.btnContent}>
            <Text style={styles.continueText}>{tVal.finishBtn}</Text>
            <CheckCircle2 size={16} color="#ffffff" />
          </View>
        ) : (
          <View style={styles.btnContent}>
            <Text style={styles.continueText}>{tVal.continueBtn}</Text>
            <ArrowRight size={16} color="#ffffff" />
          </View>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  contentContainer: {
    padding: 16,
    paddingBottom: 32,
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    marginBottom: 16,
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
  fdBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fdBadgeText: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
  headerTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  pctText: { width: 40, textAlign: 'right', fontSize: 12, fontWeight: '700', color: '#64748b' },
  progressRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  progressSegment: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#e2e8f0',
  },
  progressSegmentActive: { backgroundColor: '#0f172a' },
  errorBox: {
    marginBottom: 16,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  errorText: { fontSize: 12, fontWeight: '600', color: '#0f172a', flex: 1 },
  stepHeader: { alignItems: 'center', marginBottom: 16 },
  stepIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  stepTitle: { fontSize: 18, fontWeight: '800', color: '#0f172a', textAlign: 'center' },
  stepSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 18,
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  langCard: {
    width: '48%',
    minHeight: 88,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    justifyContent: 'space-between',
  },
  langCardSelected: {
    borderColor: '#0f172a',
    backgroundColor: '#0f172a',
  },
  langTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  langName: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  langNameSelected: { color: '#cbd5e1' },
  langNative: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  langPop: { fontSize: 11, fontWeight: '500', color: '#94a3b8', marginTop: 4 },
  langPopSelected: { color: '#cbd5e1' },
  textWhite: { color: '#ffffff' },
  formCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  inputLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
  },
  inputIcon: { marginRight: 8 },
  textInput: { flex: 1, fontSize: 14, fontWeight: '600', color: '#0f172a' },
  simpleInput: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  helperText: { fontSize: 12, color: '#94a3b8', marginTop: 8 },
  provinceRow: { gap: 8, paddingBottom: 12 },
  provinceChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  provinceChipActive: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  provinceText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  twoCol: { flexDirection: 'row', gap: 10, marginTop: 4 },
  colItem: { flex: 1 },
  continueBtn: {
    height: 48,
    marginTop: 24,
    borderRadius: 16,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: { opacity: 0.5 },
  btnContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  continueText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
});

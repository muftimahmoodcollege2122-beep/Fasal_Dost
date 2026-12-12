// ─────────────────────────────────────────────────────────────────────────────
// src/screens/OnboardingScreen.tsx
// 4-Point Farmer Onboarding Flow (Clean Monochrome Black & White)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import {
  User,
  Phone,
  MapPin,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Globe,
} from 'lucide-react';
import { Language, PROVINCES, SUPPORTED_LANGUAGES } from '../utils/i18n';
import { saveFarmerProfile, setLang } from '../utils/store';

interface OnboardingScreenProps {
  currentLang: Language;
  onLanguageChange: (lang: Language) => void;
  onComplete: () => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  currentLang,
  onLanguageChange,
  onComplete,
}) => {
  const [step, setStep] = useState(1);
  const [selectedLanguage, setSelectedLanguage] = useState<Language>(currentLang);

  const handleSelectLanguage = (langCode: Language) => {
    setSelectedLanguage(langCode);
    setLang(langCode);
    onLanguageChange(langCode);
  };

  const activeLang = selectedLanguage || currentLang || 'en';

  const txts = {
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
    if (step > 1) {
      setStep((s) => s - 1);
    }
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

      localStorage.setItem('fd_onboarding_completed', 'true');
      localStorage.setItem('fd_auth_session', 'true');

      onComplete();
    } catch (err: any) {
      console.error('Onboarding save failed:', err);
      setErrorMsg(err?.message || 'Failed to save information. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-full justify-between pb-6 pt-2 select-none">
      <div>
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
          {step > 1 ? (
            <button
              type="button"
              onClick={handlePrev}
              className="w-10 h-10 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            </button>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center text-xs font-extrabold">
              FD
            </div>
          )}

          <div className="text-center">
            <h2 className="text-sm font-bold text-slate-900">
              {tVal.title} · {step}/4
            </h2>
          </div>

          <div className="w-10 text-right text-xs font-bold text-slate-500">
            {Math.round((step / 4) * 100)}%
          </div>
        </div>

        {/* 4-Step Progress Bar */}
        <div className="grid grid-cols-4 gap-2 mb-6">
          {[1, 2, 3, 4].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                s <= step ? 'bg-slate-900' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        {errorMsg && (
          <div className="mb-4 p-3.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-900 text-xs font-semibold flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-slate-900 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="text-center mb-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-900">
                <Globe className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                {tVal.step1Heading}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
                {tVal.step1Sub}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {SUPPORTED_LANGUAGES.map((langItem) => {
                const isSelected = selectedLanguage === langItem.code;
                return (
                  <button
                    key={langItem.code}
                    type="button"
                    onClick={() => handleSelectLanguage(langItem.code)}
                    className={`p-3.5 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer min-h-[88px] active:scale-[0.98] ${
                      isSelected
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span
                        className={`text-xs font-bold ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {langItem.name}
                      </span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-white" />}
                    </div>
                    <span
                      className={`text-base font-extrabold ${
                        isSelected ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {langItem.native}
                    </span>
                    <span
                      className={`text-[11px] font-medium mt-1 ${
                        isSelected ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {langItem.population}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="text-center mb-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-900">
                <User className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                {tVal.step2Heading}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {tVal.step2Sub}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5">
              <label className="block text-xs font-bold text-slate-700">
                {tVal.step2Label}
              </label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  autoFocus
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={tVal.step2Placeholder}
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-slate-900"
                />
              </div>
              <p className="text-xs text-slate-400 pt-1">
                {tVal.step2Help}
              </p>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="text-center mb-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-900">
                <Phone className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                {tVal.step3Heading}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {tVal.step3Sub}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5">
              <label className="block text-xs font-bold text-slate-700">
                {tVal.step3Label}
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="tel"
                  required
                  autoFocus
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder={tVal.step3Placeholder}
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-slate-900"
                />
              </div>
              <p className="text-xs text-slate-400 pt-1">
                {tVal.step3Help}
              </p>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="text-center mb-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-900">
                <MapPin className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                {tVal.step4Heading}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {tVal.step4Sub}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {tVal.villageLabel}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={villageArea}
                  onChange={(e) => setVillageArea(e.target.value)}
                  placeholder={tVal.villagePlaceholder}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-slate-900 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {tVal.provinceLabel}
                </label>
                <select
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-slate-900 font-semibold cursor-pointer"
                >
                  {PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {tVal.districtLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder={tVal.districtPlaceholder}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-slate-900 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {tVal.tehsilLabel}
                  </label>
                  <input
                    type="text"
                    value={tehsil}
                    onChange={(e) => setTehsil(e.target.value)}
                    placeholder={tVal.tehsilPlaceholder}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-slate-900 font-semibold"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="pt-6">
        <button
          type="button"
          onClick={handleNext}
          disabled={submitting}
          className="w-full h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
        >
          {submitting ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>{tVal.saving}</span>
            </>
          ) : step === 4 ? (
            <>
              <span>{tVal.finishBtn}</span>
              <CheckCircle2 className="w-4 h-4" />
            </>
          ) : (
            <>
              <span>{tVal.continueBtn}</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};

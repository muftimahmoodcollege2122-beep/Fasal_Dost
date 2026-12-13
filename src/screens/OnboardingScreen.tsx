// ─────────────────────────────────────────────────────────────────────────────
// src/screens/OnboardingScreen.tsx
// 4-Point Farmer Onboarding Flow (Clean Monochrome Black & White)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect } from 'react';
import {
  User,
  Phone,
  MapPin,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Globe,
  RefreshCw,
} from 'lucide-react';
import {
  Language,
  SUPPORTED_LANGUAGES,
  localizeCountryName,
  normalizeLanguage,
  t,
} from '../utils/i18n';
import { saveFarmerProfile, setLang } from '../utils/store';
import { apiClient, CountryItem } from '../shared/services/apiClient';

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
  const [selectedLanguage, setSelectedLanguage] = useState<Language>(
    normalizeLanguage(currentLang)
  );

  const handleSelectLanguage = (langCode: Language) => {
    setSelectedLanguage(langCode);
    setLang(langCode);
    onLanguageChange(langCode);
  };

  const activeLang = normalizeLanguage(selectedLanguage || currentLang);

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [countries, setCountries] = useState<CountryItem[]>([]);
  const [countryCode, setCountryCode] = useState('');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [villageArea, setVillageArea] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const list = await apiClient.geography.listCountries();
        if (!mounted) return;
        setCountries(list);

        const tz =
          typeof Intl !== 'undefined'
            ? Intl.DateTimeFormat().resolvedOptions().timeZone
            : undefined;
        const browserLocale =
          typeof navigator !== 'undefined' ? navigator.language : undefined;
        const suggestion = await apiClient.geography.suggestCountry(tz, browserLocale);
        if (mounted && suggestion?.suggestedCountryCode) {
          setCountryCode((prev) => prev || suggestion.suggestedCountryCode || '');
        }
      } catch {}
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const validateCurrentStep = (): boolean => {
    setErrorMsg('');
    if (step === 1 && !selectedLanguage) {
      setErrorMsg(t('selectLangErr', activeLang));
      return false;
    }
    if (step === 2 && (!fullName.trim() || fullName.trim().length < 2)) {
      setErrorMsg(t('enterFullNameErr', activeLang));
      return false;
    }
    if (step === 3) {
      const cleanPhone = phoneNumber.replace(/[\s-]/g, '');
      if (!cleanPhone || cleanPhone.length < 7) {
        setErrorMsg(t('enterValidPhoneErr', activeLang));
        return false;
      }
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
      const hasLocation = Boolean(
        countryCode || province.trim() || district.trim() || villageArea.trim()
      );
      await saveFarmerProfile({
        name: fullName.trim(),
        phone: phoneNumber.trim(),
        countryCode: countryCode || null,
        province: province.trim(),
        district: district.trim(),
        village: villageArea.trim(),
        residenceLabel:
          [villageArea.trim(), district.trim(), province.trim()].filter(Boolean).join(', ') || null,
        locationSkipped: !hasLocation,
        preferredLanguage: selectedLanguage,
        savedAt: new Date().toISOString(),
      });
      localStorage.setItem('fd_onboarding_completed', 'true');
      localStorage.setItem('fd_auth_session', 'true');
      onComplete();
    } catch (err: any) {
      setErrorMsg(err?.message || t('saveSetupErr', activeLang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-full justify-between pb-6 pt-2 select-none">
      <div>
        {/* Top Bar */}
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

          <h2 className="text-sm font-bold text-slate-900">
            {t('onboardingTitle', activeLang)} · {step}/4
          </h2>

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

        {/* STEP 1: LANGUAGE */}
        {step === 1 && (
          <div>
            <div className="text-center mb-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-900">
                <Globe className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                {t('stepLangTitle', activeLang)}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
                {t('stepLangSub', activeLang)}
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
                    className={`min-h-[88px] p-3.5 rounded-2xl border text-left rtl:text-right flex flex-col justify-between transition-all cursor-pointer active:scale-[0.99] ${
                      isSelected
                        ? 'border-slate-900 bg-slate-900 text-white'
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
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-white shrink-0" />}
                    </div>
                    <span
                      className={`text-base font-extrabold block ${
                        isSelected ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {langItem.native}
                    </span>
                    <span
                      className={`text-[11px] font-medium mt-1 block ${
                        isSelected ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {langItem.regionHint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: FULL NAME */}
        {step === 2 && (
          <div>
            <div className="text-center mb-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-900">
                <User className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                {t('onboardingStep2Heading', activeLang)}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
                {t('onboardingStep2Sub', activeLang)}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {t('onboardingStep2Label', activeLang)}
              </label>
              <div className="flex items-center h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white">
                <User className="w-4 h-4 text-slate-400 mr-2 rtl:mr-0 rtl:ml-2 shrink-0" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t('onboardingStep2PH', activeLang)}
                  className="flex-1 bg-transparent text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
                />
              </div>
              <p className="text-xs text-slate-400 mt-2">{t('onboardingStep2Help', activeLang)}</p>
            </div>
          </div>
        )}

        {/* STEP 3: PHONE NUMBER */}
        {step === 3 && (
          <div>
            <div className="text-center mb-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-900">
                <Phone className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                {t('onboardingStep3Heading', activeLang)}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
                {t('onboardingStep3Sub', activeLang)}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {t('onboardingStep3Label', activeLang)}
              </label>
              <div className="flex items-center h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white">
                <Phone className="w-4 h-4 text-slate-400 mr-2 rtl:mr-0 rtl:ml-2 shrink-0" />
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder={t('onboardingStep3PH', activeLang)}
                  className="flex-1 bg-transparent text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
                />
              </div>
              <p className="text-xs text-slate-400 mt-2">{t('onboardingStep3Help', activeLang)}</p>
            </div>
          </div>
        )}

        {/* STEP 4: FARM LOCATION (GLOBAL, OPTIONAL) */}
        {step === 4 && (
          <div>
            <div className="text-center mb-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-900">
                <MapPin className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                {t('onboardingStep4Heading', activeLang)}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
                {t('onboardingStep4Sub', activeLang)}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t('countryLabel', activeLang)}
                </label>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold text-slate-900 focus:outline-hidden focus:border-slate-900 cursor-pointer"
                >
                  <option value="">{t('countryPH', activeLang)}</option>
                  {countries.map((c) => (
                    <option key={c.alpha2} value={c.alpha2}>
                      {localizeCountryName(c.alpha2, c.commonNameEn, activeLang)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t('regionLabel', activeLang)}
                  </label>
                  <input
                    type="text"
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    placeholder={t('regionPH', activeLang)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t('districtLabel', activeLang)}
                  </label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder={t('districtPH', activeLang)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t('areaLabel', activeLang)}
                </label>
                <input
                  type="text"
                  value={villageArea}
                  onChange={(e) => setVillageArea(e.target.value)}
                  placeholder={t('areaPH', activeLang)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={handleNext}
        disabled={submitting}
        className="w-full h-12 mt-6 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
      >
        {submitting ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>{t('finalizingSetup', activeLang)}</span>
          </>
        ) : step === 4 ? (
          <>
            <span>{t('finishSetupBtn', activeLang)}</span>
            <CheckCircle2 className="w-4 h-4" />
          </>
        ) : (
          <>
            <span>{t('continueBtn', activeLang)}</span>
            <ArrowRight className="w-4 h-4 rtl:rotate-180" />
          </>
        )}
      </button>
    </div>
  );
};

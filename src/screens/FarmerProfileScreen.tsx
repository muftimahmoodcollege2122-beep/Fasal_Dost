// ─────────────────────────────────────────────────────────────────────────────
// src/screens/FarmerProfileScreen.tsx
// 3-step farmer onboarding and profile management screen (Clean Black & White)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Sprout,
  User,
  Settings,
  MapPin,
  Check,
  AlertCircle,
  CheckCircle2,
  Phone,
  Info,
  ChevronRight,
} from 'lucide-react';
import { Language, t, getLocalizedCrops, getLocalizedCropName, localizeCountryName } from '../utils/i18n';
import { saveFarmerProfile, getFarmerProfile } from '../utils/store';
import { apiClient, CountryItem } from '../shared/services/apiClient';

interface FarmerProfileScreenProps {
  lang: Language;
  isOnboarding?: boolean;
  onNavigate: (screen: string, params?: any) => void;
  onBack: () => void;
  onSignOut?: () => void;
}

export const FarmerProfileScreen: React.FC<FarmerProfileScreenProps> = ({
  lang,
  isOnboarding = false,
  onNavigate,
  onBack,
  onSignOut,
}) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [countries, setCountries] = useState<CountryItem[]>([]);
  const [countryCode, setCountryCode] = useState('');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [tehsil, setTehsil] = useState('');
  const [landSize, setLandSize] = useState('');
  const [selectedCrops, setSelectedCrops] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const list = await apiClient.geography.listCountries();
        setCountries(list);
      } catch {}
      const p = await getFarmerProfile();
      if (p) {
        setName(p.name || '');
        setPhone(p.phone || '');
        setCountryCode(p.countryCode || '');
        setProvince(p.province || '');
        setDistrict(p.district || '');
        setTehsil(p.tehsil || '');
        setLandSize(p.landSize || '');
        setSelectedCrops(Array.isArray(p.crops) ? p.crops : []);
      }
    })();
  }, []);

  const toggleCrop = (cropEn: string) => {
    setSelectedCrops((prev) =>
      prev.includes(cropEn) ? prev.filter((c) => c !== cropEn) : [...prev, cropEn]
    );
  };

  const goNext = () => {
    setValidationError('');
    if (currentStep === 1 && !name.trim()) {
      setValidationError(t('nameRequired', lang));
      return;
    }
    if (currentStep < 3) {
      setCurrentStep((s) => s + 1);
    }
  };

  const goPrev = () => {
    setValidationError('');
    if (currentStep > 1) {
      setCurrentStep((s) => s - 1);
    } else if (!isOnboarding) {
      onBack();
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setValidationError('');
    const ok = await saveFarmerProfile({
      name: name.trim(),
      phone: phone.trim(),
      countryCode: countryCode || null,
      province: province.trim(),
      district: district.trim(),
      tehsil: tehsil.trim(),
      landSize: landSize.trim(),
      crops: selectedCrops,
      residenceLabel: [tehsil.trim(), district.trim(), province.trim()].filter(Boolean).join(', ') || null,
      locationSkipped: !countryCode && !province.trim() && !district.trim(),
      savedAt: new Date().toISOString(),
    });
    setSaving(false);

    if (ok) {
      setSavedSuccess(true);
      setTimeout(() => {
        if (isOnboarding) {
          onNavigate('Home');
        } else {
          onBack();
        }
      }, 900);
    } else {
      setValidationError(t('error', lang));
    }
  };

  const steps = [
    { icon: User, en: t('stepPersonalInfo', lang) },
    { icon: MapPin, en: t('stepYourLocation', lang) },
    { icon: Sprout, en: t('stepLandCrops', lang) },
  ];

  const matchedCountry = countries.find((c) => c.alpha2 === countryCode);
  const selectedCountryName = matchedCountry
    ? localizeCountryName(matchedCountry.alpha2, matchedCountry.commonNameEn, lang)
    : '';

  return (
    <div className="flex flex-col min-h-full pb-8 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between py-2 border-b border-slate-100 pb-3">
        {!isOnboarding || currentStep > 1 ? (
          <button
            type="button"
            onClick={goPrev}
            className="w-10 h-10 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          </button>
        ) : (
          <div className="w-10" />
        )}

        <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
          <User className="w-4 h-4 text-slate-800" />
          <span>{t('farmerProfile', lang)}</span>
        </h2>

        <button
          type="button"
          onClick={() => onNavigate('Settings')}
          className="w-10 h-10 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* Welcome Banner */}
      {isOnboarding && (
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center flex flex-col items-center">
          <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center mb-2">
            <Sprout className="w-6 h-6 text-slate-800" />
          </div>
          <h3 className="text-base font-extrabold text-slate-900 mb-1">
            {t('welcomeTitle', lang)}
          </h3>
          <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
            {t('welcomeDesc', lang)}
          </p>
        </div>
      )}

      {/* 3-Step Indicators */}
      <div className="flex justify-between px-2">
        {steps.map((s, idx) => {
          const stepNum = idx + 1;
          const isActive = currentStep === stepNum;
          const isDone = currentStep > stepNum;
          const IconComp = s.icon;

          return (
            <div key={idx} className="flex-1 flex flex-col items-center">
              <div
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all ${
                  isActive
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : isDone
                    ? 'border-slate-300 bg-slate-100 text-slate-800'
                    : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                {isDone ? <Check className="w-4 h-4" /> : <IconComp className="w-4 h-4" />}
              </div>
              <span
                className={`text-[11px] mt-1.5 ${
                  isActive ? 'text-slate-900 font-bold' : 'text-slate-400 font-medium'
                }`}
              >
                {s.en}
              </span>
            </div>
          );
        })}
      </div>

      {validationError && (
        <div className="p-3.5 rounded-xl border border-slate-300 bg-slate-100 text-slate-900 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {savedSuccess && (
        <div className="p-3.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{t('profileSaved', lang)}</span>
        </div>
      )}

      {/* Step 1: Personal Info */}
      {currentStep === 1 && (
        <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5 inline-flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-slate-700" />
              <span>{t('farmerName', lang)} *</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('namePH', lang)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5 inline-flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-slate-700" />
              <span>{t('farmerPhone', lang)}</span>
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t('phonePH', lang)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5 inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-700" />
              <span>{t('countryLabel', lang)}</span>
            </label>
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 focus:outline-hidden focus:border-slate-900 cursor-pointer"
            >
              <option value="">{t('countryPH', lang)}</option>
              {countries.map((c) => (
                <option key={c.alpha2} value={c.alpha2}>
                  {localizeCountryName(c.alpha2, c.commonNameEn, lang)}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Step 2: Location */}
      {currentStep === 2 && (
        <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              {t('regionFullLabel', lang)}
            </label>
            <input
              type="text"
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              placeholder={t('regionFullPH', lang)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              {t('cityDistrictFullLabel', lang)}
            </label>
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder={t('cityDistrictFullPH', lang)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              {t('areaMunicipalityLabel', lang)}
            </label>
            <input
              type="text"
              value={tehsil}
              onChange={(e) => setTehsil(e.target.value)}
              placeholder={t('areaPH', lang)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900"
            />
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-2">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <p className="text-xs text-slate-500 leading-relaxed">
              {t('locationAccuracyNote', lang)}
            </p>
          </div>
        </div>
      )}

      {/* Step 3: Land & Crops */}
      {currentStep === 3 && (
        <div className="space-y-3.5">
          <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                {t('farmerLand', lang)}
              </label>
              <div className="relative flex items-center">
                <input
                  type="number"
                  value={landSize}
                  onChange={(e) => setLandSize(e.target.value)}
                  placeholder={t('landPH', lang)}
                  className="w-full px-3 py-2.5 pr-16 rtl:pr-3 rtl:pl-16 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900"
                />
                <span className="absolute right-3.5 rtl:right-auto rtl:left-3.5 text-xs font-semibold text-slate-400">
                  {t('acresUnit', lang)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1 inline-flex items-center gap-1.5">
                <Sprout className="w-3.5 h-3.5 text-slate-700" />
                <span>{t('farmerCrops', lang)}</span>
              </label>
              <p className="text-[11px] text-slate-400 mb-2">
                {t('selectCropsHint', lang)}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {getLocalizedCrops(lang).map((crop) => {
                  const selected = selectedCrops.includes(crop.en);
                  return (
                    <button
                      key={crop.en}
                      type="button"
                      onClick={() => toggleCrop(crop.en)}
                      className={`py-2 px-1.5 rounded-xl border text-xs font-semibold truncate transition-all cursor-pointer ${
                        selected
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {crop.name || crop.en}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1 text-xs text-slate-600">
            <h4 className="font-bold text-slate-900 inline-flex items-center gap-1.5 mb-1">
              <CheckCircle2 className="w-4 h-4 text-slate-800" />
              <span>{t('profileSummaryTitle', lang)}</span>
            </h4>
            <p>
              <strong className="text-slate-800">{t('summaryName', lang)}</strong> {name || '—'}
            </p>
            {phone && (
              <p>
                <strong className="text-slate-800">{t('summaryPhone', lang)}</strong> {phone}
              </p>
            )}
            {selectedCountryName && (
              <p>
                <strong className="text-slate-800">{t('summaryCountry', lang)}</strong> {selectedCountryName}
              </p>
            )}
            {province && (
              <p>
                <strong className="text-slate-800">{t('summaryRegion', lang)}</strong> {province}
              </p>
            )}
            {district && (
              <p>
                <strong className="text-slate-800">{t('summaryCityDistrict', lang)}</strong> {district}
              </p>
            )}
            {landSize && (
              <p>
                <strong className="text-slate-800">{t('summaryLand', lang)}</strong> {landSize} {t('acresUnit', lang)}
              </p>
            )}
            {selectedCrops.length > 0 && (
              <p>
                <strong className="text-slate-800">{t('summaryCrops', lang)}</strong>{' '}
                {selectedCrops.map((c) => getLocalizedCropName(c, lang)).join(', ')}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Next / Save Button */}
      <div className="pt-2">
        {currentStep < 3 ? (
          <button
            type="button"
            onClick={goNext}
            className="w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
          >
            <span>{t('nextBtn', lang)}</span>
            <ChevronRight className="w-4 h-4 rtl:rotate-180" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="w-full py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? t('savingProfileMsg', lang) : t('saveProfile', lang)}</span>
          </button>
        )}
      </div>

      {!isOnboarding && onSignOut && (
        <div className="pt-4 border-t border-slate-100 flex justify-center">
          <button
            type="button"
            onClick={onSignOut}
            className="text-xs font-semibold text-slate-700 hover:underline cursor-pointer"
          >
            {t('signOutAccount', lang)}
          </button>
        </div>
      )}
    </div>
  );
};

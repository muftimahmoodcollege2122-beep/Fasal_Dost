// ─────────────────────────────────────────────────────────────────────────────
// src/screens/SettingsScreen.tsx
// Account & Settings Hub (4 tabs: Profile, Scans, Preferences, Security)
// Clean Monochrome Black & White Theme
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect } from 'react';
import {
  User,
  Phone,
  Mail,
  Calendar,
  ChevronRight,
  Trash2,
  Camera,
  LogOut,
  CheckCircle2,
  ArrowLeft,
  Save,
  RefreshCw,
  Leaf,
  AlertTriangle,
  Sun,
  Moon,
} from 'lucide-react';
import {
  Language,
  SUPPORTED_LANGUAGES,
  t,
  getLocalizedCrops,
  getLocalizedCropName,
  localizeCountryName,
  normalizeLanguage,
} from '../utils/i18n';
import {
  getFarmerProfile,
  saveFarmerProfile,
  getHistory,
  deleteHistoryItem,
  clearHistory,
  HistoryItem,
  setLang,
  ThemeMode,
  getThemeMode,
  setThemeMode,
} from '../utils/store';
import { auth } from '../utils/firebase';
import { apiClient, CountryItem } from '../shared/services/apiClient';

interface SettingsScreenProps {
  lang: Language;
  themeMode?: ThemeMode;
  onThemeChange?: (mode: ThemeMode) => void;
  onLanguageChange?: (lang: Language) => void;
  onNavigate: (screen: string, params?: any) => void;
  onBack: () => void;
  onSignOut?: () => void;
}

type SettingsTab = 'profile' | 'scans' | 'preferences' | 'security';

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  lang,
  themeMode: propThemeMode,
  onThemeChange,
  onLanguageChange,
  onNavigate,
  onBack,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [localThemeMode, setLocalThemeMode] = useState<ThemeMode>(() =>
    propThemeMode ?? getThemeMode()
  );
  const currentThemeMode = propThemeMode ?? localThemeMode;

  const selectTheme = (mode: ThemeMode) => {
    setLocalThemeMode(mode);
    setThemeMode(mode);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', mode === 'dark');
    }
    if (onThemeChange) {
      onThemeChange(mode);
    }
  };

  // Profile State
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [countries, setCountries] = useState<CountryItem[]>([]);
  const [countryCode, setCountryCode] = useState('');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [tehsil, setTehsil] = useState('');
  const [landSize, setLandSize] = useState('');
  const [selectedCrops, setSelectedCrops] = useState<string[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSuccessMsg, setProfileSuccessMsg] = useState('');
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);

  // Recent Scans State
  const [recentScans, setRecentScans] = useState<HistoryItem[]>([]);
  const [loadingScans, setLoadingScans] = useState(false);
  const [clearingScans, setClearingScans] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  useEffect(() => {
    loadProfileData();
    loadScansData();
  }, []);

  const loadProfileData = async () => {
    try {
      const list = await apiClient.geography.listCountries();
      setCountries(list);
    } catch {}
    const profile = await getFarmerProfile();
    if (profile) {
      setName(profile.name || '');
      setPhone(profile.phone || '');
      setEmail(profile.email || '');
      setCountryCode(profile.countryCode || '');
      setProvince(profile.province || '');
      setDistrict(profile.district || '');
      setTehsil(profile.tehsil || '');
      setLandSize(profile.landSize || '');
      setSelectedCrops(Array.isArray(profile.crops) ? profile.crops : []);
    }
    const currentAuth = auth.currentUser;
    if (currentAuth?.email) {
      setEmail(currentAuth.email);
    }
  };

  const loadScansData = async () => {
    setLoadingScans(true);
    try {
      const scans = await getHistory();
      setRecentScans(scans);
    } finally {
      setLoadingScans(false);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaveConfirmOpen(true);
  };

  const confirmAndSaveProfile = async () => {
    setSaveConfirmOpen(false);
    if (!name.trim()) return;

    setSavingProfile(true);
    setProfileSuccessMsg('');

    const ok = await saveFarmerProfile({
      name: name.trim(),
      phone: phone.trim(),
      email: email || undefined,
      countryCode: countryCode || null,
      province: province.trim(),
      district: district.trim(),
      tehsil: tehsil.trim(),
      landSize: landSize.trim(),
      crops: selectedCrops,
      residenceLabel: [tehsil.trim(), district.trim(), province.trim()].filter(Boolean).join(', ') || null,
      locationSkipped: !countryCode && !province.trim() && !district.trim(),
      preferredLanguage: lang,
      savedAt: new Date().toISOString(),
    });

    setSavingProfile(false);
    if (ok) {
      setProfileSuccessMsg(t('profileUpdatedMsg', lang));
      setTimeout(() => setProfileSuccessMsg(''), 4000);
    }
  };

  const toggleCrop = (cropName: string) => {
    setSelectedCrops((prev) =>
      prev.includes(cropName) ? prev.filter((c) => c !== cropName) : [...prev, cropName]
    );
  };

  const handleDeleteScan = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteHistoryItem(id);
    setRecentScans((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAllScans = async () => {
    setClearingScans(true);
    await clearHistory();
    setRecentScans([]);
    setClearingScans(false);
    setClearModalOpen(false);
  };

  const openScanResult = (scan: HistoryItem) => {
    if (scan.result) {
      onNavigate('Result', {
        result: scan.result,
        cropName: scan.cropName,
        fromHistory: true,
      });
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(normalizeLanguage(lang), {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  const normLang = normalizeLanguage(lang);

  return (
    <div className="flex flex-col min-h-full pb-8 space-y-4">
      {/* Top Header */}
      <div className="flex items-center justify-between py-2 border-b border-neutral-200 pb-3">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full border border-neutral-200 bg-white flex items-center justify-center text-neutral-900 hover:bg-neutral-50 active:scale-95 transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
        </button>

        <h1 className="text-base font-extrabold text-neutral-900">
          {t('accountSettingsTitle', lang)}
        </h1>

        <div className="w-10" />
      </div>

      {/* 4 Tabs Navigation */}
      <div className="grid grid-cols-4 gap-1 p-1 bg-neutral-100 rounded-2xl border border-neutral-200">
        {(
          [
            { key: 'profile', label: t('tabProfile', lang) },
            { key: 'scans', label: `${t('tabScans', lang)} (${recentScans.length})` },
            { key: 'preferences', label: t('tabPreferences', lang) },
            { key: 'security', label: t('tabSecurity', lang) },
          ] as { key: SettingsTab; label: string }[]
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`py-2 px-1 text-[11px] font-bold rounded-xl transition-all cursor-pointer text-center truncate ${
                active
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Farmer Profile */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="space-y-3.5">
          {profileSuccessMsg && (
            <div className="p-3 rounded-2xl bg-neutral-100 border border-neutral-300 text-neutral-900 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-neutral-900" />
              <span>{profileSuccessMsg}</span>
            </div>
          )}

          <div className="p-4 rounded-2xl bg-white border border-neutral-200 space-y-4">
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
                {t('personalInfoSection', lang)}
              </h3>

              <div>
                <label className="block text-xs font-bold text-neutral-800 mb-1">
                  {t('onboardingStep2Label', lang)}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('onboardingStep2PH', lang)}
                    className="w-full h-11 pl-9 pr-3 rtl:pl-3 rtl:pr-9 rounded-xl border border-neutral-300 text-xs text-neutral-900 bg-white focus:outline-hidden focus:border-neutral-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-800 mb-1">
                  {t('mobileNumber', lang)}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t('phonePH', lang)}
                    className="w-full h-11 pl-9 pr-3 rtl:pl-3 rtl:pr-9 rounded-xl border border-neutral-300 text-xs text-neutral-900 bg-white focus:outline-hidden focus:border-neutral-900"
                  />
                </div>
              </div>

              {email && (
                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1">
                    {t('registeredEmail', lang)}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="email"
                      disabled
                      value={email}
                      className="w-full h-11 pl-9 pr-3 rtl:pl-3 rtl:pr-9 rounded-xl border border-neutral-200 bg-neutral-100 text-xs text-neutral-500"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-neutral-200 space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
                {t('farmLandDetailsSection', lang)}
              </h3>

              <div>
                <label className="block text-xs font-bold text-neutral-800 mb-1">
                  {t('countryLabel', lang)}
                </label>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-xs text-neutral-900 bg-white focus:outline-hidden focus:border-neutral-900 cursor-pointer"
                >
                  <option value="">{t('countryPH', lang)}</option>
                  {countries.map((c) => (
                    <option key={c.alpha2} value={c.alpha2}>
                      {localizeCountryName(c.alpha2, c.commonNameEn, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1">
                    {t('regionLabel', lang)}
                  </label>
                  <input
                    type="text"
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    placeholder={t('regionPH', lang)}
                    className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-xs text-neutral-900 bg-white focus:outline-hidden focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1">
                    {t('districtLabel', lang)}
                  </label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder={t('districtPH', lang)}
                    className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-xs text-neutral-900 bg-white focus:outline-hidden focus:border-neutral-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1">
                    {t('areaMunicipalityLabel', lang)}
                  </label>
                  <input
                    type="text"
                    value={tehsil}
                    onChange={(e) => setTehsil(e.target.value)}
                    placeholder={t('areaPH', lang)}
                    className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-xs text-neutral-900 bg-white focus:outline-hidden focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1">
                    {t('farmSizeAcresLabel', lang)}
                  </label>
                  <input
                    type="number"
                    value={landSize}
                    onChange={(e) => setLandSize(e.target.value)}
                    placeholder={t('landPH', lang)}
                    className="w-full h-11 px-3 rounded-xl border border-neutral-300 text-xs text-neutral-900 bg-white focus:outline-hidden focus:border-neutral-900"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-neutral-200 space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
                {t('primaryCropsSection', lang)}
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {getLocalizedCrops(lang).map((c) => {
                  const selected = selectedCrops.includes(c.en);
                  return (
                    <button
                      key={c.en}
                      type="button"
                      onClick={() => toggleCrop(c.en)}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition-all cursor-pointer ${
                        selected
                          ? 'bg-neutral-900 border-neutral-900 text-white'
                          : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                      }`}
                    >
                      <span className="truncate">{c.name || c.en}</span>
                      {selected && <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full h-12 rounded-2xl bg-neutral-900 hover:bg-neutral-800 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
          >
            {savingProfile ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>{t('savingProfileMsg', lang)}</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{t('saveFarmerProfileBtn', lang)}</span>
              </>
            )}
          </button>
        </form>
      )}

      {/* Tab 2: Recent Disease Scans */}
      {activeTab === 'scans' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
              {t('diagnosticScanHistory', lang)}
            </h3>
            {recentScans.length > 0 && (
              <button
                type="button"
                onClick={() => setClearModalOpen(true)}
                disabled={clearingScans}
                className="text-xs font-bold text-neutral-600 hover:text-neutral-900 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t('clearAllBtn', lang)}</span>
              </button>
            )}
          </div>

          {loadingScans ? (
            <div className="py-12 flex flex-col items-center justify-center text-neutral-400 gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-neutral-600" />
              <p className="text-xs font-semibold">{t('loadingScans', lang)}</p>
            </div>
          ) : recentScans.length === 0 ? (
            <div className="p-7 rounded-2xl border border-neutral-200 bg-white text-center flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-2xl bg-neutral-100 flex items-center justify-center text-neutral-600 mb-3">
                <Camera className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-extrabold text-neutral-900 mb-1">
                {t('noDiseaseScansYet', lang)}
              </h4>
              <p className="text-xs text-neutral-500 mb-4 max-w-xs leading-relaxed">
                {t('noDiseaseScansDesc', lang)}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('Scan')}
                className="px-4 py-2.5 rounded-xl bg-neutral-900 text-white font-bold text-xs flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>{t('startCropScanBtn', lang)}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {recentScans.map((scan) => {
                const isHealthy = scan.result?.is_healthy;
                const primaryDisease = scan.result?.diseases?.[0];
                const rawConf = primaryDisease?.confidence ?? scan.result?.overall_confidence;
                const confidence =
                  rawConf != null
                    ? rawConf > 1
                      ? Math.round(rawConf)
                      : Math.round(rawConf * 100)
                    : null;
                const scanDiseaseTitle =
                  (normLang !== 'en' &&
                    normalizeLanguage(scan.result?.language) === normLang &&
                    primaryDisease?.disease_name_localized) ||
                  (normLang === 'ur' && primaryDisease?.disease_name_ur) ||
                  primaryDisease?.disease_name_en ||
                  t('diagnosedLabel', lang);

                return (
                  <div
                    key={scan.id}
                    onClick={() => openScanResult(scan)}
                    className="p-3.5 rounded-2xl border border-neutral-200 bg-white hover:bg-neutral-50 transition-all cursor-pointer flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-neutral-100 border border-neutral-200 flex items-center justify-center text-neutral-800 shrink-0">
                        <Leaf className="w-5 h-5" />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-extrabold text-neutral-900 truncate">
                            {scan.cropName ? getLocalizedCropName(scan.cropName, lang) : t('cropWord', lang)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-xs bg-neutral-100 border border-neutral-200 text-[9px] font-bold text-neutral-800">
                            {isHealthy ? t('healthyStatus', lang) : t('diseaseDetectedStatus', lang)}
                          </span>
                        </div>

                        <p className="text-[11px] text-neutral-600 truncate mt-0.5">
                          {isHealthy ? t('noDiseaseDetected', lang) : scanDiseaseTitle}
                        </p>

                        <div className="flex items-center gap-1.5 text-[10px] text-neutral-400 mt-1">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {formatDate(scan.date)}
                          </span>
                          {confidence !== null && (
                            <>
                              <span>•</span>
                              <span>{confidence}% {t('confidence', lang)}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleDeleteScan(scan.id, e)}
                        className="w-8 h-8 rounded-lg border border-neutral-200 text-neutral-500 hover:text-neutral-900 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <ChevronRight className="w-4 h-4 text-neutral-400 rtl:rotate-180" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Preferences */}
      {activeTab === 'preferences' && (
        <div className="space-y-5 pt-1">
          {/* Night Mode / Day Mode Toggle */}
          <div className="space-y-3">
            <div>
              <h4 className="text-xs font-bold text-neutral-900">
                {t('appearanceTitle', lang)}
              </h4>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                {t('appearanceSub', lang)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => selectTheme('light')}
                className={`p-3 rounded-xl border text-left rtl:text-right transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  currentThemeMode === 'light'
                    ? 'border-neutral-900 bg-neutral-900 text-white'
                    : 'border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Sun className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold truncate">{t('dayMode', lang)}</span>
                </span>
                {currentThemeMode === 'light' && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => selectTheme('dark')}
                className={`p-3 rounded-xl border text-left rtl:text-right transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  currentThemeMode === 'dark'
                    ? 'border-neutral-900 bg-neutral-900 text-white'
                    : 'border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Moon className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold truncate">{t('nightMode', lang)}</span>
                </span>
                {currentThemeMode === 'dark' && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
                )}
              </button>
            </div>
          </div>

          {/* Application Language */}
          <div className="pt-5 border-t border-neutral-200 space-y-3">
            <div>
              <h4 className="text-xs font-bold text-neutral-900">
                {t('appLanguageTitle', lang)}
              </h4>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                {t('appLanguageSub', lang)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {SUPPORTED_LANGUAGES.map((langItem) => {
                const isSelected = normalizeLanguage(lang) === langItem.code;
                return (
                  <button
                    key={langItem.code}
                    type="button"
                    onClick={() => {
                      setLang(langItem.code);
                      if (onLanguageChange) {
                        onLanguageChange(langItem.code);
                      }
                    }}
                    className={`p-3 rounded-xl border text-left rtl:text-right transition-all cursor-pointer ${
                      isSelected
                        ? 'border-neutral-900 bg-neutral-900 text-white'
                        : 'border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-xs font-bold">{langItem.name}</span>
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />}
                    </div>
                    <span className="text-xs font-black block">{langItem.native}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Security */}
      {activeTab === 'security' && (
        <div className="space-y-3.5">
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="w-full h-11 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-900 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{t('signOutBtn', lang)}</span>
            </button>
          )}
        </div>
      )}

      {/* Confirm Save Farmer Profile Modal */}
      {saveConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xs w-full p-5 text-center space-y-3.5">
            <div className="w-11 h-11 rounded-xl bg-neutral-100 flex items-center justify-center mx-auto text-neutral-900">
              <Save className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-neutral-900">
              {t('confirmSaveProfileMsg', lang)}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={confirmAndSaveProfile}
                className="flex-1 py-2.5 rounded-xl bg-neutral-900 text-white font-bold text-xs cursor-pointer"
              >
                {t('confirmSaveYesBtn', lang)}
              </button>
              <button
                type="button"
                onClick={() => setSaveConfirmOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-neutral-200 text-neutral-700 font-semibold text-xs hover:bg-neutral-50 cursor-pointer"
              >
                {t('cancel', lang)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Scans Modal */}
      {clearModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xs w-full p-5 text-center space-y-3.5">
            <div className="w-11 h-11 rounded-xl bg-neutral-100 flex items-center justify-center mx-auto text-neutral-900">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-neutral-900">
              {t('deleteAllScansConfirm', lang)}
            </p>
            <div className="flex gap-2">
              <button
                onClick={handleClearAllScans}
                className="flex-1 py-2.5 rounded-xl bg-neutral-900 text-white font-bold text-xs cursor-pointer"
              >
                {t('deleteAllBtn', lang)}
              </button>
              <button
                onClick={() => setClearModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-neutral-200 text-neutral-700 font-semibold text-xs hover:bg-neutral-50 cursor-pointer"
              >
                {t('cancel', lang)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

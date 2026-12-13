// ─────────────────────────────────────────────────────────────────────────────
// mobile/screens/SettingsScreen.tsx
// Account & Settings Hub (4 tabs: Profile, Scans, Preferences, Security)
// Clean Monochrome Black & White Theme (Identical to src/screens/SettingsScreen.tsx)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Modal,
} from 'react-native';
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
  Leaf,
  AlertTriangle,
  Sun,
  Moon,
} from 'lucide-react-native';
import {
  Language,
  SUPPORTED_LANGUAGES,
  getLocalizedCropName,
  getLocalizedCrops,
  normalizeLanguage,
  t,
} from '../utils/i18n';
import {
  getFarmerProfile,
  saveFarmerProfile,
  getHistory,
  deleteHistoryItem,
  clearHistory,
  HistoryItem,
  setLang,
  getRegisteredEmail,
} from '../utils/store';
import { useAppTheme } from '../utils/ThemeContext';

type SettingsTab = 'profile' | 'scans' | 'preferences' | 'security';

export function SettingsScreen({
  lang,
  onLanguageChange,
  onNavigate,
  onBack,
  onSignOut,
}: {
  lang: Language;
  onLanguageChange?: (lang: Language) => void;
  onNavigate: (screen: string, params?: any) => void;
  onBack: () => void;
  onSignOut?: () => void;
}) {
  const { themeMode, setThemeModeState, palette } = useAppTheme();
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  // Profile State
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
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
    const profile = await getFarmerProfile();
    if (profile) {
      setName(profile.name || '');
      setPhone(profile.phone || '');
      setEmail(profile.email || getRegisteredEmail() || '');
      setProvince(profile.province || '');
      setDistrict(profile.district || '');
      setTehsil(profile.tehsil || '');
      setLandSize(profile.landSize || '');
      setSelectedCrops(Array.isArray(profile.crops) ? profile.crops : []);
    } else if (getRegisteredEmail()) {
      setEmail(getRegisteredEmail());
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

  const handleSaveProfile = () => {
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
      province,
      district: district.trim(),
      tehsil: tehsil.trim(),
      landSize: landSize.trim(),
      crops: selectedCrops,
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

  const handleDeleteScan = async (id: string) => {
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

  const normLang = normalizeLanguage(lang);

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString(normLang || 'en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Top Header */}
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <TouchableOpacity
          style={[
            styles.headerBtn,
            { backgroundColor: palette.bg, borderColor: palette.border },
          ]}
          onPress={onBack}
        >
          <ArrowLeft size={16} color={palette.text} />
        </TouchableOpacity>

        <Text style={[styles.headerTitle, { color: palette.text }]}>
          {t('accountSettingsTitle', lang)}
        </Text>

        <View style={{ width: 40 }} />
      </View>

      {/* 4 Tabs Navigation */}
      <View
        style={[
          styles.tabBar,
          { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.tabBtn,
            activeTab === 'profile' && { backgroundColor: palette.btnBg },
          ]}
          onPress={() => setActiveTab('profile')}
        >
          <Text
            style={[
              styles.tabText,
              {
                color:
                  activeTab === 'profile' ? palette.btnText : palette.textMuted,
              },
            ]}
            numberOfLines={1}
          >
            {t('tabProfile', lang)}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tabBtn,
            activeTab === 'scans' && { backgroundColor: palette.btnBg },
          ]}
          onPress={() => setActiveTab('scans')}
        >
          <Text
            style={[
              styles.tabText,
              {
                color:
                  activeTab === 'scans' ? palette.btnText : palette.textMuted,
              },
            ]}
            numberOfLines={1}
          >
            {t('tabScans', lang)} ({recentScans.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tabBtn,
            activeTab === 'preferences' && { backgroundColor: palette.btnBg },
          ]}
          onPress={() => setActiveTab('preferences')}
        >
          <Text
            style={[
              styles.tabText,
              {
                color:
                  activeTab === 'preferences' ? palette.btnText : palette.textMuted,
              },
            ]}
            numberOfLines={1}
          >
            {t('tabPreferences', lang)}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tabBtn,
            activeTab === 'security' && { backgroundColor: palette.btnBg },
          ]}
          onPress={() => setActiveTab('security')}
        >
          <Text
            style={[
              styles.tabText,
              {
                color:
                  activeTab === 'security' ? palette.btnText : palette.textMuted,
              },
            ]}
            numberOfLines={1}
          >
            {t('tabSecurity', lang)}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Tab 1: Farmer Profile */}
      {activeTab === 'profile' && (
        <View style={{ gap: 14 }}>
          {profileSuccessMsg ? (
            <View
              style={[
                styles.successBanner,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.borderStrong },
              ]}
            >
              <CheckCircle2 size={16} color={palette.text} />
              <Text style={[styles.successText, { color: palette.text }]}>
                {profileSuccessMsg}
              </Text>
            </View>
          ) : null}

          <View
            style={[
              styles.sectionCard,
              { backgroundColor: palette.bg, borderColor: palette.border, gap: 16 },
            ]}
          >
            <View style={{ gap: 12 }}>
              <Text style={[styles.sectionHeading, { color: palette.textMuted }]}>
                {t('personalInfoSection', lang)}
              </Text>

              <View>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  {t('fullName', lang)} *
                </Text>
                <View
                  style={[
                    styles.inputRow,
                    { backgroundColor: palette.surface, borderColor: palette.borderStrong },
                  ]}
                >
                  <User size={16} color={palette.textMuted} style={{ marginRight: 8 }} />
                  <TextInput
                    style={[styles.rowInput, { color: palette.text }]}
                    placeholder={t('namePH', lang)}
                    placeholderTextColor={palette.textMuted}
                    value={name}
                    onChangeText={setName}
                  />
                </View>
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  {t('mobileNumber', lang)}
                </Text>
                <View
                  style={[
                    styles.inputRow,
                    { backgroundColor: palette.surface, borderColor: palette.borderStrong },
                  ]}
                >
                  <Phone size={16} color={palette.textMuted} style={{ marginRight: 8 }} />
                  <TextInput
                    style={[styles.rowInput, { color: palette.text }]}
                    placeholder={t('phonePH', lang)}
                    placeholderTextColor={palette.textMuted}
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={setPhone}
                  />
                </View>
              </View>

              {email ? (
                <View>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    {t('registeredEmail', lang)}
                  </Text>
                  <View
                    style={[
                      styles.inputRow,
                      { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                    ]}
                  >
                    <Mail size={16} color={palette.textMuted} style={{ marginRight: 8 }} />
                    <Text
                      style={[styles.disabledText, { color: palette.textMuted }]}
                      numberOfLines={1}
                    >
                      {email}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>

            <View
              style={{
                paddingTop: 14,
                borderTopWidth: 1,
                borderTopColor: palette.border,
                gap: 12,
              }}
            >
              <Text style={[styles.sectionHeading, { color: palette.textMuted }]}>
                {t('farmLandDetailsSection', lang)}
              </Text>

              <View>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  {t('regionFullLabel', lang)}
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.borderStrong,
                      color: palette.text,
                    },
                  ]}
                  placeholder={t('regionFullPH', lang)}
                  placeholderTextColor={palette.textMuted}
                  value={province}
                  onChangeText={setProvince}
                />
              </View>

              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    {t('districtLabel', lang)}
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.borderStrong,
                        color: palette.text,
                      },
                    ]}
                    placeholder={t('districtPH', lang)}
                    placeholderTextColor={palette.textMuted}
                    value={district}
                    onChangeText={setDistrict}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    {t('areaLabel', lang)}
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.borderStrong,
                        color: palette.text,
                      },
                    ]}
                    placeholder={t('areaPH', lang)}
                    placeholderTextColor={palette.textMuted}
                    value={tehsil}
                    onChangeText={setTehsil}
                  />
                </View>
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  {t('farmSizeAcresLabel', lang)}
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.borderStrong,
                      color: palette.text,
                    },
                  ]}
                  placeholder={t('landPH', lang)}
                  placeholderTextColor={palette.textMuted}
                  keyboardType="numeric"
                  value={landSize}
                  onChangeText={setLandSize}
                />
              </View>
            </View>

            <View
              style={{
                paddingTop: 14,
                borderTopWidth: 1,
                borderTopColor: palette.border,
                gap: 12,
              }}
            >
              <Text style={[styles.sectionHeading, { color: palette.textMuted }]}>
                {t('primaryCropsSection', lang)}
              </Text>
              <View style={styles.twoColGrid}>
                {getLocalizedCrops(lang).map((c) => {
                  const selected = selectedCrops.includes(c.en);
                  return (
                    <TouchableOpacity
                      key={c.en}
                      style={[
                        styles.cropToggle,
                        {
                          backgroundColor: selected ? palette.btnBg : palette.bg,
                          borderColor: selected ? palette.btnBg : palette.border,
                        },
                      ]}
                      onPress={() => toggleCrop(c.en)}
                    >
                      <Text
                        style={[
                          styles.cropToggleText,
                          { color: selected ? palette.btnText : palette.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {c.name || c.en}
                      </Text>
                      {selected && <CheckCircle2 size={14} color={palette.btnText} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: palette.btnBg }]}
            onPress={handleSaveProfile}
            disabled={savingProfile}
          >
            {savingProfile ? (
              <View style={styles.btnInner}>
                <ActivityIndicator size="small" color={palette.btnText} />
                <Text style={[styles.saveBtnText, { color: palette.btnText }]}>
                  {t('savingProfileMsg', lang)}
                </Text>
              </View>
            ) : (
              <View style={styles.btnInner}>
                <Save size={16} color={palette.btnText} />
                <Text style={[styles.saveBtnText, { color: palette.btnText }]}>
                  {t('saveFarmerProfileBtn', lang)}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Tab 2: Recent Disease Scans */}
      {activeTab === 'scans' && (
        <View style={{ gap: 14 }}>
          <View style={styles.scansHeader}>
            <Text style={[styles.sectionHeading, { color: palette.textMuted }]}>
              {t('diagnosticScanHistory', lang)}
            </Text>
            {recentScans.length > 0 && (
              <TouchableOpacity
                style={styles.clearAllBtn}
                onPress={() => setClearModalOpen(true)}
                disabled={clearingScans}
              >
                <Trash2 size={14} color={palette.textMuted} />
                <Text style={[styles.clearAllText, { color: palette.textMuted }]}>
                  {t('clearAllBtn', lang)}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {loadingScans ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color={palette.textMuted} />
              <Text style={[styles.loadingText, { color: palette.textMuted }]}>
                {t('loadingScans', lang)}
              </Text>
            </View>
          ) : recentScans.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
            >
              <View
                style={[
                  styles.emptyIconBox,
                  { backgroundColor: palette.surfaceMuted },
                ]}
              >
                <Camera size={24} color={palette.textMuted} />
              </View>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                {t('noDiseaseScansYet', lang)}
              </Text>
              <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                {t('noDiseaseScansDesc', lang)}
              </Text>
              <TouchableOpacity
                style={[styles.startScanBtn, { backgroundColor: palette.btnBg }]}
                onPress={() => onNavigate('Scan')}
              >
                <Camera size={16} color={palette.btnText} />
                <Text style={[styles.startScanText, { color: palette.btnText }]}>
                  {t('startCropScanBtn', lang)}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {recentScans.map((scan) => {
                const isHealthy = scan.result?.is_healthy;
                const primaryDisease = scan.result?.diseases?.[0];
                const rawConf =
                  primaryDisease?.confidence ?? scan.result?.overall_confidence;
                const confidence =
                  rawConf != null
                    ? rawConf > 1
                      ? Math.round(rawConf)
                      : Math.round(rawConf * 100)
                    : null;

                return (
                  <TouchableOpacity
                    key={scan.id}
                    style={[
                      styles.scanRowCard,
                      { backgroundColor: palette.bg, borderColor: palette.border },
                    ]}
                    onPress={() => openScanResult(scan)}
                    activeOpacity={0.85}
                  >
                    <View style={styles.scanRowLeft}>
                      <View
                        style={[
                          styles.scanLeafBox,
                          {
                            backgroundColor: palette.surfaceMuted,
                            borderColor: palette.border,
                          },
                        ]}
                      >
                        <Leaf size={20} color={palette.text} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.scanTitleRow}>
                          <Text
                            style={[styles.scanCrop, { color: palette.text }]}
                            numberOfLines={1}
                          >
                            {scan.cropName
                              ? getLocalizedCropName(scan.cropName, lang)
                              : t('cropWord', lang)}
                          </Text>
                          <View
                            style={[
                              styles.statusPill,
                              {
                                backgroundColor: palette.surfaceMuted,
                                borderColor: palette.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusPillText,
                                { color: palette.textSecondary },
                              ]}
                            >
                              {isHealthy
                                ? t('healthyStatus', lang)
                                : t('diseaseDetectedStatus', lang)}
                            </Text>
                          </View>
                        </View>
                        <Text
                          style={[styles.scanDisease, { color: palette.textMuted }]}
                          numberOfLines={1}
                        >
                          {isHealthy
                            ? t('noDiseaseDetected', lang)
                            : (normLang !== 'en' &&
                                normalizeLanguage(scan.result?.language) === normLang &&
                                primaryDisease?.disease_name_localized) ||
                              (normLang === 'ur' && primaryDisease?.disease_name_ur) ||
                              primaryDisease?.disease_name_en ||
                              t('diagnosedLabel', lang)}
                        </Text>
                        <View style={styles.scanMetaRow}>
                          <Calendar size={12} color={palette.textMuted} />
                          <Text style={[styles.scanMetaText, { color: palette.textMuted }]}>
                            {formatDate(scan.date)}
                          </Text>
                          {confidence !== null && (
                            <>
                              <Text style={[styles.scanMetaText, { color: palette.textMuted }]}>
                                •
                              </Text>
                              <Text style={[styles.scanMetaText, { color: palette.textMuted }]}>
                                {confidence}% {t('confidence', lang)}
                              </Text>
                            </>
                          )}
                        </View>
                      </View>
                    </View>

                    <View style={styles.scanRightActions}>
                      <TouchableOpacity
                        style={[styles.scanDeleteBtn, { borderColor: palette.border }]}
                        onPress={() => handleDeleteScan(scan.id)}
                      >
                        <Trash2 size={14} color={palette.textMuted} />
                      </TouchableOpacity>
                      <ChevronRight size={16} color={palette.textMuted} />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Tab 3: Preferences */}
      {activeTab === 'preferences' && (
        <View style={{ gap: 20, paddingTop: 4 }}>
          {/* Day Mode / Night Mode Selector */}
          <View style={{ gap: 12 }}>
            <View>
              <Text style={[styles.prefTitle, { color: palette.text }]}>
                {t('appearanceTitle', lang)}
              </Text>
              <Text style={[styles.prefSub, { color: palette.textMuted }]}>
                {t('appearanceSub', lang)}
              </Text>
            </View>

            <View style={styles.twoColGrid}>
              <TouchableOpacity
                style={[
                  styles.langCard,
                  {
                    backgroundColor:
                      themeMode === 'light' ? palette.btnBg : palette.bg,
                    borderColor:
                      themeMode === 'light' ? palette.btnBg : palette.border,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  },
                ]}
                onPress={() => setThemeModeState('light')}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <Sun
                    size={16}
                    color={themeMode === 'light' ? palette.btnText : palette.text}
                  />
                  <Text
                    style={[
                      styles.langName,
                      {
                        color: themeMode === 'light' ? palette.btnText : palette.text,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {t('dayMode', lang)}
                  </Text>
                </View>
                {themeMode === 'light' && (
                  <CheckCircle2 size={14} color={palette.btnText} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.langCard,
                  {
                    backgroundColor:
                      themeMode === 'dark' ? palette.btnBg : palette.bg,
                    borderColor:
                      themeMode === 'dark' ? palette.btnBg : palette.border,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  },
                ]}
                onPress={() => setThemeModeState('dark')}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <Moon
                    size={16}
                    color={themeMode === 'dark' ? palette.btnText : palette.text}
                  />
                  <Text
                    style={[
                      styles.langName,
                      {
                        color: themeMode === 'dark' ? palette.btnText : palette.text,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {t('nightMode', lang)}
                  </Text>
                </View>
                {themeMode === 'dark' && (
                  <CheckCircle2 size={14} color={palette.btnText} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Application Language */}
          <View
            style={{
              paddingTop: 18,
              borderTopWidth: 1,
              borderTopColor: palette.border,
              gap: 12,
            }}
          >
            <View>
              <Text style={[styles.prefTitle, { color: palette.text }]}>
                {t('appLanguageTitle', lang)}
              </Text>
              <Text style={[styles.prefSub, { color: palette.textMuted }]}>
                {t('appLanguageSub', lang)}
              </Text>
            </View>

            <View style={styles.twoColGrid}>
              {SUPPORTED_LANGUAGES.map((langItem) => {
                const isSelected = normLang === langItem.code;
                return (
                  <TouchableOpacity
                    key={langItem.code}
                    style={[
                      styles.langCard,
                      {
                        backgroundColor: isSelected ? palette.btnBg : palette.bg,
                        borderColor: isSelected ? palette.btnBg : palette.border,
                      },
                    ]}
                    onPress={() => {
                      setLang(langItem.code);
                      if (onLanguageChange) {
                        onLanguageChange(langItem.code);
                      }
                    }}
                  >
                    <View style={styles.langTop}>
                      <Text
                        style={[
                          styles.langName,
                          { color: isSelected ? palette.btnText : palette.text },
                        ]}
                      >
                        {langItem.name}
                      </Text>
                      {isSelected && <CheckCircle2 size={14} color={palette.btnText} />}
                    </View>
                    <Text
                      style={[
                        styles.langNative,
                        { color: isSelected ? palette.btnText : palette.text },
                      ]}
                    >
                      {langItem.native}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      )}

      {/* Tab 4: Security */}
      {activeTab === 'security' && (
        <View style={{ gap: 14 }}>
          {onSignOut && (
            <TouchableOpacity
              style={[
                styles.signOutBtn,
                { backgroundColor: palette.bg, borderColor: palette.borderStrong },
              ]}
              onPress={onSignOut}
            >
              <LogOut size={16} color={palette.text} />
              <Text style={[styles.signOutText, { color: palette.text }]}>
                {t('signOutBtn', lang)}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Confirm Save Farmer Profile Modal */}
      <Modal
        visible={saveConfirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSaveConfirmOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <View
              style={[
                styles.modalIconBox,
                { backgroundColor: palette.surfaceMuted },
              ]}
            >
              <Save size={20} color={palette.text} />
            </View>
            <Text style={[styles.modalTitle, { color: palette.text }]}>
              {t('confirmSaveProfileMsg', lang)}
            </Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: palette.btnBg }]}
                onPress={confirmAndSaveProfile}
              >
                <Text style={[styles.modalConfirmText, { color: palette.btnText }]}>
                  {t('confirmSaveYesBtn', lang)}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { borderColor: palette.border }]}
                onPress={() => setSaveConfirmOpen(false)}
              >
                <Text style={[styles.modalCancelText, { color: palette.textSecondary }]}>
                  {t('cancel', lang)}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Clear All Scans Confirm Modal */}
      <Modal
        visible={clearModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setClearModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <View
              style={[
                styles.modalIconBox,
                { backgroundColor: palette.surfaceMuted },
              ]}
            >
              <AlertTriangle size={20} color={palette.text} />
            </View>
            <Text style={[styles.modalTitle, { color: palette.text }]}>
              {t('deleteAllScansConfirm', lang)}
            </Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: palette.btnBg }]}
                onPress={handleClearAllScans}
              >
                <Text style={[styles.modalConfirmText, { color: palette.btnText }]}>
                  {t('deleteAllBtn', lang)}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { borderColor: palette.border }]}
                onPress={() => setClearModalOpen(false)}
              >
                <Text style={[styles.modalCancelText, { color: palette.textSecondary }]}>
                  {t('cancel', lang)}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    borderBottomColor: '#e5e5e5',
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e5e5e5',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#171717' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#f5f5f5',
    borderRadius: 16,
    padding: 4,
    borderWidth: 1,
    borderColor: '#e5e5e5',
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 12,
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: '#171717' },
  tabText: { fontSize: 11, fontWeight: '700', color: '#525252' },
  tabTextActive: { color: '#ffffff' },
  successBanner: {
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#d4d4d4',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  successText: { fontSize: 12, fontWeight: '600', color: '#171717' },
  sectionCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e5e5',
    gap: 12,
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: '#737373',
  },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#262626', marginBottom: 4 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
  },
  inputDisabled: { backgroundColor: '#f5f5f5', borderColor: '#e5e5e5' },
  disabledText: { fontSize: 12, color: '#737373', flex: 1 },
  rowInput: { flex: 1, fontSize: 12, color: '#171717' },
  input: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: '#ffffff',
    fontSize: 12,
    color: '#171717',
  },
  provinceRow: { gap: 8 },
  provinceChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e5e5e5',
    backgroundColor: '#f5f5f5',
  },
  provinceChipActive: { backgroundColor: '#171717', borderColor: '#171717' },
  provinceText: { fontSize: 12, fontWeight: '700', color: '#404040' },
  twoCol: { flexDirection: 'row', gap: 10 },
  twoColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  cropToggle: {
    width: '48%',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e5e5',
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cropToggleActive: { backgroundColor: '#171717', borderColor: '#171717' },
  cropToggleText: { fontSize: 12, fontWeight: '700', color: '#404040' },
  textWhite: { color: '#ffffff' },
  saveBtn: {
    height: 48,
    borderRadius: 16,
    backgroundColor: '#171717',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  saveBtnText: { fontSize: 12, fontWeight: '800', color: '#ffffff' },
  scansHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clearAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  clearAllText: { fontSize: 12, fontWeight: '700', color: '#525252' },
  loadingWrap: { paddingVertical: 48, alignItems: 'center', gap: 8 },
  loadingText: { fontSize: 12, fontWeight: '600', color: '#a3a3a3' },
  emptyCard: {
    padding: 28,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e5e5',
    backgroundColor: '#ffffff',
    alignItems: 'center',
  },
  emptyIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: '#171717', marginBottom: 4 },
  emptySub: {
    fontSize: 12,
    color: '#737373',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  startScanBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#171717',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  startScanText: { fontSize: 12, fontWeight: '700', color: '#ffffff' },
  scanRowCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e5e5',
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  scanRowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  scanLeafBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e5e5e5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scanCrop: { fontSize: 12, fontWeight: '800', color: '#171717' },
  statusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e5e5e5',
  },
  statusPillText: { fontSize: 9, fontWeight: '700', color: '#262626' },
  scanDisease: { fontSize: 11, color: '#525252', marginTop: 2 },
  scanMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  scanMetaText: { fontSize: 10, color: '#a3a3a3' },
  scanRightActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scanDeleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e5e5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefTitle: { fontSize: 12, fontWeight: '700', color: '#171717' },
  prefSub: { fontSize: 10, color: '#a3a3a3', marginTop: 2 },
  langCard: {
    width: '48%',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e5e5',
    backgroundColor: '#ffffff',
  },
  langCardActive: { borderColor: '#171717', backgroundColor: '#171717' },
  langTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  langName: { fontSize: 12, fontWeight: '700', color: '#171717' },
  langNative: { fontSize: 12, fontWeight: '900', color: '#171717' },
  signOutBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signOutText: { fontSize: 12, fontWeight: '700', color: '#171717' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 20,
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
    gap: 14,
  },
  modalIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { fontSize: 12, fontWeight: '700', color: '#171717', textAlign: 'center' },
  modalBtnRow: { flexDirection: 'row', gap: 8, width: '100%' },
  modalConfirmBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#171717',
    alignItems: 'center',
  },
  modalConfirmText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e5e5',
    alignItems: 'center',
  },
  modalCancelText: { color: '#404040', fontSize: 12, fontWeight: '600' },
});

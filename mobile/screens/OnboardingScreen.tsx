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
import { Language, SUPPORTED_LANGUAGES, normalizeLanguage, t } from '../utils/i18n';
import { saveFarmerProfile, setLang } from '../utils/store';
import { useAppTheme } from '../utils/ThemeContext';

export function OnboardingScreen({
  currentLang,
  onLanguageChange,
  onComplete,
}: {
  currentLang: Language;
  onLanguageChange: (lang: Language) => void;
  onComplete: () => void;
}) {
  const { palette } = useAppTheme();
  const [step, setStep] = useState(1);
  const [selectedLanguage, setSelectedLanguage] = useState<Language>(
    normalizeLanguage(currentLang)
  );

  const handleSelectLanguage = (langCode: Language) => {
    const norm = normalizeLanguage(langCode);
    setSelectedLanguage(norm);
    setLang(norm);
    onLanguageChange(norm);
  };

  const activeLang = normalizeLanguage(selectedLanguage || currentLang || 'en');

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [countryName, setCountryName] = useState('');
  const [regionName, setRegionName] = useState('');
  const [district, setDistrict] = useState('');
  const [villageArea, setVillageArea] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validateCurrentStep = (): boolean => {
    setErrorMsg('');
    if (step === 1) {
      if (!selectedLanguage) {
        setErrorMsg(t('selectLangErr', activeLang));
        return false;
      }
      return true;
    }
    if (step === 2) {
      if (!fullName.trim() || fullName.trim().length < 2) {
        setErrorMsg(t('enterFullNameErr', activeLang));
        return false;
      }
      return true;
    }
    if (step === 3) {
      const cleanPhone = phoneNumber.replace(/[\s-]/g, '');
      if (!cleanPhone || cleanPhone.length < 7) {
        setErrorMsg(t('enterValidPhoneErr', activeLang));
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
      await handleFinishOnboarding(false);
    }
  };

  const handlePrev = () => {
    setErrorMsg('');
    if (step > 1) setStep((s) => s - 1);
  };

  const handleFinishOnboarding = async (skipLocation = false) => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      setLang(activeLang);
      const labelParts = skipLocation
        ? []
        : [villageArea.trim(), district.trim(), regionName.trim(), countryName.trim()].filter(
            Boolean
          );
      await saveFarmerProfile({
        name: fullName.trim(),
        phone: phoneNumber.trim(),
        preferredLanguage: activeLang,
        locationSkipped: skipLocation,
        residenceLabel: labelParts.length > 0 ? labelParts.join(', ') : null,
        province: skipLocation ? '' : regionName.trim(),
        district: skipLocation ? '' : district.trim(),
        village: skipLocation ? '' : villageArea.trim(),
        savedAt: new Date().toISOString(),
      });
      onComplete();
    } catch (err: any) {
      setErrorMsg(err?.message || t('saveSetupErr', activeLang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.contentContainer}
      keyboardShouldPersistTaps="handled"
    >
      <View>
        {/* Top Bar */}
        <View style={[styles.header, { borderBottomColor: palette.border }]}>
          {step > 1 ? (
            <TouchableOpacity
              style={[styles.backBtn, { backgroundColor: palette.bg, borderColor: palette.border }]}
              onPress={handlePrev}
            >
              <ArrowLeft size={16} color={palette.iconColor} />
            </TouchableOpacity>
          ) : (
            <View style={[styles.fdBadge, { backgroundColor: palette.btnBg }]}>
              <Text style={[styles.fdBadgeText, { color: palette.btnText }]}>FD</Text>
            </View>
          )}
          <Text style={[styles.headerTitle, { color: palette.text }]}>
            {t('onboardingTitle', activeLang)} · {step}/4
          </Text>
          <Text style={[styles.pctText, { color: palette.textMuted }]}>
            {Math.round((step / 4) * 100)}%
          </Text>
        </View>

        {/* 4-Step Progress Bar */}
        <View style={styles.progressRow}>
          {[1, 2, 3, 4].map((s) => (
            <View
              key={s}
              style={[
                styles.progressSegment,
                { backgroundColor: s <= step ? palette.btnBg : palette.border },
              ]}
            />
          ))}
        </View>

        {errorMsg ? (
          <View
            style={[
              styles.errorBox,
              { backgroundColor: palette.surfaceMuted, borderColor: palette.borderStrong },
            ]}
          >
            <AlertCircle size={16} color={palette.iconColor} />
            <Text style={[styles.errorText, { color: palette.text }]}>{errorMsg}</Text>
          </View>
        ) : null}

        {/* STEP 1: LANGUAGE */}
        {step === 1 && (
          <View>
            <View style={styles.stepHeader}>
              <View
                style={[
                  styles.stepIconBox,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Globe size={24} color={palette.iconColor} />
              </View>
              <Text style={[styles.stepTitle, { color: palette.text }]}>
                {t('stepLangTitle', activeLang)}
              </Text>
              <Text style={[styles.stepSub, { color: palette.textMuted }]}>
                {t('stepLangSub', activeLang)}
              </Text>
            </View>

            <View style={styles.langGrid}>
              {SUPPORTED_LANGUAGES.map((langItem) => {
                const isSelected = activeLang === langItem.code;
                return (
                  <TouchableOpacity
                    key={langItem.code}
                    style={[
                      styles.langCard,
                      { backgroundColor: palette.bg, borderColor: palette.border },
                      isSelected && {
                        borderColor: palette.btnBg,
                        backgroundColor: palette.btnBg,
                      },
                    ]}
                    onPress={() => handleSelectLanguage(langItem.code)}
                  >
                    <View style={styles.langTopRow}>
                      <Text
                        style={[
                          styles.langName,
                          {
                            color: isSelected
                              ? palette.isDark
                                ? '#525252'
                                : '#cbd5e1'
                              : palette.textMuted,
                          },
                        ]}
                      >
                        {langItem.name}
                      </Text>
                      {isSelected && <CheckCircle2 size={16} color={palette.btnText} />}
                    </View>
                    <Text
                      style={[
                        styles.langNative,
                        { color: isSelected ? palette.btnText : palette.text },
                      ]}
                    >
                      {langItem.native}
                    </Text>
                    <Text
                      style={[
                        styles.langPop,
                        {
                          color: isSelected
                            ? palette.isDark
                              ? '#525252'
                              : '#cbd5e1'
                            : palette.textMuted,
                        },
                      ]}
                    >
                      {langItem.regionHint}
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
              <View
                style={[
                  styles.stepIconBox,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <User size={24} color={palette.iconColor} />
              </View>
              <Text style={[styles.stepTitle, { color: palette.text }]}>
                {t('onboardingStep2Heading', activeLang)}
              </Text>
              <Text style={[styles.stepSub, { color: palette.textMuted }]}>
                {t('onboardingStep2Sub', activeLang)}
              </Text>
            </View>

            <View
              style={[
                styles.formCard,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.inputLabel, { color: palette.textSecondary }]}>
                {t('onboardingStep2Label', activeLang)}
              </Text>
              <View
                style={[
                  styles.inputRow,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <User size={16} color={palette.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={[styles.textInput, { color: palette.text }]}
                  placeholder={t('onboardingStep2PH', activeLang)}
                  placeholderTextColor={palette.textMuted}
                  value={fullName}
                  onChangeText={setFullName}
                />
              </View>
              <Text style={[styles.helperText, { color: palette.textMuted }]}>
                {t('onboardingStep2Help', activeLang)}
              </Text>
            </View>
          </View>
        )}

        {/* STEP 3: PHONE NUMBER */}
        {step === 3 && (
          <View>
            <View style={styles.stepHeader}>
              <View
                style={[
                  styles.stepIconBox,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Phone size={24} color={palette.iconColor} />
              </View>
              <Text style={[styles.stepTitle, { color: palette.text }]}>
                {t('onboardingStep3Heading', activeLang)}
              </Text>
              <Text style={[styles.stepSub, { color: palette.textMuted }]}>
                {t('onboardingStep3Sub', activeLang)}
              </Text>
            </View>

            <View
              style={[
                styles.formCard,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.inputLabel, { color: palette.textSecondary }]}>
                {t('onboardingStep3Label', activeLang)}
              </Text>
              <View
                style={[
                  styles.inputRow,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Phone size={16} color={palette.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={[styles.textInput, { color: palette.text }]}
                  placeholder={t('onboardingStep3PH', activeLang)}
                  placeholderTextColor={palette.textMuted}
                  keyboardType="phone-pad"
                  value={phoneNumber}
                  onChangeText={setPhoneNumber}
                />
              </View>
              <Text style={[styles.helperText, { color: palette.textMuted }]}>
                {t('onboardingStep3Help', activeLang)}
              </Text>
            </View>
          </View>
        )}

        {/* STEP 4: OPTIONAL GLOBAL FARM LOCATION */}
        {step === 4 && (
          <View>
            <View style={styles.stepHeader}>
              <View
                style={[
                  styles.stepIconBox,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <MapPin size={24} color={palette.iconColor} />
              </View>
              <Text style={[styles.stepTitle, { color: palette.text }]}>
                {t('onboardingStep4Heading', activeLang)}
              </Text>
              <Text style={[styles.stepSub, { color: palette.textMuted }]}>
                {t('onboardingStep4Sub', activeLang)}
              </Text>
            </View>

            <View
              style={[
                styles.formCard,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.inputLabel, { color: palette.textSecondary }]}>
                {t('countryLabel', activeLang)}
              </Text>
              <TextInput
                style={[
                  styles.simpleInput,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
                placeholder={t('countryPH', activeLang)}
                placeholderTextColor={palette.textMuted}
                value={countryName}
                onChangeText={setCountryName}
              />

              <Text style={[styles.inputLabel, { marginTop: 12, color: palette.textSecondary }]}>
                {t('regionLabel', activeLang)}
              </Text>
              <TextInput
                style={[
                  styles.simpleInput,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    color: palette.text,
                  },
                ]}
                placeholder={t('regionPH', activeLang)}
                placeholderTextColor={palette.textMuted}
                value={regionName}
                onChangeText={setRegionName}
              />

              <View style={[styles.twoCol, { marginTop: 12 }]}>
                <View style={styles.colItem}>
                  <Text style={[styles.inputLabel, { color: palette.textSecondary }]}>
                    {t('districtLabel', activeLang)}
                  </Text>
                  <TextInput
                    style={[
                      styles.simpleInput,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        color: palette.text,
                      },
                    ]}
                    placeholder={t('districtPH', activeLang)}
                    placeholderTextColor={palette.textMuted}
                    value={district}
                    onChangeText={setDistrict}
                  />
                </View>
                <View style={styles.colItem}>
                  <Text style={[styles.inputLabel, { color: palette.textSecondary }]}>
                    {t('areaLabel', activeLang)}
                  </Text>
                  <TextInput
                    style={[
                      styles.simpleInput,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        color: palette.text,
                      },
                    ]}
                    placeholder={t('areaPH', activeLang)}
                    placeholderTextColor={palette.textMuted}
                    value={villageArea}
                    onChangeText={setVillageArea}
                  />
                </View>
              </View>
            </View>
          </View>
        )}
      </View>

      <View style={{ gap: 8 }}>
        <TouchableOpacity
          style={[
            styles.continueBtn,
            { backgroundColor: palette.btnBg },
            submitting && styles.disabledBtn,
          ]}
          onPress={handleNext}
          disabled={submitting}
        >
          {submitting ? (
            <View style={styles.btnContent}>
              <ActivityIndicator size="small" color={palette.btnText} />
              <Text style={[styles.continueText, { color: palette.btnText }]}>
                {t('finalizingSetup', activeLang)}
              </Text>
            </View>
          ) : step === 4 ? (
            <View style={styles.btnContent}>
              <Text style={[styles.continueText, { color: palette.btnText }]}>
                {t('finishSetupBtn', activeLang)}
              </Text>
              <CheckCircle2 size={16} color={palette.btnText} />
            </View>
          ) : (
            <View style={styles.btnContent}>
              <Text style={[styles.continueText, { color: palette.btnText }]}>
                {t('continueBtn', activeLang)}
              </Text>
              <ArrowRight size={16} color={palette.btnText} />
            </View>
          )}
        </TouchableOpacity>

        {step === 4 && !submitting ? (
          <TouchableOpacity
            style={{ paddingVertical: 10, alignItems: 'center' }}
            onPress={() => handleFinishOnboarding(true)}
          >
            <Text style={{ fontSize: 13, fontWeight: '600', color: palette.textMuted }}>
              {t('skipLocationBtn', activeLang)}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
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

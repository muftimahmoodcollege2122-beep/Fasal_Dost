// ─────────────────────────────────────────────────────────────────────────────
// mobile/screens/FarmerProfileScreen.tsx
// 3-step farmer onboarding and profile management screen (Clean Black & White)
// Identical to src/screens/FarmerProfileScreen.tsx
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
} from 'react-native';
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
} from 'lucide-react-native';
import { Language, t, getLocalizedCrops, getLocalizedCropName } from '../utils/i18n';
import { saveFarmerProfile, getFarmerProfile } from '../utils/store';
import { useAppTheme } from '../utils/ThemeContext';

export function FarmerProfileScreen({
  lang,
  isOnboarding = false,
  onNavigate,
  onBack,
  onSignOut,
}: {
  lang: Language;
  isOnboarding?: boolean;
  onNavigate: (screen: string, params?: any) => void;
  onBack: () => void;
  onSignOut?: () => void;
}) {
  const { palette } = useAppTheme();
  const [currentStep, setCurrentStep] = useState(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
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
      const p = await getFarmerProfile();
      if (p) {
        setName(p.name || '');
        setPhone(p.phone || '');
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
    if (currentStep === 1) {
      if (!name.trim()) {
        setValidationError(t('nameRequired', lang));
        return;
      }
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
      province,
      district: district.trim(),
      tehsil: tehsil.trim(),
      landSize: landSize.trim(),
      crops: selectedCrops,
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
    { icon: User, label: t('stepPersonalInfo', lang) },
    { icon: MapPin, label: t('stepYourLocation', lang) },
    { icon: Sprout, label: t('stepLandCrops', lang) },
  ];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header matching Web */}
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        {!isOnboarding || currentStep > 1 ? (
          <TouchableOpacity
            style={[styles.headerBtn, { backgroundColor: palette.bg, borderColor: palette.border }]}
            onPress={goPrev}
          >
            <ArrowLeft size={16} color={palette.iconColor} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}

        <View style={styles.headerTitleRow}>
          <User size={16} color={palette.iconColor} />
          <Text style={[styles.headerTitle, { color: palette.text }]}>
            {t('farmerProfile', lang)}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.headerBtn, { backgroundColor: palette.bg, borderColor: palette.border }]}
          onPress={() => onNavigate('Settings')}
        >
          <Settings size={16} color={palette.iconColor} />
        </TouchableOpacity>
      </View>

      {/* Welcome Banner */}
      {isOnboarding && (
        <View
          style={[
            styles.welcomeCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View
            style={[
              styles.welcomeIconBox,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <Sprout size={24} color={palette.iconColor} />
          </View>
          <Text style={[styles.welcomeTitle, { color: palette.text }]}>
            {t('welcomeTitle', lang)}
          </Text>
          <Text style={[styles.welcomeDesc, { color: palette.textMuted }]}>
            {t('welcomeDesc', lang)}
          </Text>
        </View>
      )}

      {/* 3-Step Indicators */}
      <View style={styles.stepRow}>
        {steps.map((s, idx) => {
          const stepNum = idx + 1;
          const isActive = currentStep === stepNum;
          const isDone = currentStep > stepNum;
          const IconComp = s.icon;

          return (
            <View key={idx} style={styles.stepItem}>
              <View
                style={[
                  styles.stepCircle,
                  { backgroundColor: palette.bg, borderColor: palette.border },
                  isActive && { borderColor: palette.btnBg, backgroundColor: palette.btnBg },
                  isDone && { borderColor: palette.borderStrong, backgroundColor: palette.surfaceMuted },
                ]}
              >
                {isDone ? (
                  <Check size={16} color={palette.iconColor} />
                ) : (
                  <IconComp size={16} color={isActive ? palette.btnText : palette.textMuted} />
                )}
              </View>
              <Text
                style={[
                  styles.stepLabel,
                  { color: isActive ? palette.text : palette.textMuted },
                  isActive && styles.stepLabelActive,
                ]}
              >
                {s.label}
              </Text>
            </View>
          );
        })}
      </View>

      {validationError ? (
        <View
          style={[
            styles.errorBanner,
            { backgroundColor: palette.surfaceMuted, borderColor: palette.borderStrong },
          ]}
        >
          <AlertCircle size={16} color={palette.iconColor} />
          <Text style={[styles.errorText, { color: palette.text }]}>{validationError}</Text>
        </View>
      ) : null}

      {savedSuccess ? (
        <View style={[styles.successBanner, { backgroundColor: palette.btnBg }]}>
          <CheckCircle2 size={16} color={palette.btnText} />
          <Text style={[styles.successText, { color: palette.btnText }]}>
            {t('profileSaved', lang)}
          </Text>
        </View>
      ) : null}

      {/* Step 1: Personal Info */}
      {currentStep === 1 && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bg, borderColor: palette.border },
          ]}
        >
          <View>
            <View style={styles.labelRow}>
              <User size={14} color={palette.textSecondary} />
              <Text style={[styles.label, { color: palette.text }]}>{t('farmerName', lang)} *</Text>
            </View>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
              value={name}
              onChangeText={setName}
              placeholder={t('namePH', lang)}
              placeholderTextColor={palette.textMuted}
            />
          </View>

          <View>
            <View style={styles.labelRow}>
              <Phone size={14} color={palette.textSecondary} />
              <Text style={[styles.label, { color: palette.text }]}>{t('farmerPhone', lang)}</Text>
            </View>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
              placeholder={t('phonePH', lang)}
              placeholderTextColor={palette.textMuted}
            />
          </View>

          <View>
            <View style={styles.labelRow}>
              <MapPin size={14} color={palette.textSecondary} />
              <Text style={[styles.label, { color: palette.text }]}>
                {t('regionFullLabel', lang)}
              </Text>
            </View>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
              value={province}
              onChangeText={setProvince}
              placeholder={t('regionFullPH', lang)}
              placeholderTextColor={palette.textMuted}
            />
          </View>
        </View>
      )}

      {/* Step 2: Location */}
      {currentStep === 2 && (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.bg, borderColor: palette.border },
          ]}
        >
          <View>
            <Text style={[styles.label, { color: palette.text }]}>
              {t('cityDistrictFullLabel', lang)}
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
              value={district}
              onChangeText={setDistrict}
              placeholder={t('cityDistrictFullPH', lang)}
              placeholderTextColor={palette.textMuted}
            />
          </View>

          <View>
            <Text style={[styles.label, { color: palette.text }]}>
              {t('areaMunicipalityLabel', lang)}
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
              value={tehsil}
              onChangeText={setTehsil}
              placeholder={t('areaPH', lang)}
              placeholderTextColor={palette.textMuted}
            />
          </View>

          <View
            style={[
              styles.infoNote,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Info size={16} color={palette.textMuted} style={{ marginTop: 2 }} />
            <Text style={[styles.infoNoteText, { color: palette.textMuted }]}>
              {t('locationAccuracyNote', lang)}
            </Text>
          </View>
        </View>
      )}

      {/* Step 3: Land & Crops */}
      {currentStep === 3 && (
        <View style={{ gap: 14 }}>
          <View
            style={[
              styles.card,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <View>
              <Text style={[styles.label, { color: palette.text }]}>
                {t('farmerLand', lang)}
              </Text>
              <View style={styles.acresRow}>
                <TextInput
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      paddingRight: 60,
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                  keyboardType="numeric"
                  value={landSize}
                  onChangeText={setLandSize}
                  placeholder={t('landPH', lang)}
                  placeholderTextColor={palette.textMuted}
                />
                <Text style={[styles.acresSuffix, { color: palette.textMuted }]}>
                  {t('acresUnit', lang)}
                </Text>
              </View>
            </View>

            <View>
              <View style={styles.labelRow}>
                <Sprout size={14} color={palette.textSecondary} />
                <Text style={[styles.label, { color: palette.text }]}>
                  {t('farmerCrops', lang)}
                </Text>
              </View>
              <Text style={[styles.cropsSubHint, { color: palette.textMuted }]}>
                {t('selectCropsHint', lang)}
              </Text>
              <View style={styles.threeColGrid}>
                {getLocalizedCrops(lang).map((crop) => {
                  const selected = selectedCrops.includes(crop.en);
                  return (
                    <TouchableOpacity
                      key={crop.en}
                      style={[
                        styles.cropChip,
                        { backgroundColor: palette.surface, borderColor: palette.border },
                        selected && {
                          borderColor: palette.btnBg,
                          backgroundColor: palette.btnBg,
                        },
                      ]}
                      onPress={() => toggleCrop(crop.en)}
                    >
                      <Text
                        style={[
                          styles.cropChipText,
                          { color: selected ? palette.btnText : palette.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {crop.name || crop.en}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>

          <View
            style={[
              styles.summaryCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.summaryTitleRow}>
              <CheckCircle2 size={16} color={palette.iconColor} />
              <Text style={[styles.summaryTitle, { color: palette.text }]}>
                {t('profileSummaryTitle', lang)}
              </Text>
            </View>
            <Text style={[styles.summaryText, { color: palette.textSecondary }]}>
              <Text style={[styles.summaryBold, { color: palette.text }]}>
                {t('summaryName', lang)}{' '}
              </Text>
              {name || '—'}
            </Text>
            {phone ? (
              <Text style={[styles.summaryText, { color: palette.textSecondary }]}>
                <Text style={[styles.summaryBold, { color: palette.text }]}>
                  {t('summaryPhone', lang)}{' '}
                </Text>
                {phone}
              </Text>
            ) : null}
            <Text style={[styles.summaryText, { color: palette.textSecondary }]}>
              <Text style={[styles.summaryBold, { color: palette.text }]}>
                {t('summaryRegion', lang)}{' '}
              </Text>
              {province || '—'}
            </Text>
            {district ? (
              <Text style={[styles.summaryText, { color: palette.textSecondary }]}>
                <Text style={[styles.summaryBold, { color: palette.text }]}>
                  {t('summaryCityDistrict', lang)}{' '}
                </Text>
                {district}
              </Text>
            ) : null}
            {landSize ? (
              <Text style={[styles.summaryText, { color: palette.textSecondary }]}>
                <Text style={[styles.summaryBold, { color: palette.text }]}>
                  {t('summaryLand', lang)}{' '}
                </Text>
                {landSize} {t('acresUnit', lang)}
              </Text>
            ) : null}
            {selectedCrops.length > 0 ? (
              <Text style={[styles.summaryText, { color: palette.textSecondary }]}>
                <Text style={[styles.summaryBold, { color: palette.text }]}>
                  {t('summaryCrops', lang)}{' '}
                </Text>
                {selectedCrops.map((c) => getLocalizedCropName(c, lang)).join(', ')}
              </Text>
            ) : null}
          </View>
        </View>
      )}

      {/* Next / Save Button */}
      <View style={styles.btnWrap}>
        {currentStep < 3 ? (
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: palette.btnBg }]}
            onPress={goNext}
          >
            <Text style={[styles.primaryBtnText, { color: palette.btnText }]}>
              {t('nextBtn', lang)}
            </Text>
            <ChevronRight size={16} color={palette.btnText} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.primaryBtn,
              { backgroundColor: palette.btnBg },
              saving && { opacity: 0.5 },
            ]}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <Text style={[styles.primaryBtnText, { color: palette.btnText }]}>
                {t('savingProfileMsg', lang)}
              </Text>
            ) : (
              <View style={styles.btnInner}>
                <CheckCircle2 size={16} color={palette.btnText} />
                <Text style={[styles.primaryBtnText, { color: palette.btnText }]}>
                  {t('saveProfile', lang)}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        )}
      </View>

      {!isOnboarding && onSignOut ? (
        <View style={[styles.signOutWrap, { borderTopColor: palette.border }]}>
          <TouchableOpacity onPress={onSignOut}>
            <Text style={[styles.signOutText, { color: palette.textSecondary }]}>
              {t('signOutAccount', lang)}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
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
    borderBottomColor: '#f1f5f9',
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  welcomeCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  welcomeIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  welcomeTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a', marginBottom: 4 },
  welcomeDesc: { fontSize: 12, color: '#64748b', textAlign: 'center', maxWidth: 260, lineHeight: 18 },
  stepRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8 },
  stepItem: { flex: 1, alignItems: 'center' },
  stepCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: { borderColor: '#0f172a', backgroundColor: '#0f172a' },
  stepCircleDone: { borderColor: '#cbd5e1', backgroundColor: '#f1f5f9' },
  stepLabel: { fontSize: 11, marginTop: 6, color: '#94a3b8', fontWeight: '500' },
  stepLabelActive: { color: '#0f172a', fontWeight: '700' },
  errorBanner: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f1f5f9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: { fontSize: 12, color: '#0f172a', flex: 1 },
  successBanner: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  successText: { fontSize: 12, fontWeight: '700', color: '#ffffff' },
  card: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    gap: 14,
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  label: { fontSize: 12, fontWeight: '700', color: '#1e293b', marginBottom: 4 },
  input: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    fontSize: 14,
    color: '#0f172a',
  },
  twoColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  provBtn: {
    width: '48%',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  provBtnSelected: { borderColor: '#0f172a', backgroundColor: '#0f172a' },
  provText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  textWhite: { color: '#ffffff' },
  infoNote: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#f1f5f9',
    flexDirection: 'row',
    gap: 8,
  },
  infoNoteText: { fontSize: 12, color: '#64748b', flex: 1, lineHeight: 18 },
  acresRow: { position: 'relative', justifyContent: 'center' },
  acresSuffix: {
    position: 'absolute',
    right: 14,
    fontSize: 12,
    fontWeight: '600',
    color: '#94a3b8',
  },
  cropsSubHint: { fontSize: 11, color: '#94a3b8', marginBottom: 8 },
  threeColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 6,
  },
  cropChip: {
    width: '31%',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
  },
  cropChipSelected: { borderColor: '#0f172a', backgroundColor: '#0f172a' },
  cropChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  summaryCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  summaryTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  summaryTitle: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  summaryText: { fontSize: 12, color: '#475569' },
  summaryBold: { fontWeight: '700', color: '#1e293b' },
  btnWrap: { paddingTop: 8 },
  primaryBtn: {
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  primaryBtnText: { fontSize: 14, fontWeight: '800', color: '#ffffff' },
  signOutWrap: {
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    alignItems: 'center',
  },
  signOutText: { fontSize: 12, fontWeight: '600', color: '#334155' },
});

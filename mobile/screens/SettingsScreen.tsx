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
} from 'lucide-react-native';
import { Language, PROVINCES, CROPS, SUPPORTED_LANGUAGES } from '../utils/i18n';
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

  const handleSaveProfile = async () => {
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
      setProfileSuccessMsg('Profile updated successfully');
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

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString(undefined, {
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
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={onBack}>
          <ArrowLeft size={16} color="#171717" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Account & Settings</Text>

        <View style={{ width: 40 }} />
      </View>

      {/* 4 Tabs Navigation */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'profile' && styles.tabBtnActive]}
          onPress={() => setActiveTab('profile')}
        >
          <Text
            style={[styles.tabText, activeTab === 'profile' && styles.tabTextActive]}
            numberOfLines={1}
          >
            Profile
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'scans' && styles.tabBtnActive]}
          onPress={() => setActiveTab('scans')}
        >
          <Text
            style={[styles.tabText, activeTab === 'scans' && styles.tabTextActive]}
            numberOfLines={1}
          >
            Scans ({recentScans.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'preferences' && styles.tabBtnActive]}
          onPress={() => setActiveTab('preferences')}
        >
          <Text
            style={[styles.tabText, activeTab === 'preferences' && styles.tabTextActive]}
            numberOfLines={1}
          >
            Preferences
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'security' && styles.tabBtnActive]}
          onPress={() => setActiveTab('security')}
        >
          <Text
            style={[styles.tabText, activeTab === 'security' && styles.tabTextActive]}
            numberOfLines={1}
          >
            Security
          </Text>
        </TouchableOpacity>
      </View>

      {/* Tab 1: Farmer Profile */}
      {activeTab === 'profile' && (
        <View style={{ gap: 14 }}>
          {profileSuccessMsg ? (
            <View style={styles.successBanner}>
              <CheckCircle2 size={16} color="#171717" />
              <Text style={styles.successText}>{profileSuccessMsg}</Text>
            </View>
          ) : null}

          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeading}>Personal Information</Text>

            <View>
              <Text style={styles.fieldLabel}>Full Name *</Text>
              <View style={styles.inputRow}>
                <User size={16} color="#a3a3a3" style={{ marginRight: 8 }} />
                <TextInput
                  style={styles.rowInput}
                  placeholder="e.g. Muhammad Aslam"
                  placeholderTextColor="#a3a3a3"
                  value={name}
                  onChangeText={setName}
                />
              </View>
            </View>

            <View>
              <Text style={styles.fieldLabel}>Phone Number</Text>
              <View style={styles.inputRow}>
                <Phone size={16} color="#a3a3a3" style={{ marginRight: 8 }} />
                <TextInput
                  style={styles.rowInput}
                  placeholder="0300 1234567"
                  placeholderTextColor="#a3a3a3"
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={setPhone}
                />
              </View>
            </View>

            {email ? (
              <View>
                <Text style={styles.fieldLabel}>Registered Email</Text>
                <View style={[styles.inputRow, styles.inputDisabled]}>
                  <Mail size={16} color="#a3a3a3" style={{ marginRight: 8 }} />
                  <Text style={styles.disabledText} numberOfLines={1}>
                    {email}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeading}>Farm & Land Details</Text>

            <View>
              <Text style={styles.fieldLabel}>Province</Text>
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
            </View>

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>District</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Faisalabad"
                  placeholderTextColor="#a3a3a3"
                  value={district}
                  onChangeText={setDistrict}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Tehsil</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Jaranwala"
                  placeholderTextColor="#a3a3a3"
                  value={tehsil}
                  onChangeText={setTehsil}
                />
              </View>
            </View>

            <View>
              <Text style={styles.fieldLabel}>Farm Size (Acres)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 12"
                placeholderTextColor="#a3a3a3"
                keyboardType="numeric"
                value={landSize}
                onChangeText={setLandSize}
              />
            </View>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionHeading}>Primary Crops Cultivated</Text>
            <View style={styles.twoColGrid}>
              {CROPS.map((c) => {
                const selected = selectedCrops.includes(c.en);
                return (
                  <TouchableOpacity
                    key={c.en}
                    style={[styles.cropToggle, selected && styles.cropToggleActive]}
                    onPress={() => toggleCrop(c.en)}
                  >
                    <Text
                      style={[styles.cropToggleText, selected && styles.textWhite]}
                      numberOfLines={1}
                    >
                      {c.name || c.en}
                    </Text>
                    {selected && <CheckCircle2 size={14} color="#ffffff" />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <TouchableOpacity
            style={styles.saveBtn}
            onPress={handleSaveProfile}
            disabled={savingProfile}
          >
            {savingProfile ? (
              <View style={styles.btnInner}>
                <ActivityIndicator size="small" color="#ffffff" />
                <Text style={styles.saveBtnText}>Saving Profile...</Text>
              </View>
            ) : (
              <View style={styles.btnInner}>
                <Save size={16} color="#ffffff" />
                <Text style={styles.saveBtnText}>Save Farmer Profile</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Tab 2: Recent Disease Scans */}
      {activeTab === 'scans' && (
        <View style={{ gap: 14 }}>
          <View style={styles.scansHeader}>
            <Text style={styles.sectionHeading}>Diagnostic Scan History</Text>
            {recentScans.length > 0 && (
              <TouchableOpacity
                style={styles.clearAllBtn}
                onPress={() => setClearModalOpen(true)}
                disabled={clearingScans}
              >
                <Trash2 size={14} color="#525252" />
                <Text style={styles.clearAllText}>Clear All</Text>
              </TouchableOpacity>
            )}
          </View>

          {loadingScans ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color="#525252" />
              <Text style={styles.loadingText}>Loading scan history...</Text>
            </View>
          ) : recentScans.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconBox}>
                <Camera size={24} color="#525252" />
              </View>
              <Text style={styles.emptyTitle}>No Disease Scans Yet</Text>
              <Text style={styles.emptySub}>
                Take a photo of an infected leaf or crop to identify diseases and receive instant treatment advice.
              </Text>
              <TouchableOpacity
                style={styles.startScanBtn}
                onPress={() => onNavigate('Scan')}
              >
                <Camera size={16} color="#ffffff" />
                <Text style={styles.startScanText}>Start Crop Scan</Text>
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
                    style={styles.scanRowCard}
                    onPress={() => openScanResult(scan)}
                    activeOpacity={0.85}
                  >
                    <View style={styles.scanRowLeft}>
                      <View style={styles.scanLeafBox}>
                        <Leaf size={20} color="#262626" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.scanTitleRow}>
                          <Text style={styles.scanCrop} numberOfLines={1}>
                            {scan.cropName || 'Crop'}
                          </Text>
                          <View style={styles.statusPill}>
                            <Text style={styles.statusPillText}>
                              {isHealthy ? 'Healthy' : 'Disease Detected'}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.scanDisease} numberOfLines={1}>
                          {isHealthy
                            ? 'No disease detected'
                            : primaryDisease?.disease_name_en || 'Diagnosed'}
                        </Text>
                        <View style={styles.scanMetaRow}>
                          <Calendar size={12} color="#a3a3a3" />
                          <Text style={styles.scanMetaText}>{formatDate(scan.date)}</Text>
                          {confidence !== null && (
                            <>
                              <Text style={styles.scanMetaText}>•</Text>
                              <Text style={styles.scanMetaText}>
                                {confidence}% Confidence
                              </Text>
                            </>
                          )}
                        </View>
                      </View>
                    </View>

                    <View style={styles.scanRightActions}>
                      <TouchableOpacity
                        style={styles.scanDeleteBtn}
                        onPress={() => handleDeleteScan(scan.id)}
                      >
                        <Trash2 size={14} color="#737373" />
                      </TouchableOpacity>
                      <ChevronRight size={16} color="#a3a3a3" />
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
        <View style={styles.sectionCard}>
          <View>
            <Text style={styles.prefTitle}>
              Application Language / زبان کا انتخاب
            </Text>
            <Text style={styles.prefSub}>
              Select your preferred language (Top global languages & Urdu)
            </Text>
          </View>

          <View style={styles.twoColGrid}>
            {SUPPORTED_LANGUAGES.map((langItem) => {
              const isSelected = lang === langItem.code;
              return (
                <TouchableOpacity
                  key={langItem.code}
                  style={[styles.langCard, isSelected && styles.langCardActive]}
                  onPress={() => {
                    setLang(langItem.code);
                    if (onLanguageChange) {
                      onLanguageChange(langItem.code);
                    }
                  }}
                >
                  <View style={styles.langTop}>
                    <Text style={[styles.langName, isSelected && styles.textWhite]}>
                      {langItem.name}
                    </Text>
                    {isSelected && <CheckCircle2 size={14} color="#ffffff" />}
                  </View>
                  <Text style={[styles.langNative, isSelected && styles.textWhite]}>
                    {langItem.native}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Tab 4: Security */}
      {activeTab === 'security' && (
        <View style={{ gap: 14 }}>
          <TouchableOpacity
            style={styles.wizardRowCard}
            onPress={() => onNavigate('FarmerProfile', { onboarding: false })}
          >
            <View style={styles.wizardLeft}>
              <View style={styles.wizardIconBox}>
                <User size={16} color="#262626" />
              </View>
              <View>
                <Text style={styles.wizardTitle}>Open Onboarding Wizard</Text>
                <Text style={styles.wizardSub}>
                  Revisit step-by-step land & crop setup
                </Text>
              </View>
            </View>
            <ChevronRight size={16} color="#a3a3a3" />
          </TouchableOpacity>

          {onSignOut && (
            <TouchableOpacity style={styles.signOutBtn} onPress={onSignOut}>
              <LogOut size={16} color="#171717" />
              <Text style={styles.signOutText}>Sign Out</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Clear All Scans Confirm Modal */}
      <Modal
        visible={clearModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setClearModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconBox}>
              <AlertTriangle size={20} color="#171717" />
            </View>
            <Text style={styles.modalTitle}>Delete all diagnostic scan history?</Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleClearAllScans}
              >
                <Text style={styles.modalConfirmText}>Delete All</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setClearModalOpen(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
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
  wizardRowCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e5e5',
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wizardLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wizardIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e5e5e5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wizardTitle: { fontSize: 12, fontWeight: '700', color: '#171717' },
  wizardSub: { fontSize: 10, color: '#a3a3a3', marginTop: 2 },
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

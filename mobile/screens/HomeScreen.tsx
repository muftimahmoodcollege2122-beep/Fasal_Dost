// ─────────────────────────────────────────────────────────────────────────────
// mobile/screens/HomeScreen.tsx
// Main Landing Screen for FasalDost (Clean Monochrome Minimalist Design)
// Identical to src/screens/HomeScreen.tsx
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import {
  History,
  Settings,
  Sprout,
  Camera,
  Image as ImageIcon,
  Sparkles,
  ShieldCheck,
} from 'lucide-react-native';
import { Language, t } from '../utils/i18n';
import { getFarmerProfile, isProfileComplete } from '../utils/store';

export function HomeScreen({
  lang,
  onNavigate,
  onPickImage,
  onCaptureImage,
}: {
  lang: Language;
  onNavigate: (screen: string, params?: any) => void;
  onPickImage?: () => void;
  onCaptureImage?: () => void;
}) {
  const [farmerName, setFarmerName] = useState('');

  useEffect(() => {
    (async () => {
      const complete = await isProfileComplete();
      if (!complete) {
        onNavigate('FarmerProfile', { onboarding: true });
        return;
      }
      const profile = await getFarmerProfile();
      if (profile?.name) {
        setFarmerName(profile.name);
      }
    })();
  }, []);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Top Bar matching Web */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <View style={styles.fdBadge}>
            <Text style={styles.fdBadgeText}>FD</Text>
          </View>
          <View>
            <Text style={styles.brandTitle}>{t('appName', lang)}</Text>
            <Text style={styles.brandSub}>{t('agritechAi', lang)}</Text>
          </View>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => onNavigate('History')}
          >
            <History size={16} color="#334155" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => onNavigate('Settings')}
          >
            <Settings size={16} color="#334155" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Hero Card matching Web */}
      <View style={styles.heroCard}>
        <View>
          <View style={styles.heroHeadingRow}>
            <Sprout size={20} color="#0f172a" />
            <Text style={styles.heroTitle}>{t('appName', lang)}</Text>
          </View>

          {farmerName ? (
            <Text style={styles.welcomeBack}>
              {t('welcomeBack', lang)}, {farmerName}
            </Text>
          ) : null}

          <Text style={styles.heroSub}>{t('subtitle', lang)}</Text>
        </View>

        <View style={styles.ctaGap}>
          <TouchableOpacity
            style={styles.primaryCta}
            onPress={() => (onCaptureImage ? onCaptureImage() : onNavigate('Scan'))}
            activeOpacity={0.85}
          >
            <Camera size={16} color="#ffffff" />
            <Text style={styles.primaryCtaText}>{t('takePhoto', lang)}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryCta}
            onPress={() => (onPickImage ? onPickImage() : onNavigate('Scan'))}
            activeOpacity={0.85}
          >
            <ImageIcon size={16} color="#334155" />
            <Text style={styles.secondaryCtaText}>{t('uploadPhoto', lang)}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* How It Works Card matching Web */}
      <View style={styles.howCard}>
        <Text style={styles.howHeading}>{t('howItWorks', lang)}</Text>

        <View style={styles.howSteps}>
          <View style={styles.howRow}>
            <View style={styles.howIconBox}>
              <Camera size={16} color="#0f172a" />
            </View>
            <View style={styles.howTextWrap}>
              <Text style={styles.howTitle}>{t('step1Title', lang)}</Text>
              <Text style={styles.howDesc}>{t('step1Desc', lang)}</Text>
            </View>
          </View>

          <View style={styles.howRow}>
            <View style={styles.howIconBox}>
              <Sparkles size={16} color="#0f172a" />
            </View>
            <View style={styles.howTextWrap}>
              <Text style={styles.howTitle}>{t('step2Title', lang)}</Text>
              <Text style={styles.howDesc}>{t('step2Desc', lang)}</Text>
            </View>
          </View>

          <View style={styles.howRow}>
            <View style={styles.howIconBox}>
              <ShieldCheck size={16} color="#0f172a" />
            </View>
            <View style={styles.howTextWrap}>
              <Text style={styles.howTitle}>{t('step3Title', lang)}</Text>
              <Text style={styles.howDesc}>{t('step3Desc', lang)}</Text>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  content: { padding: 16, paddingBottom: 32, gap: 20 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fdBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fdBadgeText: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
  brandTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a', lineHeight: 16 },
  brandSub: { fontSize: 10, fontWeight: '600', color: '#94a3b8', marginTop: 2 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    gap: 16,
  },
  heroHeadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  heroTitle: { fontSize: 24, fontWeight: '800', color: '#0f172a', letterSpacing: -0.4 },
  welcomeBack: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 },
  heroSub: { fontSize: 12, color: '#64748b', lineHeight: 18 },
  ctaGap: { gap: 10, paddingTop: 4 },
  primaryCta: {
    height: 48,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryCtaText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  secondaryCta: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryCtaText: { color: '#0f172a', fontWeight: '700', fontSize: 14 },
  howCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    gap: 16,
  },
  howHeading: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    color: '#0f172a',
  },
  howSteps: { gap: 14 },
  howRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  howIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  howTextWrap: { flex: 1 },
  howTitle: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  howDesc: { fontSize: 11, color: '#64748b', lineHeight: 16, marginTop: 2 },
});

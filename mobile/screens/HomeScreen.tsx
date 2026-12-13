// ─────────────────────────────────────────────────────────────────────────────
// mobile/screens/HomeScreen.tsx
// Main Landing Screen for FasalDost (Clean Monochrome Day/Night Theme)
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
  Sprout,
  Camera,
  Image as ImageIcon,
  Sparkles,
  ShieldCheck,
} from 'lucide-react-native';
import { Language, t } from '../utils/i18n';
import { getFarmerProfile, isProfileComplete } from '../utils/store';
import { useAppTheme } from '../utils/ThemeContext';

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
  const { palette } = useAppTheme();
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
    <ScrollView
      style={[styles.container, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.content}
    >
      {/* Top Bar matching Web */}
      <View style={[styles.topBar, { borderBottomColor: palette.border }]}>
        <View style={styles.brandRow}>
          <View style={[styles.fdBadge, { backgroundColor: palette.btnBg }]}>
            <Text style={[styles.fdBadgeText, { color: palette.btnText }]}>FD</Text>
          </View>
          <View>
            <Text style={[styles.brandTitle, { color: palette.text }]}>
              {t('appName', lang)}
            </Text>
            <Text style={[styles.brandSub, { color: palette.textMuted }]}>
              {t('agritechAi', lang)}
            </Text>
          </View>
        </View>
      </View>

      {/* Centered Hero Card matching Web */}
      <View style={styles.heroMidWrap}>
        <View style={[styles.heroCard, { backgroundColor: palette.bg }]}>
          <View>
            <View style={styles.heroHeadingRow}>
              <Sprout size={20} color={palette.iconColor} />
              <Text style={[styles.heroTitle, { color: palette.text }]}>
                {t('appName', lang)}
              </Text>
            </View>

            {farmerName ? (
              <Text style={[styles.welcomeBack, { color: palette.textSecondary }]}>
                {t('welcomeBack', lang)}, {farmerName}
              </Text>
            ) : null}

            <Text style={[styles.heroSub, { color: palette.textMuted }]}>
              {t('subtitle', lang)}
            </Text>
          </View>

          <View style={styles.ctaGap}>
            <TouchableOpacity
              style={[styles.primaryCta, { backgroundColor: palette.btnBg }]}
              onPress={() => (onCaptureImage ? onCaptureImage() : onNavigate('Scan'))}
              activeOpacity={0.85}
            >
              <Camera size={16} color={palette.btnText} />
              <Text style={[styles.primaryCtaText, { color: palette.btnText }]}>
                {t('takePhoto', lang)}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.secondaryCta,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
              onPress={() => (onPickImage ? onPickImage() : onNavigate('Scan'))}
              activeOpacity={0.85}
            >
              <ImageIcon size={16} color={palette.textSecondary} />
              <Text style={[styles.secondaryCtaText, { color: palette.text }]}>
                {t('uploadPhoto', lang)}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* How It Works Card matching Web */}
      <View
        style={[
          styles.howCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.howHeading, { color: palette.text }]}>
          {t('howItWorks', lang)}
        </Text>

        <View style={styles.howSteps}>
          <View style={styles.howRow}>
            <View
              style={[
                styles.howIconBox,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
            >
              <Camera size={16} color={palette.iconColor} />
            </View>
            <View style={styles.howTextWrap}>
              <Text style={[styles.howTitle, { color: palette.text }]}>
                {t('step1Title', lang)}
              </Text>
              <Text style={[styles.howDesc, { color: palette.textMuted }]}>
                {t('step1Desc', lang)}
              </Text>
            </View>
          </View>

          <View style={styles.howRow}>
            <View
              style={[
                styles.howIconBox,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
            >
              <Sparkles size={16} color={palette.iconColor} />
            </View>
            <View style={styles.howTextWrap}>
              <Text style={[styles.howTitle, { color: palette.text }]}>
                {t('step2Title', lang)}
              </Text>
              <Text style={[styles.howDesc, { color: palette.textMuted }]}>
                {t('step2Desc', lang)}
              </Text>
            </View>
          </View>

          <View style={styles.howRow}>
            <View
              style={[
                styles.howIconBox,
                { backgroundColor: palette.bg, borderColor: palette.border },
              ]}
            >
              <ShieldCheck size={16} color={palette.iconColor} />
            </View>
            <View style={styles.howTextWrap}>
              <Text style={[styles.howTitle, { color: palette.text }]}>
                {t('step3Title', lang)}
              </Text>
              <Text style={[styles.howDesc, { color: palette.textMuted }]}>
                {t('step3Desc', lang)}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  content: { flexGrow: 1, padding: 16, paddingBottom: 32, gap: 20 },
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
  heroMidWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 8,
  },
  heroCard: {
    padding: 20,
    backgroundColor: '#ffffff',
    gap: 16,
  },
  heroHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 4,
  },
  heroTitle: { fontSize: 24, fontWeight: '800', color: '#0f172a', letterSpacing: -0.4 },
  welcomeBack: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 4,
    textAlign: 'center',
  },
  heroSub: { fontSize: 12, color: '#64748b', lineHeight: 18, textAlign: 'center' },
  ctaGap: { width: '100%', maxWidth: 290, alignSelf: 'center', gap: 10, paddingTop: 4 },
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
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    gap: 14,
  },
  howHeading: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    color: '#0f172a',
    textAlign: 'center',
  },
  howSteps: { flexDirection: 'row', gap: 10 },
  howRow: { flex: 1, flexDirection: 'column', alignItems: 'center', gap: 6 },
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
  howTextWrap: { alignItems: 'center' },
  howTitle: { fontSize: 11, fontWeight: '700', color: '#0f172a', textAlign: 'center' },
  howDesc: { fontSize: 10, color: '#64748b', lineHeight: 14, marginTop: 2, textAlign: 'center' },
});

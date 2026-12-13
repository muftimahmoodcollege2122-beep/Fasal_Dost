// ─────────────────────────────────────────────────────────────────────────────
// mobile/screens/SplashScreen.tsx
// Minimalist launch splash screen (Clean Monochrome Day/Night Theme)
// Identical to src/screens/SplashScreen.tsx
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { Sprout } from 'lucide-react-native';
import { Language, t } from '../utils/i18n';
import { useAppTheme } from '../utils/ThemeContext';

export function SplashScreen({
  lang = 'en',
  onFinish,
  durationMs = 3000,
}: {
  lang?: Language;
  onFinish: () => void;
  durationMs?: number;
}) {
  const { palette } = useAppTheme();
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const scaleAnim = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    Animated.timing(scaleAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();

    const fadeTimer = setTimeout(() => {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 450,
        useNativeDriver: true,
      }).start();
    }, Math.max(0, durationMs - 450));

    const endTimer = setTimeout(() => {
      onFinish();
    }, durationMs);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(endTimer);
    };
  }, [durationMs, fadeAnim, onFinish, scaleAnim]);

  return (
    <Animated.View
      style={[
        styles.container,
        { backgroundColor: palette.bg, opacity: fadeAnim },
      ]}
    >
      <Animated.View style={[styles.centerWrap, { transform: [{ scale: scaleAnim }] }]}>
        <View style={styles.logoOuter}>
          <View style={[styles.logoGlow, { backgroundColor: palette.surfaceMuted }]} />
          <View style={[styles.logoBox, { backgroundColor: palette.btnBg }]}>
            <Sprout size={48} color={palette.btnText} strokeWidth={2.2} />
          </View>
        </View>
        <Text style={[styles.title, { color: palette.text }]}>{t('appName', lang)}</Text>
        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          {t('tagline', lang)}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  centerWrap: {
    alignItems: 'center',
  },
  logoOuter: {
    position: 'relative',
    marginBottom: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoGlow: {
    position: 'absolute',
    width: 118,
    height: 118,
    borderRadius: 28,
    backgroundColor: '#f1f5f9',
  },
  logoBox: {
    width: 96,
    height: 96,
    borderRadius: 24,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 8,
    letterSpacing: 0.4,
  },
});

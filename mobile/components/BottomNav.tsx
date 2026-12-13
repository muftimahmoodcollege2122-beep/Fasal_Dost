// ─────────────────────────────────────────────────────────────────────────────
// mobile/components/BottomNav.tsx
// 5-button Bottom Navigation Bar matching src/components/BottomNav.tsx
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Home, History, Camera, User, Settings } from 'lucide-react-native';
import { Language, t } from '../utils/i18n';
import { useAppTheme } from '../utils/ThemeContext';

interface BottomNavProps {
  lang: Language;
  activeScreen: string;
  onNavigate: (screen: string, params?: any) => void;
  onTakePhoto: () => void;
}

export function BottomNav({
  lang,
  activeScreen,
  onNavigate,
  onTakePhoto,
}: BottomNavProps) {
  const { palette } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.bg, borderTopColor: palette.border },
      ]}
    >
      {/* 1. Home (Left) */}
      <TouchableOpacity
        style={styles.tabBtn}
        onPress={() => onNavigate('Home')}
        activeOpacity={0.75}
      >
        <Home
          size={18}
          color={activeScreen === 'Home' ? palette.text : palette.textMuted}
        />
        <Text
          style={[
            styles.tabLabel,
            { color: activeScreen === 'Home' ? palette.text : palette.textMuted },
          ]}
          numberOfLines={1}
        >
          {t('navHome', lang)}
        </Text>
      </TouchableOpacity>

      {/* 2. Scan History (Left) */}
      <TouchableOpacity
        style={styles.tabBtn}
        onPress={() => onNavigate('History')}
        activeOpacity={0.75}
      >
        <History
          size={18}
          color={activeScreen === 'History' ? palette.text : palette.textMuted}
        />
        <Text
          style={[
            styles.tabLabel,
            { color: activeScreen === 'History' ? palette.text : palette.textMuted },
          ]}
          numberOfLines={1}
        >
          {t('navHistory', lang)}
        </Text>
      </TouchableOpacity>

      {/* 3. Take Photo (Center) */}
      <TouchableOpacity
        style={styles.centerBtn}
        onPress={onTakePhoto}
        activeOpacity={0.85}
      >
        <View style={[styles.centerIconBox, { backgroundColor: palette.btnBg }]}>
          <Camera size={20} color={palette.btnText} />
        </View>
        <Text style={[styles.centerLabel, { color: palette.text }]} numberOfLines={1}>
          {t('takePhoto', lang)}
        </Text>
      </TouchableOpacity>

      {/* 4. Profile (Right) */}
      <TouchableOpacity
        style={styles.tabBtn}
        onPress={() => onNavigate('FarmerProfile', { onboarding: false })}
        activeOpacity={0.75}
      >
        <User
          size={18}
          color={activeScreen === 'FarmerProfile' ? palette.text : palette.textMuted}
        />
        <Text
          style={[
            styles.tabLabel,
            {
              color:
                activeScreen === 'FarmerProfile' ? palette.text : palette.textMuted,
            },
          ]}
          numberOfLines={1}
        >
          {t('tabProfile', lang)}
        </Text>
      </TouchableOpacity>

      {/* 5. Settings (Right) */}
      <TouchableOpacity
        style={styles.tabBtn}
        onPress={() => onNavigate('Settings')}
        activeOpacity={0.75}
      >
        <Settings
          size={18}
          color={activeScreen === 'Settings' ? palette.text : palette.textMuted}
        />
        <Text
          style={[
            styles.tabLabel,
            { color: activeScreen === 'Settings' ? palette.text : palette.textMuted },
          ]}
          numberOfLines={1}
        >
          {t('settings', lang)}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 10,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94a3b8',
  },
  centerBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingBottom: 2,
  },
  centerIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -14,
  },
  centerLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0f172a',
  },
});

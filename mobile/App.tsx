// ─────────────────────────────────────────────────────────────────────────────
// mobile/App.tsx
// FasalDost React Native & Expo Root App Navigator (Android & iOS)
// Exact 9-screen parity with Web src/App.tsx
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Alert,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Updates from 'expo-updates';

import { Language, isRTL } from './utils/i18n';
import { getLang, setLang, setImage } from './utils/store';

import { SplashScreen } from './screens/SplashScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { AuthScreen } from './screens/AuthScreen';
import { HomeScreen } from './screens/HomeScreen';
import { ScanScreen } from './screens/ScanScreen';
import { ResultScreen } from './screens/ResultScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { FarmerProfileScreen } from './screens/FarmerProfileScreen';
import { SettingsScreen } from './screens/SettingsScreen';

export interface NavigationState {
  screen: string;
  params: any;
}

export default function App() {
  const [lang, setLangState] = useState<Language>(() => getLang() || 'en');
  const [showSplash, setShowSplash] = useState(true);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem('fd_onboarding_completed') === 'true';
      }
    } catch {}
    return false;
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem('fd_auth_session') === 'true';
      }
    } catch {}
    return false;
  });

  const [selectedImage, setSelectedImage] = useState<{ uri: string | null; base64: string | null }>({
    uri: null,
    base64: null,
  });

  const [historyStack, setHistoryStack] = useState<NavigationState[]>([
    { screen: 'Home', params: {} },
  ]);

  useEffect(() => {
    async function checkForOtaUpdates() {
      if ((globalThis as any).__DEV__) return;
      try {
        const update = await Updates.checkForUpdateAsync();
        if (update.isAvailable) {
          await Updates.fetchUpdateAsync();
          Alert.alert('App Updated', 'New version downloaded. Restarting...', [
            { text: 'OK', onPress: () => Updates.reloadAsync() },
          ]);
        }
      } catch {}
    }
    checkForOtaUpdates();
  }, []);

  const currentNav = historyStack[historyStack.length - 1] || {
    screen: 'Home',
    params: {},
  };

  const navigate = (screen: string, params: any = {}) => {
    setHistoryStack((prev) => [...prev, { screen, params }]);
  };

  const goBack = () => {
    setHistoryStack((prev) => {
      if (prev.length <= 1) return prev;
      return prev.slice(0, prev.length - 1);
    });
  };

  const handleLanguageChange = (newLang: Language) => {
    setLangState(newLang);
    setLang(newLang);
  };

  const handleAuthSuccess = () => {
    setIsAuthenticated(true);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('fd_auth_session', 'true');
      }
    } catch {}
    setHistoryStack([{ screen: 'Home', params: {} }]);
  };

  const handleSignOut = () => {
    setIsAuthenticated(false);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('fd_auth_session');
      }
    } catch {}
    setHistoryStack([{ screen: 'Home', params: {} }]);
  };

  const handleOnboardingComplete = () => {
    setHasCompletedOnboarding(true);
    setIsAuthenticated(true);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('fd_onboarding_completed', 'true');
        localStorage.setItem('fd_auth_session', 'true');
      }
    } catch {}
    setHistoryStack([{ screen: 'Home', params: {} }]);
  };

  const handleSelectedPhoto = (dataUrl: string, base64: string) => {
    setImage(dataUrl, base64);
    setSelectedImage({ uri: dataUrl, base64 });
    setHistoryStack((prev) => {
      const top = prev[prev.length - 1];
      if (top?.screen === 'Scan') {
        return prev;
      }
      return [...prev, { screen: 'Scan', params: {} }];
    });
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.85,
        base64: true,
      });
      if (!result.canceled && result.assets[0]?.base64) {
        const dataUrl = `data:image/jpeg;base64,${result.assets[0].base64}`;
        handleSelectedPhoto(dataUrl, result.assets[0].base64);
      }
    } catch {
      Alert.alert('Image Selection', 'Could not open image library.');
    }
  };

  const captureImage = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Camera Permission', 'Please enable camera permission in device settings.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.85,
        base64: true,
      });
      if (!result.canceled && result.assets[0]?.base64) {
        const dataUrl = `data:image/jpeg;base64,${result.assets[0].base64}`;
        handleSelectedPhoto(dataUrl, result.assets[0].base64);
      }
    } catch {
      Alert.alert('Camera Error', 'Could not launch camera.');
    }
  };

  return (
    <SafeAreaView
      style={[
        styles.container,
        { direction: isRTL(lang) ? 'rtl' : 'ltr' } as any,
      ]}
    >
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />

      <View style={styles.screenArea}>
        {showSplash ? (
          <SplashScreen durationMs={3000} onFinish={() => setShowSplash(false)} />
        ) : !hasCompletedOnboarding ? (
          <OnboardingScreen
            currentLang={lang}
            onLanguageChange={handleLanguageChange}
            onComplete={handleOnboardingComplete}
          />
        ) : !isAuthenticated ? (
          <AuthScreen
            onSuccess={handleAuthSuccess}
            onSkip={handleAuthSuccess}
          />
        ) : (
          <>
            {currentNav.screen === 'Home' && (
              <HomeScreen
                lang={lang}
                onNavigate={navigate}
                onPickImage={pickImage}
                onCaptureImage={captureImage}
              />
            )}

            {currentNav.screen === 'Scan' && (
              <ScanScreen
                lang={lang}
                imageUri={selectedImage.uri}
                imageBase64={selectedImage.base64}
                onNavigate={navigate}
                onBack={goBack}
                onPickImage={pickImage}
                onCaptureImage={captureImage}
              />
            )}

            {currentNav.screen === 'Result' && (
              <ResultScreen
                lang={lang}
                result={currentNav.params?.result}
                cropName={currentNav.params?.cropName}
                fromHistory={currentNav.params?.fromHistory}
                onNavigate={navigate}
                onBack={goBack}
              />
            )}

            {currentNav.screen === 'History' && (
              <HistoryScreen
                lang={lang}
                onNavigate={navigate}
                onBack={goBack}
              />
            )}

            {currentNav.screen === 'FarmerProfile' && (
              <FarmerProfileScreen
                lang={lang}
                isOnboarding={currentNav.params?.onboarding}
                onNavigate={navigate}
                onBack={goBack}
                onSignOut={handleSignOut}
              />
            )}

            {currentNav.screen === 'Settings' && (
              <SettingsScreen
                lang={lang}
                onLanguageChange={handleLanguageChange}
                onNavigate={navigate}
                onBack={goBack}
                onSignOut={handleSignOut}
              />
            )}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  screenArea: {
    flex: 1,
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// src/App.tsx
// Root application component for FasalDost (Clean Monochrome Minimalist UI)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect, useRef } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Language, isRTL, normalizeLanguage, t } from './utils/i18n';
import { getLang, setLang, setImage, ThemeMode, getThemeMode, setThemeMode } from './utils/store';
import { auth, onAuthStateChanged, logOutUser, User } from './utils/firebase';
import { extractExifFromBytes } from '../shared/exif';
import { BottomNav } from './components/BottomNav';
import { SplashScreen } from './screens/SplashScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { AuthScreen } from './modules/auth';
import { HomeScreen, FarmerProfileScreen, SettingsScreen } from './modules/farmer';
import { ScanScreen, ResultScreen, HistoryScreen } from './modules/diagnostics';

interface NavigationState {
  screen: string;
  params: any;
}

// ── Error Boundary ───────────────────────────────────────────────────────────
class ErrorBoundary extends React.Component<
  { children: React.ReactNode; lang: Language },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode; lang: Language }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[FasalDost ErrorBoundary]', error, info);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      const activeLang = this.props.lang || getLang();
      return (
        <div
          dir={isRTL(activeLang) ? 'rtl' : 'ltr'}
          className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center text-slate-900"
        >
          <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mb-4 text-slate-900">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900 mb-2">
            {t('somethingWrong', activeLang)}
          </h2>
          <p className="text-xs text-slate-500 mb-6 max-w-xs leading-relaxed">
            {t('unexpectedErrorRetry', activeLang)}
          </p>
          <button
            onClick={this.handleRetry}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs active:scale-[0.98] transition-all cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{t('retryBtn', activeLang)}</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [lang, setLangState] = useState<Language>(() => {
    return normalizeLanguage(getLang());
  });
  const [showSplash, setShowSplash] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean>(() => {
    return localStorage.getItem('fd_onboarding_completed') === 'true';
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('fd_auth_session') === 'true';
  });

  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getThemeMode());

  const handleLanguageChange = (newLang: Language) => {
    const normalized = normalizeLanguage(newLang);
    setLangState(normalized);
    setLang(normalized);
  };

  const handleThemeChange = (mode: ThemeMode) => {
    setThemeModeState(mode);
    setThemeMode(mode);
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.documentElement.dir = isRTL(lang) ? 'rtl' : 'ltr';
    }
  }, [lang]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', themeMode === 'dark');
      document.documentElement.dataset.theme = themeMode;
    }
  }, [themeMode]);

  const [historyStack, setHistoryStack] = useState<NavigationState[]>([
    { screen: 'Home', params: {} },
  ]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
        setIsAuthenticated(true);
        localStorage.setItem('fd_auth_session', 'true');
      }
    });
    return () => unsubscribe();
  }, []);

  const currentNav = historyStack[historyStack.length - 1] || {
    screen: 'Home',
    params: {},
  };

  const navCameraInputRef = useRef<HTMLInputElement>(null);

  const navigate = (screen: string, params: any = {}) => {
    setHistoryStack((prev) => {
      const top = prev[prev.length - 1];
      if (
        top &&
        top.screen === screen &&
        JSON.stringify(top.params || {}) === JSON.stringify(params || {})
      ) {
        return prev;
      }
      return [...prev, { screen, params }];
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavCameraChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    let exif = null;
    try {
      const buf = await file.arrayBuffer();
      exif = extractExifFromBytes(new Uint8Array(buf));
    } catch {}

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(',')[1] || '';
      setImage(dataUrl, base64, exif);
      navigate('Scan');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const goBack = () => {
    setHistoryStack((prev) => {
      if (prev.length <= 1) return prev;
      return prev.slice(0, prev.length - 1);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthSuccess = () => {
    setIsAuthenticated(true);
    localStorage.setItem('fd_auth_session', 'true');
    setHistoryStack([{ screen: 'Home', params: {} }]);
  };

  const handleSignOut = async () => {
    await logOutUser();
    setIsAuthenticated(false);
    localStorage.removeItem('fd_auth_session');
    setHistoryStack([{ screen: 'Home', params: {} }]);
  };

  return (
    <ErrorBoundary lang={lang}>
      <div
        dir={isRTL(lang) ? 'rtl' : 'ltr'}
        className="min-h-screen bg-slate-50 text-slate-900 flex flex-col"
      >
        {/* 3-Second Launch Splash Screen */}
        {showSplash && (
          <SplashScreen
            lang={lang}
            durationMs={3000}
            onFinish={() => setShowSplash(false)}
          />
        )}

        {/* Mobile-first Centered Container */}
        <div className="w-full max-w-md mx-auto flex-1 flex flex-col relative bg-white min-h-screen sm:border-x sm:border-slate-200/80">
          <div className="flex-1 p-4 flex flex-col">
            {!showSplash && !hasCompletedOnboarding ? (
              <OnboardingScreen
                currentLang={lang}
                onLanguageChange={handleLanguageChange}
                onComplete={() => {
                  setHasCompletedOnboarding(true);
                  setIsAuthenticated(true);
                  setHistoryStack([{ screen: 'Home', params: {} }]);
                }}
              />
            ) : !showSplash && !isAuthenticated ? (
              <AuthScreen
                lang={lang}
                onSuccess={handleAuthSuccess}
                onSkip={handleAuthSuccess}
              />
            ) : (
              <>
                {currentNav.screen === 'Home' && (
                  <HomeScreen lang={lang} onNavigate={navigate} />
                )}

                {currentNav.screen === 'Scan' && (
                  <ScanScreen
                    lang={lang}
                    onNavigate={navigate}
                    onBack={goBack}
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
                    themeMode={themeMode}
                    onThemeChange={handleThemeChange}
                    onLanguageChange={handleLanguageChange}
                    onNavigate={navigate}
                    onBack={goBack}
                    onSignOut={handleSignOut}
                  />
                )}
              </>
            )}
          </div>

          {!showSplash &&
            hasCompletedOnboarding &&
            isAuthenticated &&
            (currentNav.screen === 'Home' ||
              currentNav.screen === 'History' ||
              currentNav.screen === 'Settings' ||
              (currentNav.screen === 'FarmerProfile' && !currentNav.params?.onboarding)) && (
              <>
                <input
                  ref={navCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleNavCameraChange}
                />
                <BottomNav
                  lang={lang}
                  activeScreen={currentNav.screen}
                  onNavigate={navigate}
                  onTakePhoto={() => navCameraInputRef.current?.click()}
                />
              </>
            )}
        </div>
      </div>
    </ErrorBoundary>
  );
}

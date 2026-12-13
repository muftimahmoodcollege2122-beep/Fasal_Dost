// ─────────────────────────────────────────────────────────────────────────────
// src/screens/SplashScreen.tsx
// Minimalist launch splash screen (Clean Monochrome Black & White)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useState } from 'react';
import { Sprout } from 'lucide-react';
import { Language, t } from '../utils/i18n';

interface SplashScreenProps {
  lang?: Language;
  onFinish: () => void;
  durationMs?: number; // default 3000ms (3 seconds)
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  lang = 'en',
  onFinish,
  durationMs = 3000,
}) => {
  const [fading, setFading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const animTimer = setTimeout(() => {
      setMounted(true);
    }, 60);

    const fadeTimer = setTimeout(() => {
      setFading(true);
    }, Math.max(0, durationMs - 450));

    const endTimer = setTimeout(() => {
      onFinish();
    }, durationMs);

    return () => {
      clearTimeout(animTimer);
      clearTimeout(fadeTimer);
      clearTimeout(endTimer);
    };
  }, [durationMs, onFinish]);

  return (
    <div
      className={`fixed inset-0 z-50 bg-white flex flex-col items-center justify-center p-8 transition-opacity duration-500 ease-out select-none ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Central Animated Brand & Logo */}
      <div className="flex flex-col items-center text-center">
        <div className="relative mb-6">
          <div
            className={`absolute -inset-3 rounded-[28px] bg-slate-100 transition-all duration-1000 ease-out ${
              mounted ? 'scale-110 opacity-100' : 'scale-75 opacity-0'
            }`}
          />

          <div
            className={`relative w-24 h-24 rounded-3xl bg-slate-900 shadow-lg flex items-center justify-center transform transition-all duration-700 ease-out ${
              mounted
                ? 'scale-100 opacity-100 translate-y-0 rotate-0'
                : 'scale-50 opacity-0 translate-y-6 -rotate-6'
            }`}
          >
            <Sprout className="w-12 h-12 text-white" strokeWidth={2.2} />
          </div>
        </div>

        <h1
          className={`text-3xl font-extrabold text-slate-900 tracking-tight transition-all duration-700 delay-150 transform ${
            mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
          }`}
        >
          {t('appName', lang)}
        </h1>

        <p
          className={`text-xs font-semibold text-slate-500 mt-2 tracking-wide transition-all duration-700 delay-300 transform ${
            mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
          }`}
        >
          {t('tagline', lang)}
        </p>
      </div>
    </div>
  );
};

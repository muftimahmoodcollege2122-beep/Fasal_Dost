// ─────────────────────────────────────────────────────────────────────────────
// src/components/BottomNav.tsx
// 5-button Bottom Navigation Bar (Home, History, Take Photo, Profile, Settings)
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Home, History, Camera, User, Settings } from 'lucide-react';
import { Language, t } from '../utils/i18n';

interface BottomNavProps {
  lang: Language;
  activeScreen: string;
  onNavigate: (screen: string, params?: any) => void;
  onTakePhoto: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  lang,
  activeScreen,
  onNavigate,
  onTakePhoto,
}) => {
  return (
    <nav
      aria-label="Bottom Navigation"
      className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-sm border-t border-slate-200 px-2 pt-2 pb-2.5"
    >
      <div className="grid grid-cols-5 items-end gap-1">
        {/* 1. Home (Left) */}
        <button
          type="button"
          onClick={() => onNavigate('Home')}
          aria-label={t('navHome', lang)}
          className={`flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition-colors cursor-pointer ${
            activeScreen === 'Home'
              ? 'text-slate-900'
              : 'text-slate-400 hover:text-slate-700'
          }`}
        >
          <Home className="w-[18px] h-[18px] shrink-0" />
          <span className="text-[10px] font-bold leading-none truncate max-w-full px-0.5">
            {t('navHome', lang)}
          </span>
        </button>

        {/* 2. Scan History (Left) */}
        <button
          type="button"
          onClick={() => onNavigate('History')}
          aria-label={t('history', lang)}
          className={`flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition-colors cursor-pointer ${
            activeScreen === 'History'
              ? 'text-slate-900'
              : 'text-slate-400 hover:text-slate-700'
          }`}
        >
          <History className="w-[18px] h-[18px] shrink-0" />
          <span className="text-[10px] font-bold leading-none truncate max-w-full px-0.5">
            {t('navHistory', lang)}
          </span>
        </button>

        {/* 3. Take Photo (Center) */}
        <button
          type="button"
          onClick={onTakePhoto}
          aria-label={t('takePhoto', lang)}
          className="flex flex-col items-center justify-center gap-1 pb-0.5 cursor-pointer group"
        >
          <div className="w-11 h-11 rounded-2xl bg-slate-900 group-hover:bg-slate-800 group-active:scale-95 text-white flex items-center justify-center shadow-sm -mt-3 transition-all">
            <Camera className="w-5 h-5" />
          </div>
          <span className="text-[10px] font-extrabold text-slate-900 leading-none truncate max-w-full px-0.5">
            {t('takePhoto', lang)}
          </span>
        </button>

        {/* 4. Profile (Right) */}
        <button
          type="button"
          onClick={() => onNavigate('FarmerProfile', { onboarding: false })}
          aria-label={t('farmerProfile', lang)}
          className={`flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition-colors cursor-pointer ${
            activeScreen === 'FarmerProfile'
              ? 'text-slate-900'
              : 'text-slate-400 hover:text-slate-700'
          }`}
        >
          <User className="w-[18px] h-[18px] shrink-0" />
          <span className="text-[10px] font-bold leading-none truncate max-w-full px-0.5">
            {t('tabProfile', lang)}
          </span>
        </button>

        {/* 5. Settings (Right) */}
        <button
          type="button"
          onClick={() => onNavigate('Settings')}
          aria-label={t('settings', lang)}
          className={`flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition-colors cursor-pointer ${
            activeScreen === 'Settings'
              ? 'text-slate-900'
              : 'text-slate-400 hover:text-slate-700'
          }`}
        >
          <Settings className="w-[18px] h-[18px] shrink-0" />
          <span className="text-[10px] font-bold leading-none truncate max-w-full px-0.5">
            {t('settings', lang)}
          </span>
        </button>
      </div>
    </nav>
  );
};

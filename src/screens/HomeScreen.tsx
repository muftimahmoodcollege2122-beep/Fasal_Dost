// ─────────────────────────────────────────────────────────────────────────────
// src/screens/HomeScreen.tsx
// Main Landing Screen for FasalDost (Clean Monochrome Minimalist Design)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useRef, useState, useEffect } from 'react';
import {
  History,
  Settings,
  Sprout,
  Camera,
  Image as ImageIcon,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { Language, t } from '../utils/i18n';
import { setImage, getFarmerProfile, isProfileComplete } from '../utils/store';

interface HomeScreenProps {
  lang: Language;
  onNavigate: (screen: string, params?: any) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  lang,
  onNavigate,
}) => {
  const [farmerName, setFarmerName] = useState('');
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(',')[1] || '';
      setImage(dataUrl, base64);
      onNavigate('Scan');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col min-h-full pb-6 space-y-5">
      {/* Hidden file inputs for Camera and Gallery */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Top Bar */}
      <div className="flex items-center justify-between py-1.5 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center font-extrabold text-xs">
            FD
          </div>
          <div>
            <span className="text-sm font-extrabold text-slate-900 block leading-none">
              {t('appName', lang)}
            </span>
            <span className="text-[10px] font-semibold text-slate-400 block mt-0.5">
              {t('agritechAi', lang)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate('History')}
            title={t('history', lang)}
            className="w-10 h-10 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
          >
            <History className="w-4 h-4" />
          </button>

          <button
            onClick={() => onNavigate('Settings')}
            title="Settings & Farmer Profile"
            className="w-10 h-10 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hero Card */}
      <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Sprout className="w-5 h-5 text-slate-900" />
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              {t('appName', lang)}
            </h1>
          </div>

          {farmerName && (
            <p className="text-xs font-bold text-slate-700 mb-1">
              {t('welcomeBack', lang)}, {farmerName}
            </p>
          )}

          <p className="text-xs text-slate-500 leading-relaxed">
            {t('subtitle', lang)}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            onClick={() => cameraInputRef.current?.click()}
            className="w-full h-12 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>{t('takePhoto', lang)}</span>
          </button>

          <button
            onClick={() => galleryInputRef.current?.click()}
            className="w-full h-12 px-5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-slate-700 shrink-0" />
            <span>{t('uploadPhoto', lang)}</span>
          </button>
        </div>
      </div>

      {/* How It Works Card */}
      <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50 space-y-4">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
          {t('howItWorks', lang)}
        </h2>

        <div className="space-y-3.5">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-slate-900">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">{t('step1Title', lang)}</p>
              <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">{t('step1Desc', lang)}</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-slate-900">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">{t('step2Title', lang)}</p>
              <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">{t('step2Desc', lang)}</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-slate-900">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">{t('step3Title', lang)}</p>
              <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">{t('step3Desc', lang)}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

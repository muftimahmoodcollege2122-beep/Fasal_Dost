// ─────────────────────────────────────────────────────────────────────────────
// src/screens/ScanScreen.tsx
// Crop selector & AI disease detection trigger screen (Clean Black & White)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  Sparkles,
  Camera,
  RefreshCw,
  Sprout,
  ChevronDown,
  AlertCircle,
  X,
} from 'lucide-react';
import { Language, t, getLocalizedCrops } from '../utils/i18n';
import { getImage, setImage } from '../utils/store';
import { detectDisease } from '../utils/api';
import { extractExifFromBytes, ExtractedExifMetadata } from '../../shared/exif';

interface ScanScreenProps {
  lang: Language;
  onNavigate: (screen: string, params?: any) => void;
  onBack: () => void;
}

export const ScanScreen: React.FC<ScanScreenProps> = ({
  lang,
  onNavigate,
  onBack,
}) => {
  const initialImg = getImage();
  const [imageUri, setImageUri] = useState<string | null>(initialImg.uri);
  const [imageBase64, setImageBase64] = useState<string | null>(initialImg.base64);
  const [exifData, setExifData] = useState<ExtractedExifMetadata | null>(initialImg.exif);

  const [cropInput, setCropInput] = useState('');
  const [cropModalOpen, setCropModalOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorType, setErrorType] = useState<'unclear' | 'non_plant' | 'general' | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleRetakeImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg('');
    setErrorType(null);

    let extracted: ExtractedExifMetadata | null = null;
    try {
      const buf = await file.arrayBuffer();
      extracted = extractExifFromBytes(new Uint8Array(buf));
    } catch {}

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(',')[1] || '';
      setImage(dataUrl, base64, extracted);
      setImageUri(dataUrl);
      setImageBase64(base64);
      setExifData(extracted);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDetect = async () => {
    if (!imageUri || !imageBase64) {
      setErrorMsg(t('noImage', lang));
      setErrorType('general');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setErrorType(null);

    try {
      const hasExifGps = exifData?.latitude != null && exifData?.longitude != null;
      const result = await detectDisease(imageBase64, cropInput, lang, {
        location: exifData
          ? {
              latitude: hasExifGps ? exifData.latitude! : undefined,
              longitude: hasExifGps ? exifData.longitude! : undefined,
              accuracyMeters: exifData.accuracyMeters ?? undefined,
              imageCapturedAt: exifData.imageCapturedAt ?? undefined,
              originalTimezoneOffset: exifData.originalTimezoneOffset ?? undefined,
              locationSource: hasExifGps ? 'image_exif_gps' : 'unavailable',
              userConsented: hasExifGps,
              exifMetadataPreserved: {
                exifPresent: exifData.exifPresent,
                hasGps: exifData.hasGps,
                cameraMake: exifData.cameraMake ?? null,
                cameraModel: exifData.cameraModel ?? null,
                altitudeMeters: exifData.altitudeMeters ?? null,
                imageCapturedAt: exifData.imageCapturedAt ?? null,
                originalTimezoneOffset: exifData.originalTimezoneOffset ?? null,
              },
            }
          : undefined,
      });
      onNavigate('Result', { result, cropName: cropInput });
    } catch (err: any) {
      if (
        err.code === 'UNCLEAR_IMAGE' ||
        err.message === 'UNCLEAR_IMAGE' ||
        err.message?.toLowerCase().includes('clear') ||
        err.message?.toLowerCase().includes('blurry')
      ) {
        setErrorType('unclear');
        setErrorMsg(err.message || t('imageBlurry', lang));
      } else if (
        err.code === 'NON_PLANT_IMAGE' ||
        err.message === 'NON_PLANT_IMAGE' ||
        err.message?.toLowerCase().includes('plant')
      ) {
        setErrorType('non_plant');
        setErrorMsg(err.message || t('imageNotPlant', lang));
      } else {
        setErrorType('general');
        setErrorMsg(err.message || t('networkError', lang));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-full pb-8 space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleRetakeImage}
      />

      {/* Header */}
      <div className="flex items-center justify-between py-2 border-b border-slate-100 pb-3">
        <button
          onClick={onBack}
          className="w-10 h-10 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
        </button>

        <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-slate-900" />
          <span>{t('analyzeBtn', lang)}</span>
        </h2>

        <div className="w-10" />
      </div>

      {/* Crop Image Preview */}
      {imageUri ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 h-52 w-full cursor-pointer group"
        >
          <img
            src={imageUri}
            alt="Crop sample"
            className="w-full h-full object-cover"
          />
          <div className="absolute bottom-0 inset-x-0 bg-slate-900/85 py-2 flex items-center justify-center gap-1.5 text-white text-xs font-semibold">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t('tapToChange', lang)}</span>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="h-44 rounded-2xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-center gap-2 p-4 hover:bg-slate-100 transition-all cursor-pointer"
        >
          <Camera className="w-8 h-8 text-slate-400" />
          <p className="text-xs text-slate-500 max-w-xs">{t('noImage', lang)}</p>
        </button>
      )}

      {/* Error Banner */}
      {errorMsg && (
        <div className="p-3.5 rounded-2xl border border-slate-300 bg-slate-50 text-slate-900">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <AlertCircle className="w-4 h-4" />
            </div>
            <div className="flex-1">
              <h4 className="text-xs font-black uppercase text-slate-900 mb-1">
                {errorType === 'unclear'
                  ? t('imageNotClearTitle', lang)
                  : errorType === 'non_plant'
                  ? t('nonPlantDetected', lang)
                  : t('noticeTitle', lang)}
              </h4>
              <p className="text-xs font-semibold text-slate-700 leading-relaxed mb-2.5">
                {errorMsg}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-xs cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{t('retakeClearPhoto', lang)}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Crop Selector Card */}
      <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
        <label className="block text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
          <Sprout className="w-4 h-4 text-slate-800" />
          <span>{t('selectCrop', lang)}</span>
        </label>

        <button
          type="button"
          onClick={() => setCropModalOpen(true)}
          className="w-full flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 cursor-pointer"
        >
          <span className={cropInput ? 'text-slate-900 font-semibold' : 'text-slate-400'}>
            {cropInput || t('cropHint', lang)}
          </span>
          <ChevronDown className="w-4 h-4 text-slate-400" />
        </button>

        <p className="text-xs text-slate-500">{t('typeManually', lang)}</p>

        <input
          type="text"
          value={cropInput}
          onChange={(e) => setCropInput(e.target.value)}
          placeholder={t('cropHint', lang)}
          className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-slate-900"
        />
      </div>

      {/* Detect Button */}
      <button
        onClick={handleDetect}
        disabled={loading}
        className="w-full py-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-base transition-all active:scale-[0.98] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
      >
        {loading ? (
          <>
            <RefreshCw className="animate-spin h-4 w-4 text-white" />
            <span>{t('analyzing', lang)}...</span>
          </>
        ) : (
          <div className="inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4" />
            <span>{t('analyzeBtn', lang)}</span>
          </div>
        )}
      </button>

      {/* Crop Selection Modal */}
      {cropModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex flex-col justify-end p-0 sm:items-center sm:justify-center sm:p-4">
          <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[75vh] flex flex-col p-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-2">
              <h3 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                <Sprout className="w-4 h-4 text-slate-800" />
                <span>{t('selectCrop', lang)}</span>
              </h3>
              <button
                onClick={() => setCropModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto divide-y divide-slate-100">
              {getLocalizedCrops(lang).map((crop) => (
                <button
                  key={crop.en}
                  onClick={() => {
                    setCropInput(crop.name || crop.en);
                    setCropModalOpen(false);
                  }}
                  className="w-full py-3 px-2.5 text-left rtl:text-right text-sm text-slate-900 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                >
                  <span className="font-semibold text-slate-900">
                    {crop.name || crop.en}
                  </span>
                  <span className="text-xs text-slate-400">{t('selectBtn', lang)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

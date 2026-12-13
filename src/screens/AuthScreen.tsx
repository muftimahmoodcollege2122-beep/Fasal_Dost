// ─────────────────────────────────────────────────────────────────────────────
// src/screens/AuthScreen.tsx
// FasalDost Real Email OTP Registration & Sign In (Clean Black & White)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect } from 'react';
import {
  Mail,
  Lock,
  Phone,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Sprout,
  ArrowLeft,
  UserPlus,
  LogIn,
  Send,
} from 'lucide-react';
import {
  signInWithGoogle,
  signInWithEmail,
  resetPassword,
} from '../utils/firebase';
import { getFarmerProfile, saveFarmerProfile } from '../utils/store';
import { apiClient } from '../shared/services/apiClient';
import { Language, t } from '../utils/i18n';

interface AuthScreenProps {
  lang?: Language;
  onSuccess: () => void;
  onSkip?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  lang = 'en',
  onSuccess,
  onSkip,
}) => {
  const [mode, setMode] = useState<'register' | 'signin'>('register');

  // Registration Form Fields
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // Mandatory Email OTP Verification State
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  // Sign In Form Fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [isForgotPassword, setIsForgotPassword] = useState(false);

  // UI Status
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    let interval: any = null;
    if (resendTimer > 0) {
      interval = setInterval(() => setResendTimer((tm) => tm - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setGoogleLoading(true);

    try {
      const user = await signInWithGoogle();
      if (user) {
        const existing = await getFarmerProfile();
        await saveFarmerProfile({
          name: user.displayName || existing?.name || 'Farmer',
          phone: user.phoneNumber || existing?.phone || '',
          countryCode: existing?.countryCode ?? null,
          province: existing?.province || '',
          division: existing?.division || '',
          district: existing?.district || '',
          tehsil: existing?.tehsil || '',
          landSize: existing?.landSize || '',
          crops: existing?.crops || [],
          savedAt: new Date().toISOString(),
        });
        onSuccess();
      }
    } catch (err: any) {
      console.warn('Google sign-in error:', err);
      if (err.code === 'auth/popup-closed-by-user') {
        setErrorMsg(t('errGooglePopup', lang));
      } else {
        setErrorMsg(err.message || t('errGoogleFail', lang));
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSendEmailOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (!firstName.trim()) {
      setErrorMsg(t('errFirstName', lang));
      return;
    }
    if (!lastName.trim()) {
      setErrorMsg(t('errLastName', lang));
      return;
    }
    if (!regEmail.trim() || !regEmail.includes('@')) {
      setErrorMsg(t('errEmail', lang));
      return;
    }
    if (!regPhone.trim()) {
      setErrorMsg(t('errPhone', lang));
      return;
    }
    if (!regPassword || regPassword.length < 6) {
      setErrorMsg(t('errPassword', lang));
      return;
    }

    setLoading(true);

    try {
      const fullName = [firstName.trim(), middleName.trim(), lastName.trim()]
        .filter(Boolean)
        .join(' ');

      await apiClient.auth.sendEmailOtp(regEmail.trim(), fullName);

      setIsVerifyingOtp(true);
      setResendTimer(60);
      setInfoMsg(`${t('infoOtpSent', lang)} (${regEmail.trim()})`);
    } catch (err: any) {
      console.error('Send email OTP error:', err);
      setErrorMsg(err.message || t('errSendOtp', lang));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanCode = enteredOtp.trim().replace(/\D/g, '');
    if (!cleanCode || cleanCode.length !== 6) {
      setErrorMsg(t('errOtpCode', lang));
      return;
    }

    setLoading(true);

    try {
      const fullName = [firstName.trim(), middleName.trim(), lastName.trim()]
        .filter(Boolean)
        .join(' ');

      const registeredUser = await apiClient.auth.register({
        firstName: firstName.trim(),
        middleName: middleName.trim() || undefined,
        lastName: lastName.trim(),
        email: regEmail.trim(),
        phone: regPhone.trim(),
        password: regPassword,
        otp: cleanCode,
      });

      const uid = registeredUser.uid || `farmer_user_${Date.now()}`;
      localStorage.setItem('fd_farmer_id_v1', uid);

      const existing = await getFarmerProfile();
      await saveFarmerProfile({
        name: fullName,
        phone: regPhone.trim(),
        countryCode: existing?.countryCode ?? null,
        savedAt: new Date().toISOString(),
      });

      setInfoMsg(t('infoAccountVerified', lang));
      setTimeout(() => {
        onSuccess();
      }, 500);
    } catch (err: any) {
      console.error('Registration OTP verification error:', err);
      setErrorMsg(err.message || t('errOtpVerify', lang));
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (!loginEmail.trim()) {
      setErrorMsg(t('errEmail', lang));
      return;
    }

    if (isForgotPassword) {
      setLoading(true);
      try {
        await resetPassword(loginEmail.trim());
        setInfoMsg(t('errResetSent', lang));
        setIsForgotPassword(false);
      } catch {
        setInfoMsg(t('errResetGeneric', lang));
        setIsForgotPassword(false);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!loginPassword) {
      setErrorMsg(t('errEnterPassword', lang));
      return;
    }

    setLoading(true);

    try {
      let signedIn = false;
      try {
        const user = await signInWithEmail(loginEmail.trim(), loginPassword);
        if (user) {
          signedIn = true;
        }
      } catch (fbErr: any) {
        console.warn('Firebase sign in check, checking PostgreSQL database:', fbErr);
      }

      if (signedIn) {
        onSuccess();
        return;
      }

      const dbUser = await apiClient.auth.login(loginEmail.trim(), loginPassword);
      if (dbUser && dbUser.uid) {
        localStorage.setItem('fd_farmer_id_v1', dbUser.uid);
        const existing = await getFarmerProfile();
        await saveFarmerProfile({
          name: dbUser.displayName || existing?.name || 'Farmer',
          phone: dbUser.phone || existing?.phone || '',
          countryCode: existing?.countryCode ?? null,
          province: existing?.province || '',
          savedAt: new Date().toISOString(),
        });
        onSuccess();
      } else {
        setErrorMsg(t('errInvalidCreds', lang));
      }
    } catch (err: any) {
      console.warn('Sign in error:', err);
      setErrorMsg(err.message || t('errInvalidCreds', lang));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-full justify-between pb-6 pt-2 select-none">
      <div>
        {isVerifyingOtp && mode === 'register' && (
          <button
            onClick={() => {
              setIsVerifyingOtp(false);
              setEnteredOtp('');
              setErrorMsg('');
              setInfoMsg('');
            }}
            className="w-10 h-10 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 active:scale-95 mb-3 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          </button>
        )}

        <div className="flex flex-col items-center text-center mt-1 mb-5">
          <div className="w-14 h-14 rounded-2xl bg-slate-900 shadow-xs flex items-center justify-center mb-3 text-white">
            <Sprout className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
            {t('appName', lang)}
          </h1>
          <p className="text-xs font-medium text-slate-500 mt-0.5">
            {t('authSubtitle', lang)}
          </p>
        </div>

        {/* Mode Toggle Tabs */}
        <div className="flex p-1 bg-slate-100 rounded-xl mb-5 border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setIsVerifyingOtp(false);
              setErrorMsg('');
              setInfoMsg('');
            }}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{t('registrationTab', lang)}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setIsForgotPassword(false);
              setErrorMsg('');
              setInfoMsg('');
            }}
            className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'signin'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{t('signInTab', lang)}</span>
          </button>
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl border border-slate-300 bg-slate-100 text-slate-900 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-slate-900 shrink-0" />
            <span className="leading-snug">{errorMsg}</span>
          </div>
        )}

        {/* Info Banner */}
        {infoMsg && (
          <div className="mb-4 p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-slate-900 shrink-0" />
            <span className="leading-snug">{infoMsg}</span>
          </div>
        )}

        {/* OPTION 1: REGISTRATION */}
        {mode === 'register' && (
          <div>
            {!isVerifyingOtp ? (
              <form onSubmit={handleSendEmailOtp} className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1 truncate">
                      {t('firstNameLabel', lang)}
                    </label>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder={t('firstNamePH', lang)}
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 text-xs font-semibold focus:outline-hidden focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1 truncate">
                      {t('middleNameLabel', lang)}
                    </label>
                    <input
                      type="text"
                      value={middleName}
                      onChange={(e) => setMiddleName(e.target.value)}
                      placeholder={t('middleNamePH', lang)}
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 text-xs font-medium focus:outline-hidden focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1 truncate">
                      {t('lastNameLabel', lang)}
                    </label>
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder={t('lastNamePH', lang)}
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 text-xs font-semibold focus:outline-hidden focus:border-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t('emailOtpLabel', lang)}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 rtl:left-auto rtl:right-3 top-3" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder={t('emailOtpPH', lang)}
                      className="w-full h-10 pl-9 pr-3 rtl:pl-3 rtl:pr-9 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 text-xs font-semibold focus:outline-hidden focus:border-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t('phoneReqLabel', lang)}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 rtl:left-auto rtl:right-3 top-3" />
                    <input
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder={t('phonePH', lang)}
                      className="w-full h-10 pl-9 pr-3 rtl:pl-3 rtl:pr-9 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 text-xs font-semibold focus:outline-hidden focus:border-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t('passwordReqLabel', lang)}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 rtl:left-auto rtl:right-3 top-3" />
                    <input
                      type="password"
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder={t('passwordMinPH', lang)}
                      className="w-full h-10 pl-9 pr-3 rtl:pl-3 rtl:pr-9 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 text-xs font-semibold focus:outline-hidden focus:border-slate-900"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 mt-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>{t('sendEmailCodeBtn', lang)}</span>
                      <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtpAndRegister} className="space-y-4">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-slate-900 shrink-0" />
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {regEmail}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsVerifyingOtp(false);
                      setEnteredOtp('');
                    }}
                    className="text-xs font-bold text-slate-700 hover:underline cursor-pointer shrink-0"
                  >
                    {t('changeBtn', lang)}
                  </button>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-slate-900 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-xs text-slate-900">{t('otpSentTitle', lang)}</p>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      {t('otpSentDescPrefix', lang)} <strong className="text-slate-900">{regEmail}</strong>. {t('otpSentDescSuffix', lang)}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 text-center">
                    {t('enter6DigitLabel', lang)}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={enteredOtp}
                    onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="• • • • • •"
                    autoFocus
                    required
                    dir="ltr"
                    className="w-full h-14 px-4 text-center text-2xl font-extrabold tracking-[0.35em] rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 focus:outline-hidden focus:border-slate-900"
                  />
                  <p className="text-[11px] text-slate-500 mt-2 text-center">
                    {t('enter6DigitHint', lang)}
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading || enteredOtp.trim().length !== 6}
                  className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4 text-white" />
                      <span>{t('verifyCompleteBtn', lang)}</span>
                    </>
                  )}
                </button>

                <div className="text-center pt-1">
                  {resendTimer > 0 ? (
                    <p className="text-xs text-slate-500 font-medium">
                      {t('resendIn', lang)} <span className="font-bold text-slate-900">{resendTimer}s</span>
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendEmailOtp()}
                      disabled={loading}
                      className="text-xs font-bold text-slate-900 hover:underline flex items-center justify-center gap-1.5 mx-auto cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t('resendCodeBtn', lang)}</span>
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        )}

        {/* OPTION 2: SIGN IN */}
        {mode === 'signin' && (
          <form onSubmit={handleSignIn} className="space-y-3.5">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || loading}
              className="google-auth-btn w-full flex items-center justify-center gap-2.5 h-11 px-4 rounded-xl border font-semibold text-xs transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60"
            >
              {googleLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin text-[#4285F4]" />
              ) : (
                <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
              )}
              <span>{t('continueWithGoogle', lang)}</span>
            </button>

            <div className="relative flex py-1 items-center">
              <div className="grow border-t border-slate-200"></div>
              <span className="shrink mx-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                {t('orSignInEmail', lang)}
              </span>
              <div className="grow border-t border-slate-200"></div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {t('emailAddressLabel', lang)}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 rtl:left-auto rtl:right-3 top-3" />
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder={t('emailOtpPH', lang)}
                  className="w-full h-10 pl-9 pr-3 rtl:pl-3 rtl:pr-9 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 text-xs font-medium focus:outline-hidden focus:border-slate-900"
                />
              </div>
            </div>

            {!isForgotPassword && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    {t('passwordLabel', lang)}
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsForgotPassword(true)}
                    className="text-[11px] font-bold text-slate-600 hover:underline cursor-pointer"
                  >
                    {t('forgotPassword', lang)}
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 rtl:left-auto rtl:right-3 top-3" />
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-10 pl-9 pr-3 rtl:pl-3 rtl:pr-9 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 text-xs font-medium focus:outline-hidden focus:border-slate-900"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : isForgotPassword ? (
                <span>{t('sendResetBtn', lang)}</span>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>{t('signInBtn', lang)}</span>
                </>
              )}
            </button>

            {isForgotPassword && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => setIsForgotPassword(false)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-900 hover:underline cursor-pointer"
                >
                  {t('backToSignIn', lang)}
                </button>
              </div>
            )}
          </form>
        )}
      </div>

      {onSkip && (
        <div className="mt-5 flex flex-col items-center">
          <button
            type="button"
            onClick={onSkip}
            className="px-5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-all cursor-pointer"
          >
            {t('continueGuest', lang)}
          </button>
        </div>
      )}
    </div>
  );
};

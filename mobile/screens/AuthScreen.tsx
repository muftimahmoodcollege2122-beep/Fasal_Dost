// ─────────────────────────────────────────────────────────────────────────────
// mobile/screens/AuthScreen.tsx
// FasalDost Real Email OTP Registration & Sign In (Clean Black & White)
// Identical to src/screens/AuthScreen.tsx
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import {
  Mail,
  Lock,
  Phone,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Sprout,
  ArrowLeft,
  UserPlus,
  LogIn,
  Send,
} from 'lucide-react-native';
import { Language, t } from '../utils/i18n';
import { mobileApi } from '../utils/api';
import { signInWithGoogle } from '../utils/firebase';
import {
  getFarmerProfile,
  saveFarmerProfile,
  setFarmerUniqueId,
  setRegisteredEmail,
} from '../utils/store';
import { useAppTheme } from '../utils/ThemeContext';

export function AuthScreen({
  lang = 'en',
  onSuccess,
  onSkip,
}: {
  lang?: Language;
  onSuccess: () => void;
  onSkip?: () => void;
}) {
  const { palette } = useAppTheme();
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
    let interval: ReturnType<typeof setInterval> | null = null;
    if (resendTimer > 0) {
      interval = setInterval(() => setResendTimer((t) => t - 1), 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [resendTimer]);

  const handleSendEmailOtp = async () => {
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
      await mobileApi.auth.sendEmailOtp(regEmail.trim(), fullName);
      setIsVerifyingOtp(true);
      setResendTimer(60);
      setInfoMsg(t('infoOtpSent', lang));
    } catch (err: any) {
      setErrorMsg(err?.message || t('errSendOtp', lang));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpAndRegister = async () => {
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

      const registeredUser = await mobileApi.auth.register({
        firstName: firstName.trim(),
        middleName: middleName.trim() || undefined,
        lastName: lastName.trim(),
        email: regEmail.trim(),
        phone: regPhone.trim(),
        password: regPassword,
        otp: cleanCode,
      });

      const uid = registeredUser?.uid || `farmer_user_${Date.now()}`;
      setFarmerUniqueId(uid);
      setRegisteredEmail(regEmail.trim());

      await saveFarmerProfile({
        name: fullName,
        phone: regPhone.trim(),
        email: regEmail.trim(),
        preferredLanguage: lang,
        savedAt: new Date().toISOString(),
      });

      setInfoMsg(t('infoAccountVerified', lang));
      setTimeout(() => {
        onSuccess();
      }, 450);
    } catch (err: any) {
      setErrorMsg(err?.message || t('errOtpVerify', lang));
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');

    if (!loginEmail.trim()) {
      setErrorMsg(t('errEmail', lang));
      return;
    }

    if (isForgotPassword) {
      setInfoMsg(t('errResetGeneric', lang));
      setIsForgotPassword(false);
      return;
    }

    if (!loginPassword) {
      setErrorMsg(t('errEnterPassword', lang));
      return;
    }

    setLoading(true);
    try {
      const dbUser = await mobileApi.auth.login(loginEmail.trim(), loginPassword);
      if (dbUser && dbUser.uid) {
        setFarmerUniqueId(dbUser.uid);
        setRegisteredEmail(loginEmail.trim());
        const existing = await getFarmerProfile();
        await saveFarmerProfile({
          name: dbUser.displayName || existing?.name || 'Farmer',
          phone: dbUser.phone || existing?.phone || '',
          email: loginEmail.trim(),
          preferredLanguage: existing?.preferredLanguage || lang,
          savedAt: new Date().toISOString(),
        });
        onSuccess();
      } else {
        setErrorMsg(t('errInvalidCreds', lang));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || t('errInvalidCreds', lang));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setGoogleLoading(true);
    try {
      const user = await signInWithGoogle();
      if (user) {
        setFarmerUniqueId(user.uid);
        if (user.email) setRegisteredEmail(user.email);
        const existing = await getFarmerProfile();
        await saveFarmerProfile({
          name: user.displayName || existing?.name || 'Farmer',
          phone: user.phoneNumber || existing?.phone || '',
          email: user.email || existing?.email || '',
          preferredLanguage: existing?.preferredLanguage || lang,
          savedAt: new Date().toISOString(),
        });
        onSuccess();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || t('errGoogleFail', lang));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.contentContainer}
      keyboardShouldPersistTaps="handled"
    >
      <View>
        {isVerifyingOtp && mode === 'register' && (
          <TouchableOpacity
            style={[styles.backBtn, { backgroundColor: palette.bg, borderColor: palette.border }]}
            onPress={() => {
              setIsVerifyingOtp(false);
              setEnteredOtp('');
              setErrorMsg('');
              setInfoMsg('');
            }}
          >
            <ArrowLeft size={16} color={palette.iconColor} />
          </TouchableOpacity>
        )}

        {/* Brand Header */}
        <View style={styles.brandBlock}>
          <View style={[styles.logoBox, { backgroundColor: palette.btnBg }]}>
            <Sprout size={28} color={palette.btnText} />
          </View>
          <Text style={[styles.brandTitle, { color: palette.text }]}>{t('appName', lang)}</Text>
          <Text style={[styles.brandSub, { color: palette.textMuted }]}>
            {t('authSubtitle', lang)}
          </Text>
        </View>

        {/* Mode Toggle Tabs */}
        <View
          style={[
            styles.tabBar,
            { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
          ]}
        >
          <TouchableOpacity
            style={[styles.tabBtn, mode === 'register' && { backgroundColor: palette.bg }]}
            onPress={() => {
              setMode('register');
              setIsVerifyingOtp(false);
              setErrorMsg('');
              setInfoMsg('');
            }}
          >
            <UserPlus
              size={14}
              color={mode === 'register' ? palette.text : palette.textMuted}
            />
            <Text
              style={[
                styles.tabText,
                { color: mode === 'register' ? palette.text : palette.textMuted },
              ]}
            >
              {t('registrationTab', lang)}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, mode === 'signin' && { backgroundColor: palette.bg }]}
            onPress={() => {
              setMode('signin');
              setIsForgotPassword(false);
              setErrorMsg('');
              setInfoMsg('');
            }}
          >
            <LogIn size={14} color={mode === 'signin' ? palette.text : palette.textMuted} />
            <Text
              style={[
                styles.tabText,
                { color: mode === 'signin' ? palette.text : palette.textMuted },
              ]}
            >
              {t('signInTab', lang)}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Error Banner */}
        {errorMsg ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: palette.surfaceMuted, borderColor: palette.borderStrong },
            ]}
          >
            <AlertCircle size={16} color={palette.iconColor} />
            <Text style={[styles.alertText, { color: palette.text }]}>{errorMsg}</Text>
          </View>
        ) : null}

        {/* Info Banner */}
        {infoMsg ? (
          <View
            style={[
              styles.infoBanner,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <CheckCircle2 size={16} color={palette.iconColor} />
            <Text style={[styles.alertText, { color: palette.text }]}>{infoMsg}</Text>
          </View>
        ) : null}

        {/* MODE 1: REGISTRATION */}
        {mode === 'register' && !isVerifyingOtp && (
          <View style={styles.formSection}>
            <View style={styles.threeCol}>
              <View style={styles.colItem}>
                <Text style={[styles.smallLabel, { color: palette.textSecondary }]}>
                  {t('firstNameLabel', lang)}
                </Text>
                <TextInput
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                  placeholder={t('firstNamePH', lang)}
                  placeholderTextColor={palette.textMuted}
                  value={firstName}
                  onChangeText={setFirstName}
                />
              </View>
              <View style={styles.colItem}>
                <Text style={[styles.smallLabel, { color: palette.textSecondary }]}>
                  {t('middleNameLabel', lang)}
                </Text>
                <TextInput
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                  placeholder={t('middleNamePH', lang)}
                  placeholderTextColor={palette.textMuted}
                  value={middleName}
                  onChangeText={setMiddleName}
                />
              </View>
              <View style={styles.colItem}>
                <Text style={[styles.smallLabel, { color: palette.textSecondary }]}>
                  {t('lastNameLabel', lang)}
                </Text>
                <TextInput
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                  placeholder={t('lastNamePH', lang)}
                  placeholderTextColor={palette.textMuted}
                  value={lastName}
                  onChangeText={setLastName}
                />
              </View>
            </View>

            <Text style={[styles.smallLabel, { color: palette.textSecondary }]}>
              {t('emailOtpLabel', lang)}
            </Text>
            <View
              style={[
                styles.inputRow,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Mail size={16} color={palette.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.rowInput, { color: palette.text }]}
                placeholder={t('emailOtpPH', lang)}
                placeholderTextColor={palette.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                value={regEmail}
                onChangeText={setRegEmail}
              />
            </View>

            <Text style={[styles.smallLabel, { color: palette.textSecondary }]}>
              {t('phoneReqLabel', lang)}
            </Text>
            <View
              style={[
                styles.inputRow,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Phone size={16} color={palette.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.rowInput, { color: palette.text }]}
                placeholder={t('phonePH', lang)}
                placeholderTextColor={palette.textMuted}
                keyboardType="phone-pad"
                value={regPhone}
                onChangeText={setRegPhone}
              />
            </View>

            <Text style={[styles.smallLabel, { color: palette.textSecondary }]}>
              {t('passwordReqLabel', lang)}
            </Text>
            <View
              style={[
                styles.inputRow,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Lock size={16} color={palette.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.rowInput, { color: palette.text }]}
                placeholder={t('passwordMinPH', lang)}
                placeholderTextColor={palette.textMuted}
                secureTextEntry
                value={regPassword}
                onChangeText={setRegPassword}
              />
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: palette.btnBg }]}
              onPress={handleSendEmailOtp}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color={palette.btnText} />
              ) : (
                <View style={styles.btnInner}>
                  <Text style={[styles.primaryBtnText, { color: palette.btnText }]}>
                    {t('sendEmailCodeBtn', lang)}
                  </Text>
                  <ArrowRight size={16} color={palette.btnText} />
                </View>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* MODE 1 STEP 2: EMAIL OTP VERIFICATION */}
        {mode === 'register' && isVerifyingOtp && (
          <View style={styles.formSection}>
            <View
              style={[
                styles.emailSummary,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Mail size={16} color={palette.iconColor} />
                <Text style={[styles.emailSummaryText, { color: palette.text }]} numberOfLines={1}>
                  {regEmail}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setIsVerifyingOtp(false);
                  setEnteredOtp('');
                }}
              >
                <Text style={[styles.changeLink, { color: palette.textSecondary }]}>
                  {t('changeBtn', lang)}
                </Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.dispatchCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <CheckCircle2 size={16} color={palette.iconColor} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.dispatchTitle, { color: palette.text }]}>
                  {t('otpSentTitle', lang)}
                </Text>
                <Text style={[styles.dispatchBody, { color: palette.textSecondary }]}>
                  {t('otpSentDescPrefix', lang)} {regEmail}. {t('otpSentDescSuffix', lang)}
                </Text>
              </View>
            </View>

            <Text style={[styles.otpHeading, { color: palette.textSecondary }]}>
              {t('enter6DigitLabel', lang)}
            </Text>
            <TextInput
              style={[
                styles.otpInput,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  color: palette.text,
                },
              ]}
              placeholder="• • • • • •"
              placeholderTextColor={palette.textMuted}
              keyboardType="number-pad"
              maxLength={6}
              value={enteredOtp}
              onChangeText={(txt) => setEnteredOtp(txt.replace(/\D/g, ''))}
            />
            <Text style={[styles.otpHelper, { color: palette.textMuted }]}>
              {t('enter6DigitHint', lang)}
            </Text>

            <TouchableOpacity
              style={[
                styles.primaryBtn,
                { backgroundColor: palette.btnBg },
                (loading || enteredOtp.trim().length !== 6) && { opacity: 0.5 },
              ]}
              onPress={handleVerifyOtpAndRegister}
              disabled={loading || enteredOtp.trim().length !== 6}
            >
              {loading ? (
                <ActivityIndicator size="small" color={palette.btnText} />
              ) : (
                <View style={styles.btnInner}>
                  <ShieldCheck size={16} color={palette.btnText} />
                  <Text style={[styles.primaryBtnText, { color: palette.btnText }]}>
                    {t('verifyCompleteBtn', lang)}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.resendWrap}>
              {resendTimer > 0 ? (
                <Text style={[styles.resendWaitText, { color: palette.textMuted }]}>
                  {t('resendIn', lang)}{' '}
                  <Text style={[styles.resendWaitBold, { color: palette.text }]}>
                    {resendTimer}s
                  </Text>
                </Text>
              ) : (
                <TouchableOpacity
                  style={styles.resendBtn}
                  onPress={handleSendEmailOtp}
                  disabled={loading}
                >
                  <Send size={14} color={palette.iconColor} />
                  <Text style={[styles.resendBtnText, { color: palette.text }]}>
                    {t('resendCodeBtn', lang)}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* MODE 2: SIGN IN */}
        {mode === 'signin' && (
          <View style={styles.formSection}>
            <TouchableOpacity
              style={styles.googleBtn}
              onPress={handleGoogleSignIn}
              disabled={googleLoading || loading}
              activeOpacity={0.85}
            >
              {googleLoading ? (
                <ActivityIndicator size="small" color="#4285F4" />
              ) : (
                <View style={styles.googleBadge}>
                  <Text style={styles.googleBadgeText}>G</Text>
                </View>
              )}
              <Text style={styles.googleBtnText}>{t('continueWithGoogle', lang)}</Text>
            </TouchableOpacity>

            <View style={styles.orDividerRow}>
              <View style={[styles.orDividerLine, { backgroundColor: palette.border }]} />
              <Text style={[styles.orDividerText, { color: palette.textMuted }]}>
                {t('orSignInEmail', lang)}
              </Text>
              <View style={[styles.orDividerLine, { backgroundColor: palette.border }]} />
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
              {t('emailAddressLabel', lang)}
            </Text>
            <View
              style={[
                styles.inputRow,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Mail size={16} color={palette.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.rowInput, { color: palette.text }]}
                placeholder={t('emailOtpPH', lang)}
                placeholderTextColor={palette.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                value={loginEmail}
                onChangeText={setLoginEmail}
              />
            </View>

            {!isForgotPassword && (
              <>
                <View style={styles.passwordHeader}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    {t('passwordLabel', lang)}
                  </Text>
                  <TouchableOpacity onPress={() => setIsForgotPassword(true)}>
                    <Text style={[styles.forgotLink, { color: palette.textMuted }]}>
                      {t('forgotPassword', lang)}
                    </Text>
                  </TouchableOpacity>
                </View>
                <View
                  style={[
                    styles.inputRow,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Lock size={16} color={palette.textMuted} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.rowInput, { color: palette.text }]}
                    placeholder="••••••••"
                    placeholderTextColor={palette.textMuted}
                    secureTextEntry
                    value={loginPassword}
                    onChangeText={setLoginPassword}
                  />
                </View>
              </>
            )}

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: palette.btnBg }]}
              onPress={handleSignIn}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color={palette.btnText} />
              ) : isForgotPassword ? (
                <Text style={[styles.primaryBtnText, { color: palette.btnText }]}>
                  {t('sendResetBtn', lang)}
                </Text>
              ) : (
                <View style={styles.btnInner}>
                  <LogIn size={16} color={palette.btnText} />
                  <Text style={[styles.primaryBtnText, { color: palette.btnText }]}>
                    {t('signInBtn', lang)}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            {isForgotPassword && (
              <TouchableOpacity
                style={styles.backToSignInBtn}
                onPress={() => setIsForgotPassword(false)}
              >
                <Text style={[styles.backToSignInText, { color: palette.textMuted }]}>
                  {t('backToSignIn', lang)}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      {onSkip ? (
        <TouchableOpacity style={styles.guestBtn} onPress={onSkip}>
          <Text style={[styles.guestText, { color: palette.textMuted }]}>
            {t('continueGuest', lang)}
          </Text>
        </TouchableOpacity>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  contentContainer: {
    padding: 16,
    paddingBottom: 28,
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brandBlock: { alignItems: 'center', marginTop: 4, marginBottom: 20 },
  logoBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brandTitle: { fontSize: 20, fontWeight: '800', color: '#0f172a', letterSpacing: -0.3 },
  brandSub: { fontSize: 12, fontWeight: '500', color: '#64748b', marginTop: 2 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 20,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tabBtnActive: { backgroundColor: '#ffffff' },
  tabText: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  tabTextActive: { color: '#0f172a' },
  errorBanner: {
    marginBottom: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f1f5f9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoBanner: {
    marginBottom: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  alertText: { fontSize: 12, fontWeight: '600', color: '#0f172a', flex: 1 },
  formSection: { gap: 12 },
  threeCol: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  colItem: { flex: 1 },
  smallLabel: { fontSize: 11, fontWeight: '700', color: '#334155', marginBottom: 4 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 },
  smallInput: {
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  inputIcon: { marginRight: 8 },
  rowInput: { flex: 1, fontSize: 12, fontWeight: '600', color: '#0f172a' },
  primaryBtn: {
    height: 44,
    marginTop: 8,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryBtnText: { fontSize: 12, fontWeight: '700', color: '#ffffff' },
  emailSummary: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  emailSummaryText: { fontSize: 12, fontWeight: '700', color: '#0f172a', flex: 1 },
  changeLink: { fontSize: 12, fontWeight: '700', color: '#334155' },
  dispatchCard: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    gap: 8,
  },
  dispatchTitle: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  dispatchBody: { fontSize: 11, color: '#475569', marginTop: 2, lineHeight: 16 },
  otpHeading: { fontSize: 12, fontWeight: '700', color: '#334155', textAlign: 'center', marginTop: 4 },
  otpInput: {
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 8,
    color: '#0f172a',
  },
  otpHelper: { fontSize: 11, color: '#64748b', textAlign: 'center' },
  resendWrap: { alignItems: 'center', paddingTop: 4 },
  resendWaitText: { fontSize: 12, color: '#64748b', fontWeight: '500' },
  resendWaitBold: { color: '#0f172a', fontWeight: '700' },
  resendBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  resendBtnText: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  passwordHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  forgotLink: { fontSize: 11, fontWeight: '700', color: '#475569' },
  backToSignInBtn: { alignItems: 'center', paddingVertical: 6 },
  backToSignInText: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  googleBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DADCE0',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#3C4043',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 2,
  },
  googleBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderTopColor: '#EA4335',
    borderRightColor: '#4285F4',
    borderBottomColor: '#34A853',
    borderLeftColor: '#FBBC05',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4285F4',
    lineHeight: 13,
  },
  googleBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F1F1F',
  },
  orDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    gap: 10,
  },
  orDividerLine: {
    flex: 1,
    height: 1,
  },
  orDividerText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  guestBtn: { alignItems: 'center', paddingVertical: 12, marginTop: 16 },
  guestText: { fontSize: 12, fontWeight: '700', color: '#64748b' },
});

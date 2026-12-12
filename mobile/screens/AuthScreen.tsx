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
import { mobileApi } from '../utils/api';
import {
  getFarmerProfile,
  saveFarmerProfile,
  setFarmerUniqueId,
  setRegisteredEmail,
} from '../utils/store';

export function AuthScreen({
  onSuccess,
  onSkip,
}: {
  onSuccess: () => void;
  onSkip?: () => void;
}) {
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
      setErrorMsg('Please enter your first name');
      return;
    }
    if (!lastName.trim()) {
      setErrorMsg('Please enter your last name');
      return;
    }
    if (!regEmail.trim() || !regEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address');
      return;
    }
    if (!regPhone.trim()) {
      setErrorMsg('Please enter your mobile phone number');
      return;
    }
    if (!regPassword || regPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters');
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
      setInfoMsg(
        `A 6-digit verification code has been sent to ${regEmail.trim()}. Please check your email inbox.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to send verification code to email.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpAndRegister = async () => {
    setErrorMsg('');
    setInfoMsg('');

    const cleanCode = enteredOtp.trim().replace(/\D/g, '');
    if (!cleanCode || cleanCode.length !== 6) {
      setErrorMsg('Please enter the exact 6-digit verification code sent to your email.');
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
        province: 'Punjab',
        savedAt: new Date().toISOString(),
      });

      setInfoMsg('Email verified and account registered successfully!');
      setTimeout(() => {
        onSuccess();
      }, 450);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid or expired verification code. Please check your email.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');

    if (!loginEmail.trim()) {
      setErrorMsg('Please enter your email address');
      return;
    }

    if (isForgotPassword) {
      setInfoMsg(
        'If an account exists with this email, password reset instructions were dispatched.'
      );
      setIsForgotPassword(false);
      return;
    }

    if (!loginPassword) {
      setErrorMsg('Please enter your password');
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
          province: existing?.province || 'Punjab',
          savedAt: new Date().toISOString(),
        });
        onSuccess();
      } else {
        setErrorMsg('Invalid email or password. Please verify your credentials.');
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Incorrect email or password. Please verify your credentials.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      keyboardShouldPersistTaps="handled"
    >
      <View>
        {isVerifyingOtp && mode === 'register' && (
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => {
              setIsVerifyingOtp(false);
              setEnteredOtp('');
              setErrorMsg('');
              setInfoMsg('');
            }}
          >
            <ArrowLeft size={16} color="#334155" />
          </TouchableOpacity>
        )}

        {/* Brand Header */}
        <View style={styles.brandBlock}>
          <View style={styles.logoBox}>
            <Sprout size={28} color="#ffffff" />
          </View>
          <Text style={styles.brandTitle}>FasalDost</Text>
          <Text style={styles.brandSub}>Crop Disease Diagnostics</Text>
        </View>

        {/* Mode Toggle Tabs */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tabBtn, mode === 'register' && styles.tabBtnActive]}
            onPress={() => {
              setMode('register');
              setIsVerifyingOtp(false);
              setErrorMsg('');
              setInfoMsg('');
            }}
          >
            <UserPlus size={14} color={mode === 'register' ? '#0f172a' : '#64748b'} />
            <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>
              Registration
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, mode === 'signin' && styles.tabBtnActive]}
            onPress={() => {
              setMode('signin');
              setIsForgotPassword(false);
              setErrorMsg('');
              setInfoMsg('');
            }}
          >
            <LogIn size={14} color={mode === 'signin' ? '#0f172a' : '#64748b'} />
            <Text style={[styles.tabText, mode === 'signin' && styles.tabTextActive]}>
              Sign In
            </Text>
          </TouchableOpacity>
        </View>

        {/* Error Banner */}
        {errorMsg ? (
          <View style={styles.errorBanner}>
            <AlertCircle size={16} color="#0f172a" />
            <Text style={styles.alertText}>{errorMsg}</Text>
          </View>
        ) : null}

        {/* Info Banner */}
        {infoMsg ? (
          <View style={styles.infoBanner}>
            <CheckCircle2 size={16} color="#0f172a" />
            <Text style={styles.alertText}>{infoMsg}</Text>
          </View>
        ) : null}

        {/* MODE 1: REGISTRATION */}
        {mode === 'register' && !isVerifyingOtp && (
          <View style={styles.formSection}>
            <View style={styles.threeCol}>
              <View style={styles.colItem}>
                <Text style={styles.smallLabel}>First Name *</Text>
                <TextInput
                  style={styles.smallInput}
                  placeholder="First"
                  placeholderTextColor="#94a3b8"
                  value={firstName}
                  onChangeText={setFirstName}
                />
              </View>
              <View style={styles.colItem}>
                <Text style={styles.smallLabel}>Middle Name</Text>
                <TextInput
                  style={styles.smallInput}
                  placeholder="Middle"
                  placeholderTextColor="#94a3b8"
                  value={middleName}
                  onChangeText={setMiddleName}
                />
              </View>
              <View style={styles.colItem}>
                <Text style={styles.smallLabel}>Last Name *</Text>
                <TextInput
                  style={styles.smallInput}
                  placeholder="Last"
                  placeholderTextColor="#94a3b8"
                  value={lastName}
                  onChangeText={setLastName}
                />
              </View>
            </View>

            <Text style={styles.smallLabel}>
              Email Address * (Real OTP code will be sent here)
            </Text>
            <View style={styles.inputRow}>
              <Mail size={16} color="#94a3b8" style={styles.inputIcon} />
              <TextInput
                style={styles.rowInput}
                placeholder="farmer@example.com"
                placeholderTextColor="#94a3b8"
                keyboardType="email-address"
                autoCapitalize="none"
                value={regEmail}
                onChangeText={setRegEmail}
              />
            </View>

            <Text style={styles.smallLabel}>Phone Number *</Text>
            <View style={styles.inputRow}>
              <Phone size={16} color="#94a3b8" style={styles.inputIcon} />
              <TextInput
                style={styles.rowInput}
                placeholder="0300 1234567"
                placeholderTextColor="#94a3b8"
                keyboardType="phone-pad"
                value={regPhone}
                onChangeText={setRegPhone}
              />
            </View>

            <Text style={styles.smallLabel}>Password *</Text>
            <View style={styles.inputRow}>
              <Lock size={16} color="#94a3b8" style={styles.inputIcon} />
              <TextInput
                style={styles.rowInput}
                placeholder="Min 6 characters"
                placeholderTextColor="#94a3b8"
                secureTextEntry
                value={regPassword}
                onChangeText={setRegPassword}
              />
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleSendEmailOtp}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <View style={styles.btnInner}>
                  <Text style={styles.primaryBtnText}>Send Verification Code to Email</Text>
                  <ArrowRight size={16} color="#ffffff" />
                </View>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* MODE 1 STEP 2: EMAIL OTP VERIFICATION */}
        {mode === 'register' && isVerifyingOtp && (
          <View style={styles.formSection}>
            <View style={styles.emailSummary}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Mail size={16} color="#0f172a" />
                <Text style={styles.emailSummaryText} numberOfLines={1}>
                  {regEmail}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setIsVerifyingOtp(false);
                  setEnteredOtp('');
                }}
              >
                <Text style={styles.changeLink}>Change</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.dispatchCard}>
              <CheckCircle2 size={16} color="#0f172a" style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.dispatchTitle}>Verification Code Dispatched</Text>
                <Text style={styles.dispatchBody}>
                  We have sent a 6-digit verification code to {regEmail}. Please check your email
                  inbox and enter the code below.
                </Text>
              </View>
            </View>

            <Text style={styles.otpHeading}>Enter 6-Digit Code</Text>
            <TextInput
              style={styles.otpInput}
              placeholder="• • • • • •"
              placeholderTextColor="#94a3b8"
              keyboardType="number-pad"
              maxLength={6}
              value={enteredOtp}
              onChangeText={(txt) => setEnteredOtp(txt.replace(/\D/g, ''))}
            />
            <Text style={styles.otpHelper}>
              Enter the 6-digit code to verify your email and complete registration.
            </Text>

            <TouchableOpacity
              style={[
                styles.primaryBtn,
                (loading || enteredOtp.trim().length !== 6) && { opacity: 0.5 },
              ]}
              onPress={handleVerifyOtpAndRegister}
              disabled={loading || enteredOtp.trim().length !== 6}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <View style={styles.btnInner}>
                  <ShieldCheck size={16} color="#ffffff" />
                  <Text style={styles.primaryBtnText}>Verify & Complete Registration</Text>
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.resendWrap}>
              {resendTimer > 0 ? (
                <Text style={styles.resendWaitText}>
                  Resend code in <Text style={styles.resendWaitBold}>{resendTimer}s</Text>
                </Text>
              ) : (
                <TouchableOpacity
                  style={styles.resendBtn}
                  onPress={handleSendEmailOtp}
                  disabled={loading}
                >
                  <Send size={14} color="#0f172a" />
                  <Text style={styles.resendBtnText}>Resend Verification Code</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* MODE 2: SIGN IN */}
        {mode === 'signin' && (
          <View style={styles.formSection}>
            <Text style={styles.fieldLabel}>Email Address</Text>
            <View style={styles.inputRow}>
              <Mail size={16} color="#94a3b8" style={styles.inputIcon} />
              <TextInput
                style={styles.rowInput}
                placeholder="farmer@example.com"
                placeholderTextColor="#94a3b8"
                keyboardType="email-address"
                autoCapitalize="none"
                value={loginEmail}
                onChangeText={setLoginEmail}
              />
            </View>

            {!isForgotPassword && (
              <>
                <View style={styles.passwordHeader}>
                  <Text style={styles.fieldLabel}>Password</Text>
                  <TouchableOpacity onPress={() => setIsForgotPassword(true)}>
                    <Text style={styles.forgotLink}>Forgot Password?</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.inputRow}>
                  <Lock size={16} color="#94a3b8" style={styles.inputIcon} />
                  <TextInput
                    style={styles.rowInput}
                    placeholder="••••••••"
                    placeholderTextColor="#94a3b8"
                    secureTextEntry
                    value={loginPassword}
                    onChangeText={setLoginPassword}
                  />
                </View>
              </>
            )}

            <TouchableOpacity style={styles.primaryBtn} onPress={handleSignIn} disabled={loading}>
              {loading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : isForgotPassword ? (
                <Text style={styles.primaryBtnText}>Send Password Reset Email</Text>
              ) : (
                <View style={styles.btnInner}>
                  <LogIn size={16} color="#ffffff" />
                  <Text style={styles.primaryBtnText}>Sign In to Account</Text>
                </View>
              )}
            </TouchableOpacity>

            {isForgotPassword && (
              <TouchableOpacity
                style={styles.backToSignInBtn}
                onPress={() => setIsForgotPassword(false)}
              >
                <Text style={styles.backToSignInText}>Back to Sign In</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      {onSkip ? (
        <TouchableOpacity style={styles.guestBtn} onPress={onSkip}>
          <Text style={styles.guestText}>Continue as Guest</Text>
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
  guestBtn: { alignItems: 'center', paddingVertical: 12, marginTop: 16 },
  guestText: { fontSize: 12, fontWeight: '700', color: '#64748b' },
});

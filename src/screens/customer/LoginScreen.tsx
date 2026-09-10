import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Image,
  KeyboardAvoidingView, Platform, ScrollView, StatusBar,
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { colors, radius, spacing, type as typo } from '../../lib/theme';
import { Button } from '../../components/ui';
import { Icon } from '../../components/Icon';

// OTP login. Supabase has built-in phone OTP auth, but it only actually
// sends an SMS once Phone auth is enabled in the Supabase dashboard AND an
// SMS provider (MSG91/Twilio) is connected. Until then sendOtp returns an
// error, which we surface inline rather than failing silently.
export default function LoginScreen({ navigation }: any) {
  const { language, setLanguage, t } = useLanguage();
  const { loginAs } = useAuth();
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const phoneValid = phone.length === 10;
  const otpValid = otp.length >= 4;

  const sendOtp = async () => {
    if (!phoneValid) return;
    setLoading(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithOtp({ phone: `+91${phone}` });
    setLoading(false);
    if (err) {
      setError(t('smsNotSetUp'));
      return;
    }
    setOtpSent(true);
  };

  const verifyOtp = async () => {
    if (!otpValid) return;
    setLoading(true);
    setError(null);
    const { error: err } = await supabase.auth.verifyOtp({
      phone: `+91${phone}`,
      token: otp,
      type: 'sms',
    });
    if (err) {
      setLoading(false);
      setError(t('otpWrong'));
      return;
    }
    // Resolve (or create, on a customer's very first order) their row in
    // our own `customers` table — the rest of the app reads this, not the
    // Supabase Auth session, so it works the same way "Skip login" does.
    await loginAs(phone);
    setLoading(false);
    navigation.replace('Home');
  };

  const resetToPhone = () => {
    setOtpSent(false);
    setOtp('');
    setError(null);
  };

  return (
    <KeyboardAvoidingView
      style={s.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
        {/* Language switch */}
        <View style={s.langSwitch}>
          {(['te', 'en'] as const).map((lang) => (
            <TouchableOpacity
              key={lang}
              style={[s.langPill, language === lang && s.langPillActive]}
              onPress={() => setLanguage(lang)}
            >
              <Text style={[s.langPillText, language === lang && s.langPillTextActive]}>
                {lang === 'te' ? 'తెలుగు' : 'English'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Brand */}
        <View style={s.brand}>
          <Image source={require('../../../assets/kwiko-logo.png')} style={s.logo} />
          <Text style={s.appName}>{t('appName')}</Text>
          <Text style={s.tagline}>{t('tagline')}</Text>
        </View>

        {/* Form */}
        <View style={s.form}>
          <Text style={s.note}>{t('loginNote')}</Text>

          <View style={[s.inputWrap, otpSent && s.inputWrapLocked]}>
            <Text style={s.prefix}>+91</Text>
            <View style={s.prefixDivider} />
            <TextInput
              style={s.input}
              placeholder={t('phonePlaceholder')}
              placeholderTextColor={colors.faint}
              keyboardType="phone-pad"
              maxLength={10}
              value={phone}
              onChangeText={(v) => setPhone(v.replace(/[^0-9]/g, ''))}
              editable={!otpSent}
            />
            {phoneValid && !otpSent ? <Icon name="check" size={19} color={colors.green900} /> : null}
          </View>

          {otpSent ? (
            <>
              <View style={s.inputWrap}>
                <TextInput
                  style={[s.input, s.otpInput]}
                  placeholder={t('otpPlaceholder')}
                  placeholderTextColor={colors.faint}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={otp}
                  onChangeText={(v) => setOtp(v.replace(/[^0-9]/g, ''))}
                  autoFocus
                />
              </View>
              <TouchableOpacity onPress={resetToPhone} style={s.changeNumber}>
                <Text style={s.changeNumberText}>{t('changeNumber')}</Text>
              </TouchableOpacity>
            </>
          ) : null}

          {error ? (
            <View style={s.errorBox}>
              <Icon name="info" size={18} color={colors.warn} />
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}

          <Button
            label={loading ? t('pleaseWait') : otpSent ? t('verifyContinue') : t('sendOtp')}
            onPress={otpSent ? verifyOtp : sendOtp}
            loading={loading}
            disabled={otpSent ? !otpValid : !phoneValid}
            style={s.submit}
          />

          {/* TEST MODE ONLY — bypasses OTP so the rest of the app is reachable
              before an SMS provider is connected. Still resolves a real
              `customers` row (using the typed number, or a fixed test
              number if the field is empty) so checkout/orders work exactly
              like they will after real login ships. Remove before launch. */}
          <TouchableOpacity
            style={s.skip}
            onPress={async () => {
              setLoading(true);
              await loginAs(phoneValid ? phone : '9999999999');
              setLoading(false);
              navigation.replace('Home');
            }}
          >
            <Text style={s.skipText}>{t('skipLogin')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  container: { flexGrow: 1, padding: spacing.xl, paddingTop: 60, justifyContent: 'center' },

  langSwitch: {
    flexDirection: 'row', alignSelf: 'center', backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill, padding: 4, marginBottom: spacing.xxxl,
  },
  langPill: { paddingVertical: 8, paddingHorizontal: 20, borderRadius: radius.pill },
  langPillActive: { backgroundColor: colors.green900 },
  langPillText: { fontSize: 12.5, fontWeight: '700', color: colors.muted },
  langPillTextActive: { color: colors.onAccent },

  brand: { alignItems: 'center', marginBottom: spacing.xxxl },
  logo: { width: 72, height: 72, borderRadius: 21 },
  appName: { ...typo.display, color: colors.green900, marginTop: spacing.lg },
  tagline: { ...typo.body, color: colors.muted, marginTop: 2 },

  form: { gap: spacing.md },
  note: { ...typo.small, color: colors.muted, textAlign: 'center', marginBottom: spacing.xs, fontWeight: '500' },

  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1.4, borderColor: colors.line,
    paddingHorizontal: spacing.lg, paddingVertical: 14,
  },
  inputWrapLocked: { backgroundColor: colors.surfaceAlt },
  prefix: { ...typo.bodyStrong, color: colors.body },
  prefixDivider: { width: 1, height: 18, backgroundColor: colors.line },
  input: { flex: 1, fontSize: 15, color: colors.ink, padding: 0 },
  otpInput: { letterSpacing: 6, fontWeight: '700' },

  changeNumber: { alignSelf: 'center', paddingVertical: 4 },
  changeNumberText: { ...typo.small, color: colors.green900, fontWeight: '700' },

  errorBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    backgroundColor: colors.warnBg, borderRadius: radius.md, padding: spacing.md,
  },
  errorText: { flex: 1, fontSize: 12.5, color: colors.warn, lineHeight: 18, fontWeight: '600' },

  submit: { marginTop: spacing.sm },
  skip: { alignSelf: 'center', padding: spacing.md, marginTop: spacing.xs },
  skipText: { fontSize: 12.5, color: colors.faint, textDecorationLine: 'underline', fontWeight: '600' },
});

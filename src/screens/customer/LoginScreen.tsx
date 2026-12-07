import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Image,
  KeyboardAvoidingView, Platform, ScrollView, StatusBar,
} from 'react-native';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { colors, radius, spacing, fonts, type as typo, slopTo } from '../../lib/theme';
import { Button } from '../../components/ui';
import { Icon } from '../../components/Icon';

// Signing in, for all three kinds of person who use this app.
//
// There is one login screen and there is never going to be more than one.
// A customer, a shop owner and a delivery partner all type the same ten
// digits into the same box; what happens next is decided by the database
// looking up that verified number, not by anything chosen here. A role
// picker on this screen would be a request for somebody to lie to us — and
// the one that used to live behind it (RoleSelect, with its free-text shop
// id field) is exactly the hole this release closes.
//
// WHAT CHANGED FROM THE OLD VERSION
//  * The OTP is real. Supabase generates it, MSG91 delivers it, Supabase
//    verifies it, and the app ends up holding a signed session — which is
//    what makes every row-level policy in 010_auth_roles.sql enforceable.
//  * "Skip login" is gone. It signed you in as any phone number you typed,
//    which made the OTP field decorative. There is no dev shortcut here now;
//    for local testing, set DEV_LOG_OTP on the sms-hook function and read the
//    code out of the function logs.
//  * Nothing navigates at the end. App.tsx renders a different tree once a
//    session exists, so a successful verify simply causes the right app to
//    appear. Screens that replace() themselves into place are how you end up
//    with a back button that returns to a login screen you are already past.

const RESEND_SECONDS = 30;

export default function LoginScreen({ navigation }: any) {
  const { language, setLanguage, t } = useLanguage();
  const { sendOtp, verifyOtp, acceptTerms, loading } = useAuth();

  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const phoneValid = phone.length === 10;
  const otpValid = otp.length >= 4;

  // Counts the resend button back to life. Cleared on unmount so a fast
  // sign-in does not leave an interval ticking against a dead component.
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (cooldown <= 0) return;
    timer.current = setInterval(() => {
      setCooldown((n) => {
        if (n <= 1 && timer.current) clearInterval(timer.current);
        return n - 1;
      });
    }, 1000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [cooldown > 0]);

  const send = async () => {
    if (!phoneValid) {
      setError('badPhone');
      return;
    }
    // The consent gate. Checked here rather than by disabling the button,
    // because a disabled button explains nothing — somebody who has not
    // noticed the tick-box taps a dead control and concludes the app is
    // broken. This way they get a sentence telling them what is missing.
    if (!agreed) {
      setError('termsMustAccept');
      return;
    }
    setError(null);
    const failure = await sendOtp(phone);
    if (failure) {
      setError(failure as TranslationKey);
      return;
    }
    setOtpSent(true);
    setCooldown(RESEND_SECONDS);
  };

  const verify = async () => {
    if (!otpValid) return;
    setError(null);
    const failure = await verifyOtp(phone, otp);
    if (failure) {
      setError(failure as TranslationKey);
      return;
    }

    // Record the tick-box now that there is a session to attach it to. It is
    // the CUSTOMER terms specifically — that is the document the link above
    // opens, and it is the only one this person has been shown. Somebody who
    // turns out to be a merchant or a partner is sent to their own terms by
    // App.tsx before they reach their app, because agreeing to the customer
    // terms is not agreeing to a commission rate.
    await acceptTerms('customer', language === 'te' ? 'te' : 'en');

    // Nothing navigates. The session exists, AuthContext has resolved the
    // role, and App.tsx is already rendering whichever app this person
    // belongs in.
  };

  const resend = async () => {
    if (cooldown > 0) return;
    setError(null);
    setOtp('');
    const failure = await sendOtp(phone);
    if (failure) {
      setError(failure as TranslationKey);
      return;
    }
    setCooldown(RESEND_SECONDS);
  };

  const backToPhone = () => {
    setOtpSent(false);
    setOtp('');
    setError(null);
    setCooldown(0);
  };

  return (
    <KeyboardAvoidingView
      style={s.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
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

        <View style={s.brand}>
          <Image source={require('../../../assets/kwiko-logo.png')} style={s.logo} />
          <Text style={s.appName}>{t('appName')}</Text>
          <Text style={s.tagline}>{t('tagline')}</Text>
        </View>

        <View style={s.form}>
          <Text style={s.note}>
            {otpSent ? `${t('otpSentTo')} +91 ${phone}` : t('loginNote')}
          </Text>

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
              onChangeText={(v) => {
                setPhone(v.replace(/[^0-9]/g, ''));
                if (error) setError(null);
              }}
              editable={!otpSent}
              textContentType="telephoneNumber"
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
                  onChangeText={(v) => {
                    setOtp(v.replace(/[^0-9]/g, ''));
                    if (error) setError(null);
                  }}
                  autoFocus
                  // Lets Android and iOS drop the code straight in from the
                  // SMS rather than making somebody memorise six digits and
                  // switch apps twice.
                  autoComplete="sms-otp"
                  textContentType="oneTimeCode"
                />
              </View>

              <View style={s.otpActions}>
                <TouchableOpacity onPress={backToPhone} hitSlop={slopTo(18)}>
                  <Text style={s.linkText}>{t('changeNumber')}</Text>
                </TouchableOpacity>
                {cooldown > 0 ? (
                  <Text style={s.cooldownText}>
                    {t('otpResendIn')} {cooldown}{t('otpSeconds')}
                  </Text>
                ) : (
                  <TouchableOpacity onPress={resend} hitSlop={slopTo(18)}>
                    <Text style={s.linkText}>{t('otpResend')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </>
          ) : null}

          {error ? (
            <View style={s.errorBox}>
              <Icon name="info" size={18} color={colors.warn} />
              <Text style={s.errorText}>{t(error)}</Text>
            </View>
          ) : null}

          {/* The consent row. Only shown before the code is sent: agreeing is
              a condition of creating the account, and re-asking on the OTP
              step would imply it could still be withdrawn at that point. */}
          {!otpSent ? (
            <View style={s.termsRow}>
              <TouchableOpacity
                style={[s.checkbox, agreed && s.checkboxOn]}
                onPress={() => {
                  setAgreed((v) => !v);
                  if (error === 'termsMustAccept') setError(null);
                }}
                hitSlop={slopTo(24)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: agreed }}
              >
                {agreed ? <Icon name="check" size={15} color={colors.onAccent} /> : null}
              </TouchableOpacity>
              <Text style={s.termsText}>
                {t('termsAgreeLead')}{' '}
                <Text
                  style={s.termsLink}
                  onPress={() => navigation.navigate('Legal', { role: 'customer' })}
                >
                  {t('termsAgreeLink')}
                </Text>
                {t('termsAgreeTail') ? ` ${t('termsAgreeTail')}` : ''}
              </Text>
            </View>
          ) : null}

          <Button
            label={
              loading
                ? otpSent ? t('signingIn') : t('pleaseWait')
                : otpSent ? t('verifyContinue') : t('sendOtp')
            }
            onPress={otpSent ? verify : send}
            loading={loading}
            disabled={otpSent ? !otpValid : !phoneValid}
            style={s.submit}
          />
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
  langPillText: { fontSize: 12.5, fontFamily: fonts.bold, color: colors.muted },
  langPillTextActive: { color: colors.onAccent },

  brand: { alignItems: 'center', marginBottom: spacing.xxxl },
  logo: { width: 72, height: 72, borderRadius: 21 },
  appName: { ...typo.display, color: colors.green900, marginTop: spacing.lg },
  tagline: { ...typo.body, color: colors.muted, marginTop: 2 },

  form: { gap: spacing.md },
  note: {
    ...typo.small, color: colors.muted, textAlign: 'center',
    marginBottom: spacing.xs, fontFamily: fonts.medium,
  },

  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1.4, borderColor: colors.line,
    paddingHorizontal: spacing.lg, paddingVertical: 14,
  },
  inputWrapLocked: { backgroundColor: colors.surfaceAlt },
  prefix: { ...typo.bodyStrong, color: colors.body },
  prefixDivider: { width: 1, height: 18, backgroundColor: colors.line },
  input: { flex: 1, fontSize: 15, fontFamily: fonts.regular, color: colors.ink, padding: 0 },
  otpInput: { letterSpacing: 6, fontFamily: fonts.bold },

  otpActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  linkText: { ...typo.small, color: colors.green900, fontFamily: fonts.bold },
  cooldownText: { ...typo.small, color: colors.faint },

  errorBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    backgroundColor: colors.warnBg, borderRadius: radius.md, padding: spacing.md,
  },
  errorText: { flex: 1, fontSize: 12.5, color: colors.warn, lineHeight: 18, fontFamily: fonts.semibold },

  termsRow: {
    flexDirection: 'row', alignItems: 'flex-start',
    gap: spacing.md, paddingVertical: spacing.xs,
  },
  // 22dp with a 24dp hitSlop around it: big enough to read as a control,
  // and a 46dp target once the slop is counted.
  checkbox: {
    width: 22, height: 22, borderRadius: 6,
    borderWidth: 1.6, borderColor: colors.track,
    alignItems: 'center', justifyContent: 'center',
    marginTop: 1,
  },
  checkboxOn: { backgroundColor: colors.yellow, borderColor: colors.yellow },
  termsText: { flex: 1, ...typo.small, color: colors.muted, lineHeight: 19 },
  termsLink: { color: colors.green900, fontFamily: fonts.bold, textDecorationLine: 'underline' },

  submit: { marginTop: spacing.sm },
});

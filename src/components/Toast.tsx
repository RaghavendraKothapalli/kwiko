import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Easing, TouchableOpacity } from 'react-native';
import { colors, radius, spacing, shadow } from '../lib/theme';
import { Icon, IconName } from './Icon';

// A toast instead of Alert.alert for "it worked" / "it didn't" feedback.
// Alert steals focus, has to be dismissed by hand, and looks like the OS
// rather than like Kwiko — which is fine for a destructive confirmation
// (still use Alert there, where a deliberate tap matters) but heavy for
// telling someone their price was saved. Alerts remain for questions;
// toasts carry answers.

type ToastTone = 'success' | 'error' | 'info';

interface ToastState {
  message: string;
  tone: ToastTone;
  // Bumped on every show so an identical repeat message still re-animates
  // instead of appearing to do nothing.
  seq: number;
}

interface ToastContextValue {
  toast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const TONES: Record<ToastTone, { bg: string; fg: string; icon: IconName }> = {
  success: { bg: colors.greenFill, fg: colors.onDark, icon: 'checkCircle' },
  error: { bg: colors.danger, fg: colors.onDark, icon: 'alert' },
  info: { bg: colors.surfaceAlt, fg: colors.ink, icon: 'info' },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ToastState | null>(null);
  const slide = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((message: string, tone: ToastTone = 'success') => {
    setState((prev) => ({ message, tone, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    if (!state) return;

    if (hideTimer.current) clearTimeout(hideTimer.current);
    slide.setValue(0);
    Animated.timing(slide, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    // Errors stay a beat longer — they usually carry something the person
    // has to read and act on, where a success is just reassurance.
    const visibleFor = state.tone === 'error' ? 4200 : 2600;
    hideTimer.current = setTimeout(() => {
      Animated.timing(slide, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setState(null);
      });
    }, visibleFor);

    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [state, slide]);

  const dismiss = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    Animated.timing(slide, {
      toValue: 0,
      duration: 150,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setState(null);
    });
  }, [slide]);

  const palette = state ? TONES[state.tone] : TONES.info;

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {state ? (
        <Animated.View
          pointerEvents="box-none"
          style={[
            s.host,
            {
              opacity: slide,
              transform: [
                { translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) },
              ],
            },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={dismiss}
            style={[s.toast, { backgroundColor: palette.bg }]}
          >
            <Icon name={palette.icon} size={19} color={palette.fg} />
            <Text style={[s.text, { color: palette.fg }]} numberOfLines={3}>
              {state.message}
            </Text>
          </TouchableOpacity>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

const s = StyleSheet.create({
  // Sits above the tab bar rather than at the very bottom, so a toast never
  // covers the nav the person is about to tap.
  host: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: 96,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.md,
    paddingVertical: spacing.md + 1,
    paddingHorizontal: spacing.lg,
    maxWidth: 460,
    ...shadow.bar,
  },
  text: { flex: 1, fontSize: 13, fontFamily: 'Figtree-Bold', lineHeight: 18 },
});

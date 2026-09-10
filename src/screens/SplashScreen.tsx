import React, { useEffect, useRef } from 'react';
import { View, Text, Image, ImageBackground, StyleSheet, Animated, Easing, StatusBar } from 'react-native';
import { colors, radius, spacing, type as typo } from '../lib/theme';
import { SPLASH_ART } from '../components/art';

// The launch animation. Expo's static splash image is what shows while the JS
// bundle boots; this takes over the moment React can draw and covers the gap
// until the first screen has data — so the app opens with a branded beat
// instead of a white flash followed by a spinner.
//
// It calls onDone when its own animation finishes. Nothing waits on it: the
// navigator is already mounted and loading underneath, so this is a curtain,
// not a gate.

const HOLD_MS = 420;

export default function SplashScreen({ onDone }: { onDone: () => void }) {
  const mark = useRef(new Animated.Value(0)).current;   // logo scale + fade
  const word = useRef(new Animated.Value(0)).current;   // wordmark rise
  const sweep = useRef(new Animated.Value(0)).current;  // loading bar
  const exit = useRef(new Animated.Value(1)).current;   // whole-curtain fade

  useEffect(() => {
    const run = Animated.sequence([
      Animated.parallel([
        Animated.spring(mark, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
        Animated.timing(word, {
          toValue: 1, duration: 460, delay: 130,
          easing: Easing.out(Easing.cubic), useNativeDriver: true,
        }),
        Animated.timing(sweep, {
          toValue: 1, duration: 900, delay: 180,
          easing: Easing.inOut(Easing.quad), useNativeDriver: false,
        }),
      ]),
      Animated.delay(HOLD_MS),
      Animated.timing(exit, {
        toValue: 0, duration: 320, easing: Easing.in(Easing.cubic), useNativeDriver: true,
      }),
    ]);

    run.start(({ finished }) => {
      if (finished) onDone();
    });

    return () => run.stop();
  }, [mark, word, sweep, exit, onDone]);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.root, { opacity: exit }]}>
      <StatusBar barStyle="light-content" />
      <ImageBackground source={SPLASH_ART} style={s.bg} resizeMode="cover">
        <View style={s.center}>
          <Animated.View
            style={[
              s.markWrap,
              {
                opacity: mark,
                transform: [
                  { scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) },
                ],
              },
            ]}
          >
            <Image source={require('../../assets/kwiko-logo.png')} style={s.logo} />
          </Animated.View>

          <Animated.View
            style={{
              opacity: word,
              transform: [
                { translateY: word.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
              ],
            }}
          >
            <Text style={s.wordmark}>Kwiko</Text>
            <Text style={s.tagline}>Kovvur · 30 min delivery</Text>
          </Animated.View>

          <View style={s.track}>
            <Animated.View
              style={[
                s.fill,
                {
                  width: sweep.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['6%', '100%'],
                  }),
                },
              ]}
            />
          </View>
        </View>
      </ImageBackground>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  // zIndex so the curtain stays above the navigator that is mounting beneath it
  root: { zIndex: 100, backgroundColor: colors.bg },
  bg: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', gap: spacing.lg },

  markWrap: {
    width: 92, height: 92, borderRadius: 30,
    backgroundColor: colors.yellow,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 }, elevation: 12,
  },
  logo: { width: 58, height: 58, borderRadius: 18 },

  wordmark: {
    ...typo.display, fontSize: 38, color: colors.onDark,
    textAlign: 'center', letterSpacing: 0.5,
  },
  tagline: {
    fontSize: 12.5, fontWeight: '700', color: colors.onDarkMuted,
    textAlign: 'center', marginTop: 6, letterSpacing: 0.4,
  },

  track: {
    width: 132, height: 3, borderRadius: 2,
    backgroundColor: colors.onDarkSurface, overflow: 'hidden', marginTop: spacing.xl,
  },
  fill: { height: 3, borderRadius: 2, backgroundColor: colors.yellow },
});

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StyleProp, ViewStyle, StatusBar } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { colors, radius, spacing, type as typo, shadow, slopTo } from '../lib/theme';
import { Icon, IconName } from './Icon';
import { BrandMark, IconButton } from './ui';
import { useLanguage } from '../lib/LanguageContext';
import { useMerchant } from '../lib/MerchantContext';
import { fetchUnreadCount } from '../lib/notifications';

/* ------------------------------------------------------------------ */
/* Merchant header — the green band every merchant tab opens with.     */
/* Matches the customer Home header so the two halves of Kwiko read    */
/* as one product rather than two apps bolted together.                */
/* ------------------------------------------------------------------ */

// The badge here used to be a small yellow square holding a per-screen glyph
// — a clipboard on Catalogue, a rupee on Earnings. Two problems with that.
// It was redundant: the eyebrow directly under it already says "My catalogue",
// and the bottom tab bar already shows which tab is live, so the glyph was a
// third answer to a question nobody was asking. And it meant a shop owner
// using Kwiko all day never actually saw Kwiko. It is now the brand mark, at
// the same size the customer app uses, so both halves open the same way.
export function MerchantHeader({
  eyebrow, title, children, compact = false, showSettings = true,
}: {
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
  compact?: boolean;
  showSettings?: boolean;
}) {
  const { language, toggleLanguage } = useLanguage();
  // The header reaches for navigation itself rather than taking an onSettings
  // prop, so all four merchant tabs get the same entry point without each one
  // wiring it up (and forgetting to, on the tab added next).
  const navigation = useNavigation<any>();
  const { shopId } = useMerchant();
  const [unread, setUnread] = React.useState(0);

  useFocusEffect(
    React.useCallback(() => {
      let live = true;
      fetchUnreadCount('merchant', shopId).then((n) => {
        if (live) setUnread(n);
      });
      return () => {
        live = false;
      };
    }, [shopId])
  );

  return (
    <View style={[mh.wrap, compact && mh.wrapCompact]}>
      <StatusBar barStyle="light-content" />
      <View style={mh.topRow}>
        <BrandMark size={46} />
        <View style={mh.titleWrap}>
          <Text style={mh.eyebrow}>{eyebrow}</Text>
          <Text style={mh.title} numberOfLines={1}>{title}</Text>
        </View>
        <View>
          <IconButton
            icon="bell"
            size={19}
            box={40}
            onPress={() => navigation.navigate('Notifications', { ownerType: 'merchant', ownerId: shopId })}
          />
          {unread > 0 ? <View style={mh.badgeDot} /> : null}
        </View>
        {showSettings ? (
          <IconButton
            icon="user"
            size={21}
            box={40}
            onPress={() => navigation.navigate('MerchantSettings')}
          />
        ) : null}
        <TouchableOpacity style={mh.langBtn} onPress={toggleLanguage} hitSlop={slopTo(40)}>
          <Text style={mh.langBtnText}>{language === 'te' ? 'EN' : 'తె'}</Text>
        </TouchableOpacity>
      </View>
      {children}
    </View>
  );
}

const mh = StyleSheet.create({
  badgeDot: {
    position: 'absolute', top: -2, right: -2,
    width: 11, height: 11, borderRadius: 6,
    backgroundColor: colors.yellow,
    borderWidth: 1.5, borderColor: colors.headerBg,
  },
  wrap: {
    backgroundColor: colors.headerBg,
    paddingTop: 52,
    paddingHorizontal: spacing.lg + 2,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    // The gold lining, same edge and same weight as the customer header.
    borderBottomWidth: 1,
    borderColor: colors.goldLine,
  },
  wrapCompact: { paddingBottom: spacing.lg },
  // gap 14, not 11: the settings button and the language button each carry a
  // 6dp hitSlop, and at 11 the two slops overlapped by a pixel that the later
  // sibling would win.
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  titleWrap: { flex: 1 },
  eyebrow: { ...typo.tiny, fontSize: 9.5, fontFamily: 'Figtree-Regular', color: colors.onDarkMuted },
  title: { fontSize: 17, fontFamily: 'Figtree-ExtraBold', color: colors.onDark, marginTop: 2 },
  langBtn: {
    height: 40, minWidth: 40, paddingHorizontal: 12, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.onDarkBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  langBtnText: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },
});

/* ------------------------------------------------------------------ */
/* Stat tile — a single number with its label. Used in rows of three.  */
/* ------------------------------------------------------------------ */

export function StatTile({
  icon, value, label, tone = 'neutral', style,
}: {
  icon: IconName;
  value: string;
  label: string;
  tone?: 'neutral' | 'success' | 'warn';
  style?: StyleProp<ViewStyle>;
}) {
  const tones = {
    neutral: { bg: colors.green100, fg: colors.green900 },
    success: { bg: colors.green100, fg: colors.green900 },
    warn: { bg: colors.warnBg, fg: colors.warn },
  } as const;
  const p = tones[tone];

  return (
    <View style={[st.tile, style]}>
      <View style={[st.iconWrap, { backgroundColor: p.bg }]}>
        <Icon name={icon} size={19} color={p.fg} />
      </View>
      <Text style={st.value} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={st.label} numberOfLines={2}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md + 1,
    ...shadow.card,
  },
  // 38, not 30. The icon inside went from 16 to 19, and a well that only
  // clears its glyph by 5dp reads as a cramped box rather than a badge.
  iconWrap: {
    width: 38, height: 38, borderRadius: radius.md,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm,
  },
  value: { fontSize: 17, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  label: { fontSize: 10.5, fontFamily: 'Figtree-SemiBold', color: colors.muted, marginTop: 2, lineHeight: 14 },
});

/* ------------------------------------------------------------------ */
/* Segmented control — the New / Active / Completed switcher.          */
/* ------------------------------------------------------------------ */

export function Segmented<T extends string>({
  options, value, onChange,
}: {
  options: { key: T; label: string; count?: number }[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <View style={seg.wrap}>
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <TouchableOpacity
            key={opt.key}
            activeOpacity={0.8}
            style={[seg.item, active && seg.itemActive]}
            onPress={() => onChange(opt.key)}
          >
            <Text style={[seg.text, active && seg.textActive]} numberOfLines={1}>
              {opt.label}
              {typeof opt.count === 'number' && opt.count > 0 ? ` (${opt.count})` : ''}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const seg = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
  },
  item: { flex: 1, paddingVertical: 9, borderRadius: radius.sm + 2, alignItems: 'center' },
  itemActive: { backgroundColor: colors.surface, ...shadow.card },
  text: { fontSize: 12, fontFamily: 'Figtree-Bold', color: colors.muted },
  textActive: { color: colors.green900, fontFamily: 'Figtree-ExtraBold' },
});

/* ------------------------------------------------------------------ */
/* Filter chips — catalogue and earnings period pickers.               */
/* ------------------------------------------------------------------ */

export function ChipRow<T extends string>({
  options, value, onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <View style={chip.row}>
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <TouchableOpacity
            key={opt.key}
            activeOpacity={0.8}
            style={[chip.chip, active && chip.chipActive]}
            onPress={() => onChange(opt.key)}
          >
            <Text style={[chip.text, active && chip.textActive]}>{opt.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const chip = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    // minHeight, not hitSlop: these chips wrap onto several rows and sit
    // shoulder to shoulder, so slop would reach into the neighbours.
    minHeight: 40, justifyContent: 'center',
    paddingVertical: 9, paddingHorizontal: 15, borderRadius: radius.pill,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.green900, borderColor: colors.green900 },
  text: { fontSize: 12, fontFamily: 'Figtree-Bold', color: colors.body },
  textActive: { color: colors.onAccent, fontFamily: 'Figtree-ExtraBold' },
});

/* ------------------------------------------------------------------ */
/* Switch — a hand-built toggle so it looks identical on iOS and       */
/* Android and can carry the brand colours (the platform Switch can't).*/
/* ------------------------------------------------------------------ */

export function Toggle({
  value, onValueChange, disabled = false,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      // A 27dp-tall track is the right SHAPE for a switch but the wrong size
      // for a thumb, and this one turns a whole shop's storefront on and off.
      hitSlop={slopTo(27)}
      style={[tg.track, value ? tg.trackOn : tg.trackOff, disabled && tg.disabled]}
    >
      <View style={[tg.knob, value ? tg.knobOn : tg.knobOff]} />
    </TouchableOpacity>
  );
}

// The knob changes colour with the state rather than staying one shade, and
// that is the whole reason this switch is legible. A dark knob reads at 5.4:1
// on the green ON track; the same dark knob on the OFF track was once the
// SAME hex as the card behind it — 1.0:1, literally invisible. The light knob
// on the OFF track reads at 4.3:1, and the border is what gives the track its
// edge against the card — 4.5:1 on a normal one, 5.2:1 on a muted one.
const tg = StyleSheet.create({
  track: {
    // padding 2, not 3: the border added a further 1px each side, and at
    // padding 3 the inner box drops to 19dp — one pixel shorter than the
    // 21dp knob, which squashes it into an oval.
    width: 46, height: 27, borderRadius: 14, padding: 2,
    justifyContent: 'center', borderWidth: 1,
  },
  trackOn: { backgroundColor: colors.green900, borderColor: colors.green900 },
  trackOff: { backgroundColor: colors.switchOff, borderColor: colors.faint },
  disabled: { opacity: 0.5 },
  knob: {
    width: 21, height: 21, borderRadius: 11,
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 }, elevation: 2,
  },
  knobOn: { alignSelf: 'flex-end', backgroundColor: colors.surface },
  knobOff: { alignSelf: 'flex-start', backgroundColor: colors.ink },
});

/* ------------------------------------------------------------------ */
/* Money row used on dark (green) backgrounds                          */
/* ------------------------------------------------------------------ */

export function DarkStat({ value, label }: { value: string; label: string }) {
  return (
    <View style={ds.wrap}>
      <Text style={ds.value}>{value}</Text>
      <Text style={ds.label}>{label}</Text>
    </View>
  );
}

const ds = StyleSheet.create({
  wrap: { flex: 1 },
  value: { fontSize: 20, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },
  label: { fontSize: 11, fontFamily: 'Figtree-SemiBold', color: colors.onDarkMuted, marginTop: 2 },
});

import React, { useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, StatusBar,
  TextInput, Animated, Easing, KeyboardTypeOptions, Image,
  StyleProp, ViewStyle, TextStyle,
} from 'react-native';
import { colors, radius, spacing, type as typo, shadow, money, discountPercent, layout, slopTo, icon as iconSize } from '../lib/theme';
import { Icon, IconName } from './Icon';

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

type ButtonVariant = 'primary' | 'dark' | 'outline' | 'ghost' | 'danger';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label, onPress, variant = 'primary', icon,
  loading = false, disabled = false, fullWidth = true, style,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const palette: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
    primary: { bg: colors.yellow, fg: colors.onAccent },
    dark: { bg: colors.greenFill, fg: colors.onDark },
    outline: { bg: 'transparent', fg: colors.green900, border: colors.green900 },
    ghost: { bg: colors.surfaceAlt, fg: colors.body },
    danger: { bg: colors.dangerBg, fg: colors.danger, border: colors.danger },
  };
  const p = palette[variant];
  // A disabled button states itself rather than fading. Blanket `opacity`
  // composited the dark variant's white label down to 1.8:1 against its own
  // fill — unreadable in the one state that has to explain why nothing
  // happened when it was tapped. These tokens hold 4.5:1.
  const bg = isDisabled ? colors.disabledBg : p.bg;
  const fg = isDisabled ? colors.disabledFg : p.fg;
  // Disabled keeps a border in every variant: the disabled fill is only
  // 1.1:1 against a card, so without an edge the control stops existing and
  // leaves its label floating on the page.
  const border = isDisabled ? colors.disabledFg : p.border;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      disabled={isDisabled}
      style={[
        btn.base,
        { backgroundColor: bg },
        border ? { borderWidth: 1.4, borderColor: border } : null,
        fullWidth ? null : btn.auto,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <View style={btn.inner}>
          {icon ? <Icon name={icon} size={20} color={fg} /> : null}
          <Text style={[btn.label, { color: fg }]}>{label}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const btn = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    paddingVertical: 15,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  auto: { alignSelf: 'flex-start' },
  inner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { fontSize: 15, fontFamily: 'Figtree-ExtraBold' },
});

/* ------------------------------------------------------------------ *
 * BrandMark — the Kwiko logo, rendered so it reads as a brand.        *
 * ------------------------------------------------------------------ */

// The mark used to be a 38px image dropped into a header row, which is small
// enough that the K inside it — the logo has generous internal padding — came
// out around 22px and read as a stray yellow square. Three things fix that,
// and they belong in one component so the customer app and the merchant app
// cannot drift apart:
//
//  - Size. 46 by default rather than 38, so the glyph inside lands near 28.
//  - Lift. A shadow and a hairline ring, so it sits ON the header artwork
//    instead of being absorbed into it.
//  - A safe corner radius. kwiko-logo.png has its own rounded corners baked
//    in, and the pixels outside them are WHITE, not transparent — the file
//    has no alpha channel at all. Clipping at 0.29 × size always cuts inside
//    the ~0.20 × size radius the artwork was drawn with, so the white can
//    never show up as four bright triangles at the corners.
const LOGO = require('../../assets/kwiko-logo.png');
const LOGO_SAFE_RADIUS = 0.29;

export function BrandMark({
  size = 46, style,
}: { size?: number; style?: StyleProp<ViewStyle> }) {
  const r = size * LOGO_SAFE_RADIUS;
  return (
    <View
      style={[
        // The backing colour matches the logo so an Android elevation shadow,
        // which is drawn from the view's own background, never haloes grey.
        { width: size, height: size, borderRadius: r, backgroundColor: colors.logoBacking },
        bm.wrap,
        style,
      ]}
    >
      <Image source={LOGO} style={{ width: size, height: size, borderRadius: r }} resizeMode="cover" />
      <View style={[bm.ring, { borderRadius: r }]} pointerEvents="none" />
    </View>
  );
}

const bm = StyleSheet.create({
  wrap: {
    shadowColor: '#000',
    shadowOpacity: 0.32,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  ring: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.24)',
  },
});

/* ------------------------------------------------------------------ *
 * IconButton — an icon control that is actually big enough to hit.    *
 * ------------------------------------------------------------------ */

// Scattered through the app were icon-only controls built as a bare <Icon>
// inside a 34px box, or with no box at all — a 15px pencil with a 15px tap
// area. This is the one that gets it right: a real surface, a real size, and
// a hitSlop that tops up anything deliberately drawn smaller than the 44dp
// floor for visual reasons.
export function IconButton({
  icon, onPress, tone = 'onDark', size = iconSize.md, box = layout.minTarget,
  disabled = false, style,
}: {
  icon: IconName;
  onPress: () => void;
  /** onDark sits in a green header; surface on a card; accent is the brand. */
  tone?: 'onDark' | 'surface' | 'accent' | 'danger';
  size?: number;
  box?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const tones = {
    onDark: { bg: colors.onDarkSurface, fg: colors.onDark, border: colors.onDarkBorder },
    // The border is `faint`, not `line`. This tone's fill is surfaceAlt, and
    // surfaceAlt is exactly the background of a muted (out-of-stock) card —
    // so on those rows the button's fill is invisible and the border is the
    // only thing saying "this is a button". At `line` that border sits at
    // 1.2:1 against the same card; `faint` puts it at 4.7:1 and it reads.
    surface: { bg: colors.surfaceAlt, fg: colors.body, border: colors.faint },
    accent: { bg: colors.green100, fg: colors.green900, border: colors.green100 },
    danger: { bg: colors.dangerBg, fg: colors.danger, border: colors.dangerBg },
  } as const;
  const p = tones[tone];

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      disabled={disabled}
      hitSlop={slopTo(box)}
      style={[
        ib.base,
        { width: box, height: box, backgroundColor: p.bg, borderColor: p.border },
        disabled && ib.disabled,
        style,
      ]}
    >
      <Icon name={icon} size={size} color={p.fg} />
    </TouchableOpacity>
  );
}

const ib = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.45 },
});

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

export function Card({
  children, style, padded = true,
}: { children: React.ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  return (
    <View style={[card.base, padded ? card.padded : null, style]}>{children}</View>
  );
}

const card = StyleSheet.create({
  base: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow.card,
  },
  padded: { padding: spacing.lg },
});

/* ------------------------------------------------------------------ */
/* Pill / badge                                                        */
/* ------------------------------------------------------------------ */

type PillTone = 'success' | 'danger' | 'warn' | 'neutral';

export function Pill({ label, tone = 'neutral' }: { label: string; tone?: PillTone }) {
  const tones: Record<PillTone, { bg: string; fg: string }> = {
    success: { bg: colors.green100, fg: colors.green900 },
    danger: { bg: colors.dangerBg, fg: colors.danger },
    warn: { bg: colors.warnBg, fg: colors.warn },
    neutral: { bg: colors.surfaceAlt, fg: colors.body },
  };
  const p = tones[tone];
  return (
    <View style={[pill.base, { backgroundColor: p.bg }]}>
      <Text style={[pill.text, { color: p.fg }]}>{label}</Text>
    </View>
  );
}

const pill = StyleSheet.create({
  base: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, alignSelf: 'flex-start' },
  text: { fontSize: 11, fontFamily: 'Figtree-ExtraBold' },
});

/* ------------------------------------------------------------------ */
/* Section header                                                      */
/* ------------------------------------------------------------------ */

export function SectionHeader({
  title, actionLabel, onAction, style,
}: { title: string; actionLabel?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[section.row, style]}>
      <Text style={section.title}>{title}</Text>
      {actionLabel && onAction ? (
        <TouchableOpacity onPress={onAction} hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}>
          <Text style={section.action}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const section = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginHorizontal: spacing.lg, marginTop: spacing.xxl, marginBottom: spacing.lg,
  },
  title: { ...typo.h3, color: colors.ink },
  action: { color: colors.green900, fontFamily: 'Figtree-Bold', fontSize: 12.5 },
});

/* ------------------------------------------------------------------ */
/* Empty state                                                         */
/* ------------------------------------------------------------------ */

export function EmptyState({
  icon = 'box', title, subtitle, actionLabel, onAction, style,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  // Screens where the empty state replaces a scroll view use this to reserve
  // room for the floating tab bar.
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[empty.wrap, style]}>
      <View style={empty.iconWrap}>
        <Icon name={icon} size={30} color={colors.faint} />
      </View>
      <Text style={empty.title}>{title}</Text>
      {subtitle ? <Text style={empty.sub}>{subtitle}</Text> : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="dark" onPress={onAction} fullWidth={false} style={empty.action} />
      ) : null}
    </View>
  );
}

const empty = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: spacing.xxl },
  iconWrap: {
    width: 82, height: 82, borderRadius: 28, backgroundColor: colors.surfaceAlt,
    borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg,
  },
  title: { ...typo.h3, color: colors.ink, textAlign: 'center' },
  sub: { ...typo.body, color: colors.muted, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  action: { marginTop: spacing.xl },
});

/* ------------------------------------------------------------------ */
/* Loading                                                             */
/* ------------------------------------------------------------------ */

export function LoadingView({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[loading.wrap, style]}>
      <ActivityIndicator size="large" color={colors.green900} />
    </View>
  );
}

const loading = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
});

/* ------------------------------------------------------------------ */
/* Row of label + value (bill lines, detail rows)                      */
/* ------------------------------------------------------------------ */

export function DetailRow({
  label, value, strong = false, labelStyle, valueStyle,
}: {
  label: string;
  value: string;
  strong?: boolean;
  labelStyle?: StyleProp<TextStyle>;
  valueStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={detail.row}>
      <Text style={[detail.label, strong ? detail.strong : null, labelStyle]} numberOfLines={2}>
        {label}
      </Text>
      <Text style={[detail.value, strong ? detail.strong : null, valueStyle]}>{value}</Text>
    </View>
  );
}

const detail = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, gap: spacing.md },
  label: { ...typo.body, color: colors.body, flex: 1 },
  value: { ...typo.bodyStrong, color: colors.ink },
  strong: { fontSize: 16, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
});

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: colors.line, marginVertical: spacing.md }, style]} />;
}

/* ------------------------------------------------------------------ */
/* Status bar                                                          */
/* ------------------------------------------------------------------ */

// Named for the old light theme, where a white screen pushed over a green one
// needed dark status-bar glyphs. The app is dark now, so every screen wants
// light glyphs — this stays as the single place that decides, rather than
// scattering <StatusBar> through the screens again.
export function DarkStatusBar() {
  return <StatusBar barStyle="light-content" />;
}

/* ------------------------------------------------------------------ */
/* Screen header — the green band for pushed sub-screens               */
/* ------------------------------------------------------------------ */

// Sub-screens (address book, profile, settings) get the same green band as
// Home and the merchant tabs instead of the plain white native header, so
// moving deeper into the app doesn't feel like leaving it. It draws its own
// back button, so screens using it set headerShown: false.
export function ScreenHeader({
  title, subtitle, onBack, right, children,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <View style={sh.wrap}>
      <StatusBar barStyle="light-content" />
      <View style={sh.row}>
        {onBack ? (
          <TouchableOpacity style={sh.backBtn} onPress={onBack} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Icon name="chevronRight" size={19} color={colors.onDark} style={sh.backIcon} />
          </TouchableOpacity>
        ) : null}
        <View style={sh.titleWrap}>
          {subtitle ? <Text style={sh.subtitle}>{subtitle}</Text> : null}
          <Text style={sh.title} numberOfLines={1}>{title}</Text>
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

const sh = StyleSheet.create({
  wrap: {
    backgroundColor: colors.headerBg,
    paddingTop: 52,
    paddingHorizontal: spacing.lg + 2,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    // The lining, drawn along the edge the band actually shows.
    borderBottomWidth: 1,
    borderColor: colors.goldLine,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  backBtn: {
    width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.onDarkSurface,
    borderWidth: 1, borderColor: colors.onDarkBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  // One chevron asset, flipped, rather than shipping a second near-identical PNG.
  backIcon: { transform: [{ rotate: '180deg' }] },
  titleWrap: { flex: 1 },
  subtitle: { ...typo.tiny, fontSize: 9.5, fontFamily: 'Figtree-Regular', color: colors.onDarkMuted },
  title: { fontSize: 19, fontFamily: 'Figtree-ExtraBold', color: colors.onDark, marginTop: 2 },
});

/* ------------------------------------------------------------------ */
/* Avatar                                                              */
/* ------------------------------------------------------------------ */

// Initials rather than a photo: there is no image upload in the app yet,
// and a coloured circle with initials reads as a real profile where a
// generic silhouette reads as a placeholder nobody filled in.
export function Avatar({
  name, size = 52, tone = 'yellow', style,
}: {
  name?: string | null;
  size?: number;
  tone?: 'yellow' | 'green' | 'light';
  style?: StyleProp<ViewStyle>;
}) {
  const initials = (name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');

  const tones = {
    yellow: { bg: colors.yellow, fg: colors.onAccent },
    green: { bg: colors.green100, fg: colors.green900 },
    light: { bg: colors.onDarkSurface, fg: colors.onDark },
  } as const;
  const p = tones[tone];

  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 3.2, backgroundColor: p.bg },
        av.wrap,
        style,
      ]}
    >
      {initials ? (
        <Text style={[av.text, { color: p.fg, fontSize: size * 0.38 }]}>{initials}</Text>
      ) : (
        <Icon name="user" size={size * 0.44} color={p.fg} />
      )}
    </View>
  );
}

const av = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: 'Figtree-ExtraBold', letterSpacing: 0.4 },
});

/* ------------------------------------------------------------------ */
/* List row — the settings/menu row                                    */
/* ------------------------------------------------------------------ */

export function ListRow({
  icon, label, value, onPress, tone = 'default', right, last = false,
}: {
  icon: IconName;
  label: string;
  value?: string;
  onPress?: () => void;
  tone?: 'default' | 'danger';
  right?: React.ReactNode;
  last?: boolean;
}) {
  const fg = tone === 'danger' ? colors.danger : colors.ink;
  const iconBg = tone === 'danger' ? colors.dangerBg : colors.green100;
  const iconFg = tone === 'danger' ? colors.danger : colors.green900;

  const body = (
    <View style={[lr.row, last && lr.rowLast]}>
      <View style={[lr.iconWrap, { backgroundColor: iconBg }]}>
        <Icon name={icon} size={19} color={iconFg} />
      </View>
      <Text style={[lr.label, { color: fg }]} numberOfLines={1}>{label}</Text>
      {value ? <Text style={lr.value} numberOfLines={1}>{value}</Text> : null}
      {right ?? (onPress ? <Icon name="chevronRight" size={17} color={colors.faint} /> : null)}
    </View>
  );

  if (!onPress) return body;
  return <TouchableOpacity activeOpacity={0.7} onPress={onPress}>{body}</TouchableOpacity>;
}

const lr = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.md + 1,
    borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  rowLast: { borderBottomWidth: 0 },
  iconWrap: {
    width: 34, height: 34, borderRadius: radius.sm + 2,
    alignItems: 'center', justifyContent: 'center',
  },
  label: { ...typo.bodyStrong, flex: 1 },
  value: { ...typo.small, color: colors.muted, maxWidth: 130 },
});

/* ------------------------------------------------------------------ */
/* Field — labelled text input                                         */
/* ------------------------------------------------------------------ */

export function Field({
  label, value, onChangeText, placeholder, hint, error,
  keyboardType = 'default', multiline = false, maxLength, autoCapitalize = 'sentences',
  prefix, editable = true, style,
}: {
  label: string;
  value: string;
  onChangeText?: (next: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string | null;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  maxLength?: number;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  prefix?: string;
  editable?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[fld.wrap, style]}>
      <Text style={fld.label}>{label}</Text>
      <View
        style={[
          fld.box,
          multiline && fld.boxMultiline,
          !editable && fld.boxDisabled,
          error ? fld.boxError : null,
        ]}
      >
        {prefix ? <Text style={fld.prefix}>{prefix}</Text> : null}
        <TextInput
          style={[fld.input, multiline && fld.inputMultiline]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          keyboardType={keyboardType}
          multiline={multiline}
          maxLength={maxLength}
          autoCapitalize={autoCapitalize}
          editable={editable}
          textAlignVertical={multiline ? 'top' : 'center'}
        />
      </View>
      {error ? (
        <Text style={fld.error}>{error}</Text>
      ) : hint ? (
        <Text style={fld.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

const fld = StyleSheet.create({
  wrap: { gap: 7 },
  label: { ...typo.tiny, fontSize: 10, fontFamily: 'Figtree-Regular', color: colors.muted },
  box: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md, borderWidth: 1.4, borderColor: colors.line,
    paddingHorizontal: spacing.lg, minHeight: 50,
  },
  boxMultiline: { minHeight: 92, paddingVertical: spacing.md, alignItems: 'flex-start' },
  boxDisabled: { backgroundColor: colors.surfaceAlt },
  boxError: { borderColor: colors.danger },
  prefix: { ...typo.bodyStrong, color: colors.muted },
  input: { flex: 1, ...typo.bodyStrong, color: colors.ink, paddingVertical: 0 },
  inputMultiline: { minHeight: 68, lineHeight: 20 },
  hint: { fontSize: 11, color: colors.muted, fontFamily: 'Figtree-Medium', lineHeight: 15 },
  error: { fontSize: 11, color: colors.danger, fontFamily: 'Figtree-Bold', lineHeight: 15 },
});

/* ------------------------------------------------------------------ */
/* Stepper — quantity − 2 +                                            */
/* ------------------------------------------------------------------ */

export function Stepper({
  quantity, onAdd, onRemove, compact = false,
}: {
  quantity: number;
  onAdd: () => void;
  onRemove: () => void;
  compact?: boolean;
}) {
  const box = compact ? 26 : 30;
  return (
    <View style={[stp.wrap, { height: box + 6 }]}>
      <TouchableOpacity
        style={[stp.btn, { width: box, height: box }]}
        onPress={onRemove}
        hitSlop={slopTo(box)}
      >
        <Icon name="minus" size={compact ? 13 : 15} color={colors.green900} />
      </TouchableOpacity>
      <Text style={[stp.count, compact && stp.countCompact]}>{quantity}</Text>
      <TouchableOpacity
        style={[stp.btn, { width: box, height: box }]}
        onPress={onAdd}
        hitSlop={slopTo(box)}
      >
        <Icon name="plus" size={compact ? 13 : 15} color={colors.green900} />
      </TouchableOpacity>
    </View>
  );
}

const stp = StyleSheet.create({
  wrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.green100, borderRadius: radius.md, paddingHorizontal: 3,
  },
  btn: { alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 26, textAlign: 'center', fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  countCompact: { minWidth: 22, fontSize: 13, fontFamily: 'Figtree-Regular' },
});

/* ------------------------------------------------------------------ */
/* Price — selling price with optional struck-out MRP + discount badge */
/* ------------------------------------------------------------------ */

// One component so an offer looks identical everywhere it appears: the
// customer catalogue, search results, the cart, and the merchant's own
// preview of what shoppers will see.
export function Price({
  price, mrp, size = 'md', offLabel,
}: {
  price: number;
  mrp?: number | null;
  size?: 'sm' | 'md' | 'lg';
  offLabel?: string;
}) {
  const off = discountPercent(price, mrp ?? null);
  const scale = { sm: 13, md: 15, lg: 18 }[size];

  return (
    <View style={pr.row}>
      <Text style={[pr.price, { fontSize: scale }]}>{money(price)}</Text>
      {off != null ? (
        <>
          <Text style={[pr.mrp, { fontSize: scale - 2.5 }]}>{money(mrp as number)}</Text>
          <View style={pr.badge}>
            <Text style={pr.badgeText}>{off}%{offLabel ? ` ${offLabel}` : ''}</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

const pr = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  price: { fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  mrp: { fontFamily: 'Figtree-SemiBold', color: colors.faint, textDecorationLine: 'line-through' },
  badge: { backgroundColor: colors.warnBg, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  badgeText: { fontSize: 10, fontFamily: 'Figtree-ExtraBold', color: colors.warn },
});

/* ------------------------------------------------------------------ */
/* Star rating — read-only display or tappable input                   */
/* ------------------------------------------------------------------ */

export function Stars({
  rating, size = 16, onChange,
}: {
  rating: number;
  size?: number;
  onChange?: (next: number) => void;
}) {
  const interactive = !!onChange;
  return (
    // Interactive stars carry their spacing as padding INSIDE each touchable
    // rather than as a gap between them, so the whole strip is live and the
    // targets grow without overlapping. A hitSlop cannot do this job here:
    // slop wide enough to matter would spill onto the neighbouring star, and
    // whichever view happens to be on top would swallow the tap — a rating
    // control that quietly records four when you meant three.
    <View style={[str.row, interactive && str.rowTap]}>
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= Math.round(rating);
        const star = (
          <Icon name="star" size={size} color={filled ? colors.star : colors.switchOff} />
        );
        if (!onChange) return <View key={n}>{star}</View>;
        return (
          <TouchableOpacity key={n} style={str.tap} onPress={() => onChange(n)}>
            {star}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const str = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowTap: { gap: 0, marginHorizontal: -6 },
  tap: { paddingHorizontal: 6, paddingVertical: 11 },
});

/* ------------------------------------------------------------------ */
/* Skeleton — shimmering placeholder while data loads                  */
/* ------------------------------------------------------------------ */

// A pulsing block shaped like the content that is coming beats a centred
// spinner: the screen keeps its layout, so nothing jumps when the data
// lands, and the wait reads as "loading this list" rather than "frozen".
export function Skeleton({
  width, height = 14, radius: r = radius.sm, style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });

  return (
    <Animated.View
      style={[
        { width: width ?? '100%', height, borderRadius: r, backgroundColor: colors.skeleton, opacity },
        style,
      ]}
    />
  );
}

// Card-shaped skeletons for list screens. `rows` controls how many.
export function SkeletonList({ rows = 4, style }: { rows?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[sk.wrap, style]}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={sk.card}>
          <Skeleton width={46} height={46} radius={radius.md} />
          <View style={sk.lines}>
            <Skeleton width="62%" height={13} />
            <Skeleton width="38%" height={11} />
          </View>
          <Skeleton width={54} height={22} radius={radius.sm} />
        </View>
      ))}
    </View>
  );
}

const sk = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.line, padding: spacing.lg,
  },
  lines: { flex: 1, gap: 8 },
});

/* ------------------------------------------------------------------ *
 * VegMark — the green/brown square every Indian food listing carries. *
 * ------------------------------------------------------------------ */

// Regulation-shaped rather than decorative: a bordered square with a filled
// dot inside, green for vegetarian and dark red for not. Customers scan for
// this before they read anything else on a meat or restaurant listing, so it
// sits ahead of the name, not buried in the description.
export function VegMark({ veg, size = 13 }: { veg: boolean; size?: number }) {
  const tone = veg ? '#3DBE6A' : '#EF5A4C';
  return (
    <View
      style={[
        vm.box,
        { width: size, height: size, borderColor: tone, borderRadius: Math.max(2, size * 0.18) },
      ]}
    >
      <View style={[vm.dot, { width: size * 0.44, height: size * 0.44, borderRadius: size * 0.22, backgroundColor: tone }]} />
    </View>
  );
}

const vm = StyleSheet.create({
  box: { borderWidth: 1.4, alignItems: 'center', justifyContent: 'center' },
  dot: {},
});

/* ------------------------------------------------------------------ *
 * RatingChip — a shop's score, or an honest "New" when it has none.   *
 * ------------------------------------------------------------------ */

export function RatingChip({
  rating,
  count,
  newLabel,
  tone = 'dark',
}: {
  rating?: number | null;
  count?: number | null;
  newLabel: string;
  // 'dark' sits on a card surface; 'light' sits on artwork or a green header.
  tone?: 'dark' | 'light';
}) {
  const has = (count ?? 0) > 0 && (rating ?? 0) > 0;
  const bg = tone === 'light' ? 'rgba(8,11,9,0.68)' : colors.surfaceAlt;
  const fg = tone === 'light' ? colors.onDark : colors.body;

  if (!has) {
    return (
      <View style={[rc.chip, { backgroundColor: bg }]}>
        <Text style={[rc.new, { color: fg }]}>{newLabel}</Text>
      </View>
    );
  }
  return (
    <View style={[rc.chip, { backgroundColor: bg }]}>
      <Icon name="star" size={13} color={colors.star} />
      <Text style={[rc.value, { color: fg }]}>{(rating as number).toFixed(1)}</Text>
    </View>
  );
}

const rc = StyleSheet.create({
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 3,
  },
  value: { fontSize: 10.5, fontFamily: 'Figtree-ExtraBold' },
  new: { fontSize: 9.5, fontFamily: 'Figtree-ExtraBold', letterSpacing: 0.3 },
});

/* ------------------------------------------------------------------ *
 * ChipRow — the filter/sort strip used by the browse screens.         *
 * ------------------------------------------------------------------ */

export function Chip({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      style={[ch.chip, active && ch.chipActive]}
    >
      {icon ? (
        <Icon name={icon} size={15} color={active ? colors.onAccent : colors.muted} />
      ) : null}
      <Text style={[ch.text, active && ch.textActive]} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

const ch = StyleSheet.create({
  chip: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    // minHeight rather than a hitSlop: chips sit shoulder to shoulder in a
    // scrolling row, and slop wide enough to reach 44 would spill onto the
    // chip beside it and steal its taps.
    minHeight: 40,
    paddingHorizontal: 14, paddingVertical: 9,
    borderRadius: radius.pill, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.green900, borderColor: colors.green900 },
  text: { fontSize: 12, fontFamily: 'Figtree-Bold', color: colors.body },
  textActive: { color: colors.onAccent, fontFamily: 'Figtree-ExtraBold' },
});

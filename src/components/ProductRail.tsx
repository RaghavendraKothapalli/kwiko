import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { colors, radius, spacing, type as typo } from '../lib/theme';
import { useDisplay, fs } from '../lib/DisplayContext';
import { Icon, IconName } from './Icon';
import { Skeleton } from './ui';
import { ProductCard, CARD_WIDTH } from './ProductCard';
import { Product } from '../lib/types';

// One horizontal rail of product cards with a titled header, used by the
// cart and the tracking screen. Home has its own copy of this shape inline;
// it is left alone deliberately — Home's rails carry a different section
// header and rewriting them is a change to a screen that already works.
//
// Two rules baked in rather than left to the caller:
//  - An empty rail renders NOTHING. A "no suggestions" empty state in the
//    middle of a checkout flow is worse than silence.
//  - The skeleton shows only while loading AND only if we do not yet know
//    the rail is empty, so a customer with no history never sees three grey
//    cards fade into nothing.

export function ProductRail({
  title,
  subtitle,
  icon,
  tone = 'default',
  products,
  loading = false,
  onCardPress,
  actionLabel,
  onAction,
  style,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  /** `accent` puts the icon in a gold well — used for "picked for you". */
  tone?: 'default' | 'accent';
  products: Product[];
  loading?: boolean;
  onCardPress?: (product: Product) => void;
  actionLabel?: string;
  onAction?: () => void;
  style?: any;
}) {
  // Hooks run before the early return — a conditional hook is the one thing
  // React will not forgive, and this component returns null constantly.
  const { scale } = useDisplay();
  const s = stylesFor(scale);

  if (!loading && products.length === 0) return null;

  return (
    <View style={style}>
      <View style={s.head}>
        {icon ? (
          <View style={[s.iconWell, tone === 'accent' && s.iconWellAccent]}>
            <Icon
              name={icon}
              size={17}
              color={tone === 'accent' ? colors.goldSoft : colors.green900}
            />
          </View>
        ) : null}

        <View style={s.headText}>
          <Text style={s.title} numberOfLines={1}>{title}</Text>
          {subtitle ? (
            <Text style={s.sub} numberOfLines={1}>{subtitle}</Text>
          ) : null}
        </View>

        {actionLabel && onAction ? (
          <TouchableOpacity
            onPress={onAction}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Text style={s.action}>{actionLabel}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {loading ? (
        <View style={s.skeletonRow}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={s.skeletonCard}>
              <Skeleton height={112} radius={radius.md} />
              <Skeleton width="70%" height={12} />
              <Skeleton width="45%" height={10} />
            </View>
          ))}
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.rail}
        >
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              shopId={product.shop_id}
              showShop
              onPress={onCardPress ? () => onCardPress(product) : undefined}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

// Scales with the customer's catalogue text setting, same as the cards the
// rail is holding — a rail whose heading stayed put while its contents grew
// would look like a bug rather than a setting.
const makeStyles = (z: number) => StyleSheet.create({
  head: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    marginHorizontal: spacing.lg, marginBottom: spacing.md,
  },
  iconWell: {
    width: 32, height: 32, borderRadius: radius.md,
    backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  iconWellAccent: { backgroundColor: colors.surfaceAlt },
  headText: { flex: 1 },
  title: { ...typo.h3, fontSize: fs(typo.h3.fontSize, z), color: colors.ink },
  sub: {
    ...typo.small, fontSize: fs(typo.small.fontSize, z),
    color: colors.muted, fontFamily: 'Figtree-Medium', marginTop: 2,
  },
  action: { color: colors.green900, fontFamily: 'Figtree-Bold', fontSize: fs(13, z) },

  rail: { gap: spacing.md, paddingHorizontal: spacing.lg },
  skeletonRow: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg },
  skeletonCard: { width: CARD_WIDTH, gap: spacing.sm },
});

const sheetCache = new Map<number, ReturnType<typeof makeStyles>>();
const stylesFor = (z: number) => {
  let sheet = sheetCache.get(z);
  if (!sheet) {
    sheet = makeStyles(z);
    sheetCache.set(z, sheet);
  }
  return sheet;
};

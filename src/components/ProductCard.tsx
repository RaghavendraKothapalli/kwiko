import React, { useState } from 'react';
import {
  View, Text, Image, ImageBackground, TouchableOpacity, StyleSheet, Alert,
  StyleProp, ViewStyle,
} from 'react-native';
import { useCart } from '../lib/CartContext';
import { useAuth } from '../lib/AuthContext';
import { useLanguage } from '../lib/LanguageContext';
import { subscribeToRestock } from '../lib/notifications';
import { colors, radius, spacing, money, discountPercent } from '../lib/theme';
import { Icon } from './Icon';
import { tileForCategory } from './art';
import { categoryDef } from '../lib/catalog';
import { VegMark } from './ui';
import { Product } from '../lib/types';

// The card the whole customer app is built around: home rails, the shop
// catalogue, category browse and search all render this, so a product looks
// identical everywhere and only has to be restyled once.
//
// Three deliberate choices:
//  - The image well is built from the product's CATEGORY, not from its id.
//    Every chicken card gets the same warm backdrop and a drumstick glyph,
//    every fish card a cold one and a fish. A grid then reads as a system
//    instead of as a dozen unrelated gradients, and a catalogue with no
//    photography still tells you what you are looking at. A real `image_url`
//    is drawn on top, so artwork is the floor and never the ceiling.
//  - ADD turns into a stepper in place, so adding a second unit never moves
//    the button out from under the thumb.
//  - The veg / non-veg mark shows on food and meat only. On a bag of rice it
//    is noise; on a biryani it is the first thing anyone looks for.

export const CARD_WIDTH = 156;

const one = <T,>(rel: T | T[] | null | undefined): T | null =>
  Array.isArray(rel) ? rel[0] ?? null : rel ?? null;

export function ProductCard({
  product,
  shopId,
  width = CARD_WIDTH,
  onPress,
  disabled = false,
  showShop = false,
  style,
}: {
  product: Product;
  shopId: string;
  width?: number;
  onPress?: () => void;
  disabled?: boolean;
  /** Cross-shop lists (home rails, category browse, search) say where it came from. */
  showShop?: boolean;
  // Rails want the fixed CARD_WIDTH; grids want a percentage. `style` lands
  // after the width so a grid can override it without a second component.
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useLanguage();
  const { items, addItem, removeItem, wouldSwitchShop } = useCart();
  const { customerId } = useAuth();

  const quantity = items.find((i) => i.product.id === product.id)?.quantity ?? 0;

  // Local only — there is no fetch-on-mount check of whether this customer
  // is already watching this product, so a card re-rendered from a fresh
  // list (leaving a screen and coming back) shows "Notify me" again even for
  // a product they already asked about. Tapping it a second time is still
  // harmless: subscribeToRestock treats "already watching" as success, not
  // an error, so nothing breaks — the only cost is the button occasionally
  // undersells that it already knows.
  const [notifyRequested, setNotifyRequested] = useState(false);
  const [notifyBusy, setNotifyBusy] = useState(false);

  const notifyMe = async () => {
    if (!customerId || notifyBusy || notifyRequested) return;
    setNotifyBusy(true);
    const ok = await subscribeToRestock(customerId, product.id);
    setNotifyBusy(false);
    if (ok) setNotifyRequested(true);
  };

  // A rail on Home can list products from several shops. Adding across shops
  // resets the cart, so ask first rather than silently emptying it.
  const add = () => {
    if (wouldSwitchShop(shopId)) {
      Alert.alert(t('switchShopTitle'), t('switchShopSub'), [
        { text: t('cancel'), style: 'cancel' },
        { text: t('switchShopConfirm'), style: 'destructive', onPress: () => addItem(product, shopId) },
      ]);
      return;
    }
    addItem(product, shopId);
  };

  const off = discountPercent(product.price, product.mrp);
  const outOfStock = disabled || !product.is_available;
  const def = categoryDef(product.category);
  const marked = def?.vertical === 'meat' || def?.vertical === 'food';
  const shopName = one(product.shops)?.name;

  return (
    <TouchableOpacity
      activeOpacity={onPress ? 0.85 : 1}
      onPress={onPress}
      style={[s.card, { width }, style]}
    >
      <ImageBackground
        source={tileForCategory(product.category, product.id)}
        style={s.well}
        imageStyle={s.wellImage}
      >
        {product.image_url ? (
          <Image source={{ uri: product.image_url }} style={s.photo} resizeMode="contain" />
        ) : (
          <View style={s.glyphWrap}>
            {/* Bigger and a shade stronger than it was. At 34px and 0.34
                alpha the glyph was a smudge in a 128px well — it read as a
                gradient with a flaw in it rather than as "this is chicken".
                It is still deliberately below the price and the name in the
                visual order: a backdrop that identifies, not a foreground
                that competes. */}
            <Icon name={def?.icon ?? 'box'} size={46} color="rgba(255,255,255,0.42)" />
          </View>
        )}

        {off != null ? (
          <View style={s.offBadge}>
            <Text style={s.offText}>{off}% {t('mOff')}</Text>
          </View>
        ) : null}

        {outOfStock ? (
          <View style={s.stockVeil}>
            <Text style={s.stockText}>{t('mOutOfStock')}</Text>
            {customerId ? (
              <TouchableOpacity
                style={[s.notifyBtn, notifyRequested && s.notifyBtnDone]}
                onPress={notifyMe}
                disabled={notifyBusy || notifyRequested}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <Icon
                  name={notifyRequested ? 'checkCircle' : 'bell'}
                  size={12}
                  color={notifyRequested ? colors.green900 : colors.onAccent}
                />
                <Text style={[s.notifyText, notifyRequested && s.notifyTextDone]}>
                  {notifyRequested ? t('notifyRequested') : t('notifyMe')}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : quantity === 0 ? (
          <TouchableOpacity
            activeOpacity={0.8}
            style={s.addBtn}
            onPress={add}
            // Vertical only. ADD already carries 13dp of horizontal padding
            // of its own, so any sideways slop reaches past the button onto
            // the artwork — where a tap is supposed to open the shop, not add
            // to the cart. Its height is the part that needed the help.
            hitSlop={{ top: 10, bottom: 8, left: 0, right: 0 }}
          >
            <Text style={s.addText}>{t('add').toUpperCase()}</Text>
          </TouchableOpacity>
        ) : (
          // Outward slop is capped at 6 — exactly the pill's own horizontal
          // padding — so neither control reaches past the green edge onto the
          // artwork behind it. That matters most for −: at quantity 1 it drops
          // the line entirely, and at slop 10 it claimed a 4dp strip of image
          // where a tap is supposed to open the shop instead. Inward slop
          // stays at 2 against 16dp of counter, so − and + cannot meet.
          <View style={s.qtyBtn}>
            <TouchableOpacity
              style={s.qtyTap}
              onPress={() => removeItem(product.id)}
              hitSlop={{ top: 10, bottom: 8, left: 6, right: 2 }}
            >
              <Icon name="minus" size={16} color={colors.onAccent} />
            </TouchableOpacity>
            <Text style={s.qtyText}>{quantity}</Text>
            <TouchableOpacity
              style={s.qtyTap}
              onPress={add}
              hitSlop={{ top: 10, bottom: 8, left: 2, right: 6 }}
            >
              <Icon name="plus" size={16} color={colors.onAccent} />
            </TouchableOpacity>
          </View>
        )}
      </ImageBackground>

      <View style={s.body}>
        <View style={s.priceRow}>
          {marked ? <VegMark veg={product.is_veg !== false} size={12} /> : null}
          <Text style={s.price}>{money(product.price)}</Text>
          {off != null ? <Text style={s.mrp}>{money(product.mrp as number)}</Text> : null}
        </View>

        <Text style={s.name} numberOfLines={2}>{product.name}</Text>

        <View style={s.metaRow}>
          <View style={s.unitChip}>
            <Text style={s.unitText}>{product.unit}</Text>
          </View>
          {showShop && shopName ? (
            <Text style={s.shopText} numberOfLines={1}>{shopName}</Text>
          ) : (
            <View style={s.etaRow}>
              <Icon name="clock" size={13} color={colors.muted} />
              <Text style={s.etaText}>{t('deliveryTime')}</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },

  well: { height: 128, justifyContent: 'flex-end' },
  wellImage: { resizeMode: 'cover' },
  photo: { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0, margin: spacing.sm },
  glyphWrap: {
    position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0,
    alignItems: 'center', justifyContent: 'center',
  },

  offBadge: {
    position: 'absolute', top: spacing.sm, left: spacing.sm,
    backgroundColor: colors.yellow, borderRadius: radius.sm,
    paddingHorizontal: 6, paddingVertical: 3,
  },
  offText: { fontSize: 9.5, fontWeight: '800', color: colors.onAccent },

  // ADD and the stepper both sit in the same bottom-right slot so the control
  // never jumps position when the first unit is added.
  addBtn: {
    position: 'absolute', right: spacing.sm, bottom: spacing.sm,
    backgroundColor: colors.green900, borderRadius: radius.sm + 2,
    minHeight: 38, justifyContent: 'center',
    paddingHorizontal: spacing.md + 1, paddingVertical: 8,
  },
  addText: { fontSize: 12, fontWeight: '800', color: colors.onAccent, letterSpacing: 0.5 },

  qtyBtn: {
    position: 'absolute', right: spacing.sm, bottom: spacing.sm,
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.green900, borderRadius: radius.sm + 2,
    minHeight: 38,
    paddingHorizontal: 6, paddingVertical: 5,
  },
  qtyTap: { paddingHorizontal: 6, paddingVertical: 4 },
  qtyText: { minWidth: 16, textAlign: 'center', fontSize: 12, fontWeight: '800', color: colors.onAccent },

  stockVeil: {
    position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0,
    backgroundColor: 'rgba(8,11,9,0.72)',
    alignItems: 'center', justifyContent: 'center',
  },
  stockText: { fontSize: 11, fontWeight: '800', color: colors.onDarkMuted },
  notifyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    marginTop: 8, backgroundColor: colors.green900,
    borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5,
  },
  // Yellow rather than a second shade of green: green here would read as
  // just a darker version of the same "tap me" button, and the whole point
  // is to say this one is already done, not offering the same action twice.
  notifyBtnDone: { backgroundColor: colors.yellow },
  notifyText: { fontSize: 10, fontWeight: '800', color: colors.onAccent },
  notifyTextDone: { color: colors.onAccent },

  body: { padding: spacing.md, gap: 5 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  price: { fontSize: 14.5, fontWeight: '800', color: colors.ink },
  mrp: { fontSize: 11.5, fontWeight: '600', color: colors.faint, textDecorationLine: 'line-through' },
  name: { fontSize: 12.5, fontWeight: '700', color: colors.body, lineHeight: 17, minHeight: 34 },

  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  unitChip: {
    backgroundColor: colors.surfaceAlt, borderRadius: radius.sm,
    paddingHorizontal: 7, paddingVertical: 3,
  },
  unitText: { fontSize: 10, fontWeight: '700', color: colors.muted },
  etaRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  etaText: { fontSize: 9.5, fontWeight: '700', color: colors.muted },
  shopText: { flex: 1, textAlign: 'right', fontSize: 9.5, fontWeight: '700', color: colors.muted },
});

export default ProductCard;

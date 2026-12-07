import React, { useState } from 'react';
import {
  View, Text, Image, ImageBackground, TouchableOpacity, StyleSheet, Alert,
  StyleProp, ViewStyle,
} from 'react-native';
import { useCart } from '../lib/CartContext';
import { useAuth } from '../lib/AuthContext';
import { useLanguage } from '../lib/LanguageContext';
import { subscribeToRestock } from '../lib/notifications';
import { colors, radius, spacing, fonts, money, discountPercent } from '../lib/theme';
import { useDisplay, fs } from '../lib/DisplayContext';
import { Icon } from './Icon';
import { tileForCategory, hasCategoryArt } from './art';
import { categoryDef, isBookable } from '../lib/catalog';
import { VegMark } from './ui';
import { Product } from '../lib/types';

// The card the whole customer app is built around: home rails, the shop
// catalogue, category browse and search all render this, so a product looks
// identical everywhere and only has to be restyled once.
//
// Three choices carried over from the first build:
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
//
// WHAT CHANGED IN THIS PASS, and why.
//
// The unit and the veg mark moved ONTO the image. They are properties of the
// thing in the picture, not of the sales copy underneath it, and moving them
// up bought the body four clear lines for what actually sells: price, saving,
// name, speed. Every quick-commerce app has converged on this layout
// independently, which is usually a sign it is right.
//
// The discount stopped being a corner sticker and became A LINE OF TEXT. A
// "20% OFF" flag pinned to artwork is decoration — it competes with the
// product and says nothing about money. "₹56, was ₹60, 6% off MRP" sitting
// directly under the price is the same fact placed where a shopper is
// already looking, and it reads as a reason rather than as a badge.
//
// The steep-discount price badge is rationed ON PURPOSE. Gold on near-black
// is the loudest thing this app can draw, so it fires only past
// HOT_DISCOUNT — roughly one card in a grid. Lower that threshold and every
// card shouts, which is the same as no card shouting.

// 168, not 156. The card is the single most-read surface in the app and the
// narrower box was forcing every line inside it down a size to fit — which is
// how the price, the name and the delivery time all ended up smaller than the
// things around them. Widening the box first, then setting the type to the
// box, is the right order; twelve extra points here buys back four or five on
// every line of copy. Two still fit side by side with a comfortable gutter on
// a 360dp phone, which is the narrowest screen this app targets.
export const CARD_WIDTH = 168;

/** Past this, the price gets the gold badge instead of plain text. */
const HOT_DISCOUNT = 20;

const one = <T,>(rel: T | T[] | null | undefined): T | null =>
  Array.isArray(rel) ? rel[0] ?? null : rel ?? null;

/** "6k+" rather than "6,214" — a crowd signal is about the order of
 *  magnitude, and the precise figure invites arithmetic nobody wants to do. */
const crowd = (n: number) => (n >= 1000 ? `${Math.floor(n / 1000)}k+` : `${n}`);

/**
 * How long a job takes, in the unit a person would actually say it in.
 *
 * Under an hour stays in minutes, because "45 mins" is how anyone describes a
 * bathroom clean. Above it goes to hours and drops the minutes entirely: "4
 * hrs" is the useful fact about a full-house clean, and "4 hrs 15 mins"
 * implies a precision no cleaning job has. A full day and anything longer
 * both become "next day", which is what a laundry pickup actually means.
 */
const durationLabel = (mins: number, t: (k: any) => string): string => {
  if (mins >= 1440) return t('durationNextDay');
  if (mins >= 480) return t('durationDay');
  if (mins >= 60) return `${Math.round(mins / 60)} ${t('durationHours')}`;
  return `${mins} ${t('durationMins')}`;
};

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
  const { scale } = useDisplay();
  const s = stylesFor(scale);

  const quantity = items.find((i) => i.product.id === product.id)?.quantity ?? 0;

  // Local only — there is no fetch-on-mount check of whether this customer is
  // already watching this product, so a card re-rendered from a fresh list
  // (leaving a screen and coming back) shows "Notify me" again even for a
  // product they already asked about. Tapping it a second time is harmless:
  // subscribeToRestock treats "already watching" as success, not an error.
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
  const hot = off != null && off >= HOT_DISCOUNT;
  const saved = off != null ? Math.round((product.mrp as number) - product.price) : 0;
  const outOfStock = disabled || !product.is_available;
  const def = categoryDef(product.category);
  const marked = def?.vertical === 'meat' || def?.vertical === 'food';
  const shopName = one(product.shops)?.name;

  // A service is the same row in the same table and goes through the same
  // cart — only three things on this card change, and all three are about
  // time. It is BOOKED not added, it has a duration rather than a delivery
  // promise, and it never carries a veg mark, because a bathroom clean is
  // neither.
  const bookable = isBookable(product.category);
  const duration = bookable && product.duration_minutes
    ? durationLabel(product.duration_minutes, t)
    : null;

  // Both of these are opt-in, and both use `== null` rather than a falsy
  // check on purpose: a genuine 0 means "sold out" and "nobody bought it",
  // which are facts, not absences — they are just not facts worth a line on
  // a card. Nothing populates these fields yet; the card is wired for them so
  // that the day the catalogue starts returning them, no UI work is needed.
  const low = product.stock_count != null && product.stock_count > 0 && product.stock_count <= 5;
  const sold = product.sold_last_week != null && product.sold_last_week >= 10
    ? product.sold_last_week
    : null;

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
        ) : hasCategoryArt(product.category) ? (
          // Nothing. The category tile behind is a drawing of this kind of
          // thing already, and the glyph that used to sit here was a second,
          // fainter copy of the same subject laid over the first.
          null
        ) : (
          <View style={s.glyphWrap}>
            {/* Only for a product filed under no category, whose backdrop is
                one of the plain gradient tiles. Deliberately below the price
                and the name in the visual order: a backdrop that identifies,
                not a foreground that competes. */}
            <Icon name={def?.icon ?? 'box'} size={46} color="rgba(255,255,255,0.42)" />
          </View>
        )}

        {/* The veg mark belongs to the thing in the picture, so it sits on the
            picture — top-right, clear of both the unit chip and the ADD
            button in every state. */}
        {marked && !bookable ? (
          <View style={s.vegPerch}>
            <VegMark veg={product.is_veg !== false} size={13} />
          </View>
        ) : null}

        {/* Bottom strip: what you get on the left, how to get it on the right.
            The unit sits on a scrim rather than bare on the artwork — a white
            "40 g" over a pale product photo is unreadable exactly when the
            photo is good. */}
        <View style={s.wellFooter}>
          <View style={s.unitChip}>
            <Text style={s.unitText} numberOfLines={1}>{product.unit}</Text>
          </View>

          {outOfStock ? (
            <View style={s.spacer} />
          ) : quantity === 0 ? (
            <TouchableOpacity
              activeOpacity={0.8}
              style={s.addBtn}
              onPress={add}
              // Vertical only. ADD already carries horizontal padding of its
              // own, so sideways slop reaches past the button onto the
              // artwork — where a tap is supposed to open the shop.
              hitSlop={{ top: 10, bottom: 8, left: 0, right: 0 }}
            >
              <Text style={s.addText}>
                {bookable ? t('bookAction') : t('add').toUpperCase()}
              </Text>
            </TouchableOpacity>
          ) : (
            // Outward slop is capped at the pill's own horizontal padding so
            // neither control reaches past the green edge onto the artwork.
            // Inward slop stays at 2 against 16dp of counter, so − and +
            // cannot meet.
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
        </View>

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
        ) : null}
      </ImageBackground>

      <View style={s.body}>
        {/* Price. Two shapes, one slot — the gold badge for a steep cut, plain
            ink otherwise — and a fixed row height, so a grid stays on its
            baseline whichever shape each card draws. */}
        <View style={s.priceRow}>
          {hot ? (
            <View style={s.priceHot}>
              <Text style={s.priceHotText}>{money(product.price)}</Text>
            </View>
          ) : (
            <Text style={s.price}>{money(product.price)}</Text>
          )}
          {off != null ? <Text style={s.mrp}>{money(product.mrp as number)}</Text> : null}
        </View>

        {/* The saving, as money on a steep cut and as a percentage otherwise:
            "₹13 OFF" persuades harder than "21% off" once the rupees are
            worth naming, and below that the percentage flatters the product
            more than the rupees do. The line keeps its height even with
            nothing to say, so cards with and without an offer line up. */}
        <Text style={s.savings} numberOfLines={1}>
          {off == null ? ' ' : hot ? `${money(saved)} ${t('mOff').toUpperCase()}` : `${off}% ${t('mOff')} · MRP`}
        </Text>

        <Text style={s.name} numberOfLines={2}>{product.name}</Text>

        {/* A duration and a delivery time occupy the same slot and look
            alike, which is the point: both answer "how long is this going to
            take me". They are never both shown, because only one of them is
            ever true of a given row.

            The delivery promise is the SHORT string here — "~20 min", not
            "Delivery in ~20 min". On a card this wide the long form had to
            share its line with the shop name, and the pair of them collided:
            the screenshot that prompted this pass reads "Delivery in ~20 min
            Ko…", which manages to lose the end of both facts at once. The
            clock icon already says the number is a time, so the word
            "delivery" was paying rent on the most contested line of the card
            and contributing nothing. */}
        <View style={s.metaRow}>
          <View style={s.etaRow}>
            <Icon name="clock" size={13} color={colors.muted} />
            <Text style={s.etaText} numberOfLines={1}>
              {duration ?? t('deliveryTimeShort')}
            </Text>
          </View>
          {low ? (
            <View style={s.scarceChip}>
              <Text style={s.scarceText}>{product.stock_count} {t('mLeft')}</Text>
            </View>
          ) : null}
        </View>

        {/* And the shop gets its own line rather than the right half of the
            one above. On a cross-shop rail this is the fact that decides
            whether the card is worth tapping, so half a name is close to no
            name at all. */}
        {showShop && shopName ? (
          <Text style={s.shopText} numberOfLines={1}>{shopName}</Text>
        ) : null}

        {sold != null ? (
          <View style={s.proofRow}>
            <Icon name="flame" size={12} color={colors.proof} />
            <Text style={s.proofText}>{crowd(sold)} {t('mSoldLastWeek')}</Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

// The stylesheet is a FUNCTION of the customer's text-size setting rather
// than a module constant, because StyleSheet.create runs once at import
// time — long before anyone has opened Settings. Everything that is a
// font size, a line height, or a box sized to hold text goes through
// fs(); the artwork well and the card's own width deliberately do not,
// so a grid stays on its columns at every step and only the reading
// matter grows.
const makeStyles = (z: number) => StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },

  well: { height: 142, justifyContent: 'flex-end' },
  wellImage: { resizeMode: 'cover' },
  photo: { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0, margin: spacing.sm },
  glyphWrap: {
    position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0,
    alignItems: 'center', justifyContent: 'center',
  },

  vegPerch: {
    position: 'absolute', top: spacing.sm, right: spacing.sm,
    backgroundColor: 'rgba(8,11,9,0.55)', borderRadius: 4, padding: 2,
  },

  wellFooter: {
    flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between',
    padding: spacing.sm, gap: 6,
  },
  spacer: { flex: 1 },

  unitChip: {
    backgroundColor: 'rgba(8,11,9,0.62)',
    borderRadius: radius.sm - 1,
    paddingHorizontal: 8, paddingVertical: 4,
    maxWidth: '52%',
  },
  unitText: { fontSize: fs(11.5, z), fontFamily: fonts.bold, color: colors.onDark },

  // ADD and the stepper share the same slot so the control never jumps
  // position when the first unit is added.
  addBtn: {
    backgroundColor: colors.green900, borderRadius: radius.md,
    minHeight: fs(38, z), justifyContent: 'center',
    paddingHorizontal: spacing.lg - 1, paddingVertical: 8,
  },
  addText: { fontSize: fs(13.5, z), fontFamily: fonts.extrabold, color: colors.onAccent, letterSpacing: 0.5 },

  qtyBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.green900, borderRadius: radius.md,
    minHeight: fs(38, z),
    paddingHorizontal: 7, paddingVertical: 4,
  },
  qtyTap: { paddingHorizontal: 7, paddingVertical: 5 },
  qtyText: { minWidth: 18, textAlign: 'center', fontSize: fs(14, z), fontFamily: fonts.extrabold, color: colors.onAccent },

  stockVeil: {
    position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0,
    backgroundColor: 'rgba(8,11,9,0.72)',
    alignItems: 'center', justifyContent: 'center',
  },
  stockText: { fontSize: fs(11, z), fontFamily: fonts.extrabold, color: colors.onDarkMuted },
  notifyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    marginTop: 8, backgroundColor: colors.green900,
    borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5,
  },
  // Gold rather than a second shade of green: green here would read as just a
  // darker version of the same "tap me" button, and the whole point is to say
  // this one is already done, not to offer the same action twice.
  notifyBtnDone: { backgroundColor: colors.yellow },
  notifyText: { fontSize: fs(10, z), fontFamily: fonts.extrabold, color: colors.onAccent },
  notifyTextDone: { color: colors.onAccent },

  body: { padding: spacing.md + 2, paddingTop: spacing.md - 1, gap: 4 },

  // The price is the biggest thing in the body and by a clear margin, which
  // is the one piece of hierarchy a grocery card cannot afford to get wrong.
  // At the old 15.5 it was a point and a half above the product name and
  // read as just another bold line.
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 7, minHeight: fs(26, z) },
  price: { fontSize: fs(19, z), fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.4 },
  priceHot: {
    backgroundColor: colors.priceHotBg, borderRadius: 6,
    paddingHorizontal: 7, paddingVertical: 3,
  },
  priceHotText: { fontSize: fs(18, z), fontFamily: fonts.extrabold, color: colors.priceHotFg, letterSpacing: -0.4 },
  mrp: { fontSize: fs(13, z), fontFamily: fonts.semibold, color: colors.faint, textDecorationLine: 'line-through' },

  savings: { fontSize: fs(12, z), fontFamily: fonts.extrabold, color: colors.savings, letterSpacing: 0.1 },

  name: {
    fontSize: fs(14.5, z), fontFamily: fonts.bold, color: colors.ink,
    lineHeight: fs(19.5, z), minHeight: fs(39, z), marginTop: 2,
  },

  metaRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: spacing.sm, marginTop: 2,
  },
  etaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  etaText: { fontSize: fs(11.5, z), fontFamily: fonts.bold, color: colors.muted },
  shopText: { fontSize: fs(11.5, z), fontFamily: fonts.semibold, color: colors.faint, marginTop: 1 },

  scarceChip: {
    backgroundColor: colors.scarceBg, borderRadius: radius.sm - 2,
    paddingHorizontal: 6, paddingVertical: 3,
  },
  scarceText: { fontSize: fs(10.5, z), fontFamily: fonts.extrabold, color: colors.scarce },

  proofRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  proofText: { fontSize: fs(11, z), fontFamily: fonts.bold, color: colors.proof },
});

// One sheet per distinct scale, built once and reused. Four steps means at
// most four sheets for the life of the process, which is cheaper than
// rebuilding one on every card render.
const sheetCache = new Map<number, ReturnType<typeof makeStyles>>();
const stylesFor = (z: number) => {
  let sheet = sheetCache.get(z);
  if (!sheet) {
    sheet = makeStyles(z);
    sheetCache.set(z, sheet);
  }
  return sheet;
};

export default ProductCard;

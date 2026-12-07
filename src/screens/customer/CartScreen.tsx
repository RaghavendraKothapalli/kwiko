import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useCart } from '../../lib/CartContext';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { useToast } from '../../components/Toast';
import { fetchCartSuggestions, fetchNextOrderSuggestions } from '../../lib/suggestions';
import { isBookable } from '../../lib/catalog';
import { DELIVERY_FEE } from '../../lib/config';
import { colors, radius, spacing, type as typo, money, layout, slopTo } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { Button, Card, DetailRow, Divider, Price, Stepper } from '../../components/ui';
import { ProductRail } from '../../components/ProductRail';
import { Product } from '../../lib/types';

// The fee itself now comes from lib/config, which is also where Checkout gets
// it. This screen used to keep its own `const DELIVERY_FEE = 20` and add it to
// every order unconditionally — including service bookings, which Checkout
// charges nothing to deliver because nobody delivers a bathroom clean.
//
// The result was the exact failure the comment here warned about: book a
// ₹499 clean and the cart said ₹519, then checkout said ₹499. A total that
// changes between the cart and the bill is how you lose an order, and it is
// worse when it changes DOWNWARD, because the customer who noticed stops
// trusting either number.

export default function CartScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { customerId } = useAuth();
  const { items, shopId, addItem, removeItem, removeLine, clearCart, total, count } = useCart();
  const [shopName, setShopName] = useState('');

  // Derived exactly as CheckoutScreen derives it, deliberately duplicated as
  // one line rather than shared, because the two screens must agree and a
  // one-line rule is easier to keep in step than a helper nobody reads.
  const isServiceOrder = items.some((i) => isBookable(i.product.category));
  const deliveryFee = isServiceOrder ? 0 : DELIVERY_FEE;
  const grandTotal = total + deliveryFee;

  // Fetched once per shop, and then left alone. Refetching on every ADD would
  // fire three queries per tap; re-filtering on every ADD would pull the
  // tapped card out from under the thumb. Both were tried, both were wrong.
  const [pool, setPool] = useState<Product[]>([]);
  const [poolLoading, setPoolLoading] = useState(false);
  const poolShop = useRef<string | null>(null);

  // And what to put in front of someone whose cart is empty. An empty cart
  // used to be a shrug and a button on two-thirds of a blank screen, which is
  // a strange thing for a shop to do: the customer has opened the basket, so
  // they are already in a buying frame of mind, and the app's answer was to
  // show them nothing to buy.
  //
  // These rails are CROSS-SHOP, and that is safe precisely because the cart
  // is empty — there is no basket to clobber and no shop lock to respect, so
  // the whole town's catalogue is fair game. The rail under a FILLED cart is
  // the opposite case and stays same-shop; see the note in lib/suggestions.ts
  // for why the two must not be the same call.
  const [again, setAgain] = useState<Product[]>([]);
  const [popular, setPopular] = useState<Product[]>([]);
  const [ideasLoading, setIdeasLoading] = useState(false);
  const ideasRun = useRef(false);

  const loadShopName = useCallback(async () => {
    if (!shopId) {
      setShopName('');
      return;
    }
    const { data } = await supabase.from('shops').select('name').eq('id', shopId).maybeSingle();
    setShopName(data?.name ?? '');
  }, [shopId]);

  // Read through a ref, not a dependency: making `items` a dep of the loader
  // would rebuild the focus effect on every +/- tap and re-run the shop-name
  // query along with it.
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const loadSuggestions = useCallback(async () => {
    if (!shopId) {
      poolShop.current = null;
      setPool([]);
      setPoolLoading(false);   // or an emptied cart leaves a skeleton spinning
      return;
    }
    if (poolShop.current === shopId) return; // already have this shop's pool
    poolShop.current = shopId;
    setPool([]);
    setPoolLoading(true);
    const rows = await fetchCartSuggestions({
      shopId,
      customerId,
      excludeIds: itemsRef.current.map((i) => i.product.id),
      limit: 12,
    });
    // A shop switch mid-flight would otherwise land the old shop's products
    // in the new shop's rail — and adding one would wipe the basket.
    if (poolShop.current !== shopId) return;
    setPool(rows);
    setPoolLoading(false);
  }, [shopId, customerId]);

  const loadEmptyIdeas = useCallback(async () => {
    if (shopId) {
      // There is a basket. Re-arm, so that the next time this cart empties —
      // checked out, or cleared — the rails are rebuilt rather than showing
      // what was relevant before the order was placed. The "order again" rail
      // in particular is wrong the moment an order goes through, since the
      // thing they just bought is exactly what it would lead with.
      ideasRun.current = false;
      return;
    }
    if (ideasRun.current) return;
    ideasRun.current = true;
    setIdeasLoading(true);
    const { again: a, popular: p } = await fetchNextOrderSuggestions({
      customerId,
      limit: 10,
    });
    setAgain(a);
    setPopular(p);
    setIdeasLoading(false);
  }, [shopId, customerId]);

  // Focus only — a plain useEffect alongside this would fire on mount too and
  // send the same query twice on every cold open of the tab.
  useFocusEffect(
    useCallback(() => {
      loadShopName();
    }, [loadShopName])
  );

  useFocusEffect(
    useCallback(() => {
      loadSuggestions();
    }, [loadSuggestions])
  );

  useFocusEffect(
    useCallback(() => {
      loadEmptyIdeas();
    }, [loadEmptyIdeas])
  );

  // Sliced once, and NOT filtered against the live cart. Filtering live meant
  // a card disappeared the moment it was tapped and every card after it slid
  // left under the thumb — and ProductCard's ADD→stepper, which exists so the
  // second tap lands on the same spot, never got a chance to show. What is
  // already in the cart is excluded at FETCH time; after that the rail holds
  // still and lets the stepper do its job.
  const suggestions = useMemo(() => pool.slice(0, 10), [pool]);

  const confirmClear = () => {
    Alert.alert(t('clearCart'), t('clearCartSub'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('clearCart'),
        style: 'destructive',
        onPress: () => {
          clearCart();
          toast(t('cartCleared'), 'info');
        },
      },
    ]);
  };

  if (items.length === 0) {
    return (
      <View style={s.container}>
        <View style={s.header}>
          <Text style={s.eyebrow}>{t('cartEyebrow')}</Text>
          <Text style={s.headerTitle}>{t('emptyCart')}</Text>
        </View>

        <ScrollView
          contentContainerStyle={s.emptyScroll}
          showsVerticalScrollIndicator={false}
        >
          {/* Deliberately NOT the shared EmptyState component. That one
              centres itself in 56dp of air top and bottom, which is exactly
              right when it is the only thing on the screen and exactly wrong
              the moment there is something worth scrolling to underneath it.
              Laid out sideways, the same three facts take a third of the
              height and stop reading as a dead end. */}
          <View style={s.emptyBlock}>
            <View style={s.emptyIcon}>
              <Icon name="navCart" size={26} color={colors.faint} />
            </View>
            <View style={s.emptyTextWrap}>
              <Text style={s.emptyTitle}>{t('emptyCart')}</Text>
              <Text style={s.emptySub}>{t('emptyCartSub')}</Text>
            </View>
          </View>

          <Button
            label={t('browseShops')}
            variant="dark"
            onPress={() => navigation.navigate('ShopList', { category: 'grocery' })}
            style={s.emptyAction}
            fullWidth={false}
          />

          {/* Both rails render nothing at all when they have nothing to say —
              a brand-new customer in a town with no order history yet sees
              the block above and the button, and no empty shelves. */}
          <ProductRail
            title={t('orderAgain')}
            subtitle={t('orderAgainSub')}
            icon="clock"
            products={again}
            loading={ideasLoading}
            onCardPress={(p) => navigation.navigate('ShopCatalogue', { shopId: p.shop_id })}
            style={s.emptyRail}
          />

          <ProductRail
            title={t('popularKovvur')}
            subtitle={t('popularKovvurSub')}
            icon="sparkle"
            tone="accent"
            products={popular}
            loading={ideasLoading}
            onCardPress={(p) => navigation.navigate('ShopCatalogue', { shopId: p.shop_id })}
            style={s.emptyRail}
          />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={s.container}>
      <View style={s.header}>
        <View style={s.headerRow}>
          <View style={s.headerText}>
            <Text style={s.eyebrow}>{t('cartEyebrow')}</Text>
            <Text style={s.headerTitle} numberOfLines={1}>
              {count} {count === 1 ? t('itemWord') : t('itemsWord')}
            </Text>
          </View>
          <TouchableOpacity style={s.clearBtn} onPress={confirmClear} hitSlop={slopTo(42)}>
            <Icon name="trash" size={18} color={colors.onDark} />
          </TouchableOpacity>
        </View>

        {shopName ? (
          <View style={s.shopChip}>
            <Icon name="shops" size={16} color={colors.goldSoft} />
            <Text style={s.shopChipText} numberOfLines={1}>
              {t('cartFromShop')} {shopName}
            </Text>
          </View>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.list}>
          {items.map(({ product, quantity }) => (
            <Card key={product.id} style={s.itemCard}>
              <View style={s.itemIcon}>
                <Icon name="box" size={21} color={colors.green900} />
              </View>

              <View style={s.itemInfo}>
                <Text style={s.itemName} numberOfLines={2}>{product.name}</Text>
                <Text style={s.itemUnit}>{product.unit}</Text>
                <View style={s.itemPrice}>
                  <Price price={product.price} mrp={product.mrp} size="sm" offLabel={t('mOff')} />
                </View>
              </View>

              <View style={s.itemRight}>
                <Text style={s.lineTotal}>{money(product.price * quantity)}</Text>
                <Stepper
                  quantity={quantity}
                  onAdd={() => addItem(product, product.shop_id)}
                  onRemove={() => removeItem(product.id)}
                  compact
                />
                <TouchableOpacity
                  onPress={() => {
                    removeLine(product.id);
                    toast(t('itemRemoved'), 'info');
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={s.removeText}>{t('remove')}</Text>
                </TouchableOpacity>
              </View>
            </Card>
          ))}
        </View>

        {/* Same shop, always. A card from another shop here would either wipe
            the basket on tap or throw a confirm dialog at someone who is one
            tap from checkout — see the note in lib/suggestions.ts. */}
        <ProductRail
          title={t('addMoreTitle')}
          subtitle={shopName ? `${t('addMoreSub')} ${shopName}` : t('addMoreSubPlain')}
          icon="sparkle"
          tone="accent"
          products={suggestions}
          loading={poolLoading}
          onCardPress={() =>
            shopId ? navigation.navigate('ShopCatalogue', { shopId }) : undefined
          }
          actionLabel={shopId ? t('seeAll') : undefined}
          onAction={shopId ? () => navigation.navigate('ShopCatalogue', { shopId }) : undefined}
          style={s.railBlock}
        />

        <Text style={s.sectionTitle}>{t('billDetails')}</Text>
        <Card style={s.billCard}>
          <DetailRow label={t('itemsTotal')} value={money(total)} />
          {/* Omitted entirely on a service booking rather than shown as ₹0 —
              same as Checkout. A "Delivery fee ₹0" line invites the question
              of when it might not be zero. */}
          {isServiceOrder ? null : (
            <DetailRow label={t('deliveryFee')} value={money(deliveryFee)} />
          )}
          <Divider />
          <DetailRow label={t('toPay')} value={money(grandTotal)} strong />
        </Card>
      </ScrollView>

      <View style={s.footer}>
        <View style={s.footerTotal}>
          <Text style={s.footerLabel}>{t('toPay')}</Text>
          <Text style={s.footerValue}>{money(grandTotal)}</Text>
        </View>
        <Button
          label={t('placeOrder')}
          variant="dark"
          onPress={() => navigation.navigate('Checkout')}
          style={s.footerBtn}
          fullWidth={false}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  /* ---- Empty cart ---- */
  emptyScroll: { paddingTop: spacing.xl, paddingBottom: layout.tabBarSpace + spacing.lg },
  emptyBlock: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg,
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.line,
    padding: spacing.lg,
  },
  emptyIcon: {
    width: 54, height: 54, borderRadius: radius.lg,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center',
  },
  emptyTextWrap: { flex: 1 },
  emptyTitle: { ...typo.h3, color: colors.ink },
  emptySub: {
    ...typo.small, fontFamily: 'Figtree-Medium',
    color: colors.muted, marginTop: 3, lineHeight: 18,
  },
  emptyAction: {
    alignSelf: 'flex-start',
    marginHorizontal: spacing.lg, marginTop: spacing.md,
    paddingHorizontal: spacing.xxl,
  },
  emptyRail: { marginTop: spacing.xxl },

  header: {
    backgroundColor: colors.headerBg,
    // The gold lining, same edge and weight as every other header band.
    borderBottomWidth: 1,
    borderColor: colors.goldLine,
    paddingTop: 52,
    paddingHorizontal: spacing.lg + 2,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerText: { flex: 1 },
  eyebrow: { ...typo.tiny, fontSize: 9.5, fontFamily: 'Figtree-Regular', color: colors.onDarkMuted },
  headerTitle: { fontSize: 19, fontFamily: 'Figtree-ExtraBold', color: colors.onDark, marginTop: 2 },
  clearBtn: {
    width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.onDarkSurface,
    alignItems: 'center', justifyContent: 'center',
  },
  shopChip: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    marginTop: spacing.lg, alignSelf: 'flex-start',
    backgroundColor: colors.onDarkSurface,
    borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 7,
  },
  shopChipText: { fontSize: 11.5, fontFamily: 'Figtree-Bold', color: colors.onDark, maxWidth: 250 },

  scroll: { paddingBottom: spacing.xxxl },
  list: { padding: spacing.lg, gap: spacing.md },

  itemCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  itemIcon: {
    width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  itemInfo: { flex: 1, gap: 2 },
  itemName: { ...typo.bodyStrong, color: colors.ink, lineHeight: 19 },
  itemUnit: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium' },
  itemPrice: { marginTop: 4 },
  itemRight: { alignItems: 'flex-end', gap: spacing.sm },
  lineTotal: { fontSize: 15, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  removeText: { fontSize: 11, fontFamily: 'Figtree-Bold', color: colors.danger },

  railBlock: { marginTop: spacing.sm, marginBottom: spacing.sm },
  sectionTitle: {
    ...typo.h3, color: colors.ink,
    marginHorizontal: spacing.lg, marginTop: spacing.lg, marginBottom: spacing.md,
  },
  billCard: { marginHorizontal: spacing.lg },

  footer: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg,
    paddingHorizontal: spacing.lg, paddingTop: spacing.md,
    // The tab bar floats over this footer, so the row has to be padded out
    // from under it — otherwise the total and the order button sit behind the
    // bar and the button is only half tappable.
    paddingBottom: layout.tabBarSpace - 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1, borderTopColor: colors.line,
  },
  footerTotal: { flex: 1 },
  footerLabel: { ...typo.tiny, fontSize: 9.5, fontFamily: 'Figtree-Regular', color: colors.muted },
  footerValue: { fontSize: 19, fontFamily: 'Figtree-ExtraBold', color: colors.ink, marginTop: 1 },
  footerBtn: { paddingHorizontal: spacing.xxl },
});

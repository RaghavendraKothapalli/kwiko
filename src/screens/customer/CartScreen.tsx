import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useCart } from '../../lib/CartContext';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { useToast } from '../../components/Toast';
import { fetchCartSuggestions } from '../../lib/suggestions';
import { colors, radius, spacing, type as typo, money, layout, slopTo } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { Button, Card, DetailRow, Divider, EmptyState, Price, Stepper } from '../../components/ui';
import { ProductRail } from '../../components/ProductRail';
import { Product } from '../../lib/types';

// Delivery fee mirrors orders.delivery_fee's default in the schema. Shown
// here so the total on this screen matches the total at checkout — a number
// that changes between the cart and the bill is how you lose an order.
const DELIVERY_FEE = 20;

export default function CartScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { customerId } = useAuth();
  const { items, shopId, addItem, removeItem, removeLine, clearCart, total, count } = useCart();
  const [shopName, setShopName] = useState('');

  // Fetched once per shop, and then left alone. Refetching on every ADD would
  // fire three queries per tap; re-filtering on every ADD would pull the
  // tapped card out from under the thumb. Both were tried, both were wrong.
  const [pool, setPool] = useState<Product[]>([]);
  const [poolLoading, setPoolLoading] = useState(false);
  const poolShop = useRef<string | null>(null);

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
        <EmptyState
          icon="navCart"
          title={t('emptyCart')}
          subtitle={t('emptyCartSub')}
          actionLabel={t('browseShops')}
          onAction={() => navigation.navigate('ShopList', { category: 'grocery' })}
          style={s.tabPad}
        />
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
          <DetailRow label={t('deliveryFee')} value={money(DELIVERY_FEE)} />
          <Divider />
          <DetailRow label={t('toPay')} value={money(total + DELIVERY_FEE)} strong />
        </Card>
      </ScrollView>

      <View style={s.footer}>
        <View style={s.footerTotal}>
          <Text style={s.footerLabel}>{t('toPay')}</Text>
          <Text style={s.footerValue}>{money(total + DELIVERY_FEE)}</Text>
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
  tabPad: { paddingBottom: layout.tabBarSpace },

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
  eyebrow: { ...typo.tiny, fontSize: 9.5, color: colors.onDarkMuted },
  headerTitle: { fontSize: 19, fontWeight: '800', color: colors.onDark, marginTop: 2 },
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
  shopChipText: { fontSize: 11.5, fontWeight: '700', color: colors.onDark, maxWidth: 250 },

  scroll: { paddingBottom: spacing.xxxl },
  list: { padding: spacing.lg, gap: spacing.md },

  itemCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  itemIcon: {
    width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  itemInfo: { flex: 1, gap: 2 },
  itemName: { ...typo.bodyStrong, color: colors.ink, lineHeight: 19 },
  itemUnit: { ...typo.small, color: colors.muted, fontWeight: '500' },
  itemPrice: { marginTop: 4 },
  itemRight: { alignItems: 'flex-end', gap: spacing.sm },
  lineTotal: { fontSize: 15, fontWeight: '800', color: colors.ink },
  removeText: { fontSize: 11, fontWeight: '700', color: colors.danger },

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
  footerLabel: { ...typo.tiny, fontSize: 9.5, color: colors.muted },
  footerValue: { fontSize: 19, fontWeight: '800', color: colors.ink, marginTop: 1 },
  footerBtn: { paddingHorizontal: spacing.xxl },
});

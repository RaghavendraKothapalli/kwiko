import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Keyboard,
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../lib/LanguageContext';
import { categoryDef } from '../../lib/catalog';
import { colors, radius, spacing, type as typo, layout } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { Card, EmptyState, Price, SkeletonList, VegMark } from '../../components/ui';

// A product row as search returns it: the product plus enough of its shop to
// show where it comes from and to navigate there.
interface ProductHit {
  id: string;
  shop_id: string;
  name: string;
  price: number;
  mrp: number | null;
  unit: string;
  category: string | null;
  is_veg: boolean | null;
  shops: { name: string; is_open: boolean } | { name: string; is_open: boolean }[] | null;
}

interface ShopHit {
  id: string;
  name: string;
  address: string | null;
  is_open: boolean;
}

// PostgREST returns a to-one relation as an object on some queries and a
// one-element array on others depending on how the join is inferred. Normalise
// once here so the render code never has to care which shape arrived.
const one = <T,>(rel: T | T[] | null | undefined): T | null => {
  if (!rel) return null;
  return Array.isArray(rel) ? rel[0] ?? null : rel;
};

// Below this, results are too broad to be useful and every keystroke would
// scan the whole catalogue for nothing.
const MIN_CHARS = 2;

export default function SearchScreen({ route, navigation }: any) {
  const { t } = useLanguage();

  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<ProductHit[]>([]);
  const [shops, setShops] = useState<ShopHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);

  // Guards against out-of-order responses: type "milk" fast and the request
  // for "mil" can land after the one for "milk", overwriting good results
  // with stale ones. Only the newest request is allowed to set state.
  const runId = useRef(0);

  const runSearch = useCallback(async (raw: string) => {
    const term = raw.trim();
    const id = ++runId.current;

    if (term.length < MIN_CHARS) {
      setProducts([]);
      setShops([]);
      setSearched(false);
      setSearching(false);
      return;
    }

    setSearching(true);
    // Escape PostgREST's ilike wildcards so a literal % or _ in the query
    // searches for that character instead of matching everything.
    const pattern = `%${term.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;

    const [productRes, shopRes] = await Promise.all([
      supabase
        .from('products')
        .select('id, shop_id, name, price, mrp, unit, category, is_veg, shops!inner(name, is_open, is_approved)')
        .ilike('name', pattern)
        .eq('is_available', true)
        .eq('shops.is_approved', true)
        .order('name')
        .limit(25),
      supabase
        .from('shops')
        .select('id, name, address, is_open')
        .ilike('name', pattern)
        .eq('is_approved', true)
        .order('name')
        .limit(10),
    ]);

    if (id !== runId.current) return; // a newer search already answered

    if (productRes.error) console.error('[Search] products failed:', productRes.error.message);
    if (shopRes.error) console.error('[Search] shops failed:', shopRes.error.message);

    setProducts((productRes.data ?? []) as unknown as ProductHit[]);
    setShops((shopRes.data ?? []) as ShopHit[]);
    setSearched(true);
    setSearching(false);
  }, []);

  // Seeded from the term Home handed over. An effect rather than a useState
  // initialiser, because the tab stays mounted — arriving a second time with
  // a new term has to update the field, and an initialiser only runs once.
  const handedOver: string | undefined = route?.params?.q;
  useEffect(() => {
    if (typeof handedOver === 'string') setQuery(handedOver);
  }, [handedOver]);

  // Debounced so a five-letter word is one query, not five.
  useEffect(() => {
    const timer = setTimeout(() => runSearch(query), 280);
    return () => clearTimeout(timer);
  }, [query, runSearch]);

  const openShop = (shopId: string, shopName: string) => {
    Keyboard.dismiss();
    navigation.navigate('ShopCatalogue', { shopId, shopName });
  };

  const hasResults = products.length > 0 || shops.length > 0;

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.eyebrow}>{t('searchEyebrow')}</Text>
        <View style={s.searchBar}>
          <Icon name="search" size={18} color="rgba(255,255,255,0.82)" />
          <TextInput
            style={s.searchInput}
            placeholder={t('searchAllPlaceholder')}
            placeholderTextColor="rgba(255,255,255,0.80)"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Icon name="xCircle" size={19} color="rgba(255,255,255,0.82)" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {searching && !hasResults ? (
        <SkeletonList rows={5} style={s.tabPad} />
      ) : query.trim().length < MIN_CHARS ? (
        <EmptyState icon="search" title={t('searchEmpty')} subtitle={t('searchEmptySub')} style={s.tabPad} />
      ) : searched && !hasResults ? (
        <EmptyState icon="search" title={t('searchNone')} subtitle={t('searchNoneSub')} style={s.tabPad} />
      ) : (
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {shops.length > 0 ? (
            <>
              <Text style={s.sectionTitle}>
                {t('resShops')} · {shops.length}
              </Text>
              <View style={s.group}>
                {shops.map((shop) => (
                  <TouchableOpacity
                    key={shop.id}
                    activeOpacity={0.85}
                    onPress={() => openShop(shop.id, shop.name)}
                  >
                    <Card style={s.row}>
                      <View style={s.shopIcon}>
                        <Icon name="shops" size={21} color={colors.green900} />
                      </View>
                      <View style={s.rowInfo}>
                        <Text style={s.rowTitle} numberOfLines={1}>{shop.name}</Text>
                        <Text style={s.rowSub} numberOfLines={1}>
                          {shop.address ?? (shop.is_open ? t('open') : t('closed'))}
                        </Text>
                      </View>
                      <Icon name="chevronRight" size={17} color={colors.faint} />
                    </Card>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          ) : null}

          {products.length > 0 ? (
            <>
              <Text style={s.sectionTitle}>
                {t('resProducts')} · {products.length}
              </Text>
              <View style={s.group}>
                {products.map((product) => {
                  const shop = one(product.shops);
                  return (
                    <TouchableOpacity
                      key={product.id}
                      activeOpacity={0.85}
                      onPress={() => openShop(product.shop_id, shop?.name ?? '')}
                    >
                      <Card style={s.row}>
                        <View style={s.prodIcon}>
                          <Icon
                            name={categoryDef(product.category)?.icon ?? 'box'}
                            size={21}
                            color={colors.green900}
                          />
                        </View>
                        <View style={s.rowInfo}>
                          <View style={s.titleRow}>
                            {(() => {
                              const v = categoryDef(product.category)?.vertical;
                              return v === 'meat' || v === 'food'
                                ? <VegMark veg={product.is_veg !== false} size={12} />
                                : null;
                            })()}
                            <Text style={s.rowTitle} numberOfLines={1}>{product.name}</Text>
                          </View>
                          <Text style={s.rowSub} numberOfLines={1}>
                            {shop?.name ?? ''} · {product.unit}
                          </Text>
                          <View style={s.priceRow}>
                            <Price price={product.price} mrp={product.mrp} size="sm" offLabel={t('mOff')} />
                          </View>
                        </View>
                        <Icon name="chevronRight" size={17} color={colors.faint} />
                      </Card>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },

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
  eyebrow: { ...typo.tiny, fontSize: 9.5, fontFamily: 'Figtree-Regular', color: colors.onDarkMuted, marginBottom: spacing.md },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.onDarkSurface,
    borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.onDarkBorder,
    paddingHorizontal: spacing.lg, height: 46,
  },
  searchInput: { flex: 1, color: colors.onDark, fontSize: 14, fontFamily: 'Figtree-SemiBold', paddingVertical: 0 },

  scroll: { paddingBottom: layout.tabBarSpace },
  // The skeleton and empty states replace the ScrollView entirely, so they
  // have to reserve the floating bar's room themselves or their last row is
  // stranded behind it with nothing to scroll.
  tabPad: { paddingBottom: layout.tabBarSpace },
  sectionTitle: {
    ...typo.tiny, fontSize: 10, fontFamily: 'Figtree-Regular', color: colors.muted,
    marginHorizontal: spacing.lg, marginTop: spacing.xxl, marginBottom: spacing.md,
  },
  group: { paddingHorizontal: spacing.lg, gap: spacing.md },

  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  shopIcon: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  prodIcon: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
  },
  rowInfo: { flex: 1, gap: 2 },
  rowTitle: { ...typo.bodyStrong, color: colors.ink },
  rowSub: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium' },
  priceRow: { marginTop: 4 },
});

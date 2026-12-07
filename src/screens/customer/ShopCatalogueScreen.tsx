import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, TextInput, ScrollView } from 'react-native';
import { supabase } from '../../lib/supabase';
import { useCart } from '../../lib/CartContext';
import { useLanguage } from '../../lib/LanguageContext';
import { colors, radius, spacing, money } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { EmptyState, SkeletonList, Chip } from '../../components/ui';
import { ProductCard } from '../../components/ProductCard';
import { CATEGORIES, ProductCategory, categoryDef } from '../../lib/catalog';
import { Product, Shop } from '../../lib/types';

// The browsing screen. It draws its own dark header (the native one is turned
// off in App.tsx) and lays products out as two columns of ProductCard, so a
// shop's catalogue looks the same as the rails on Home rather than like a
// different app.
export default function ShopCatalogueScreen({ route, navigation }: any) {
  const shopId: string = route.params?.shopId;
  const passedName: string | undefined = route.params?.shopName;

  const { t } = useLanguage();
  const { count, total } = useCart();

  const [shop, setShop] = useState<Shop | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState<ProductCategory | null>(null);

  const load = useCallback(async () => {
    // The shop row is fetched too, because arriving from a deep link or a
    // product card gives us an id but no name — the header would otherwise be
    // blank for exactly the visitors who most need to know where they are.
    const [shopRes, productRes] = await Promise.all([
      supabase
        .from('shops')
        .select('id, name, category, address, is_open, opens_at, closes_at, tagline, delivery_minutes')
        .eq('id', shopId)
        .maybeSingle(),
      supabase
        .from('products')
        // Out-of-stock items are fetched and veiled rather than hidden. The
        // category browse screen deliberately lists them, and its cards link
        // here — filtering them out made that tap land on a catalogue where
        // the item the customer just tapped was nowhere to be seen.
        .select('id, shop_id, name, description, price, mrp, unit, image_url, is_available, category, is_veg, duration_minutes')
        .eq('shop_id', shopId)
        .order('is_available', { ascending: false, nullsFirst: false })
        .order('name'),
    ]);

    if (shopRes.error) console.error('[Catalogue] shop failed:', shopRes.error.message);
    else if (shopRes.data) setShop(shopRes.data as Shop);

    if (productRes.error) console.error('[Catalogue] products failed:', productRes.error.message);
    else setProducts((productRes.data ?? []) as Product[]);

    setLoading(false);
  }, [shopId]);

  useEffect(() => {
    load();
  }, [load]);

  // Only the categories this shop actually stocks, in the catalogue's own
  // order. A fixed list would show a kirana chips for "Mutton" that return
  // nothing, and hide the fact that a fish market carries dry fish too.
  const shopCategories = useMemo(() => {
    const seen: ProductCategory[] = [];
    for (const p of products) {
      const def = categoryDef(p.category);
      if (def && !seen.includes(p.category as ProductCategory)) {
        seen.push(p.category as ProductCategory);
      }
    }
    return seen;
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCat && p.category !== activeCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, query, activeCat]);

  const title = shop?.name ?? passedName ?? '';
  const offerCount = products.filter((p) => p.is_available && p.mrp != null && p.mrp > p.price).length;

  return (
    <View style={s.container}>
      <View style={s.header}>
        <View style={s.headerRow}>
          <TouchableOpacity
            style={s.backBtn}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Icon name="chevronRight" size={19} color={colors.onDark} style={s.backIcon} />
          </TouchableOpacity>

          <View style={s.headerText}>
            <Text style={s.headerTitle} numberOfLines={1}>{title}</Text>
            <Text style={s.headerMeta} numberOfLines={1}>
              {shop
                ? [
                    shop.is_open ? t('open') : t('closed'),
                    shop.opens_at && shop.closes_at ? `${shop.opens_at}–${shop.closes_at}` : null,
                    `${shop.delivery_minutes ?? 20} ${t('minsShort')}`,
                  ].filter(Boolean).join(' · ')
                : ' '}
            </Text>
          </View>

          {offerCount > 0 ? (
            <View style={s.offerChip}>
              <Icon name="tag" size={14} color={colors.onAccent} />
              <Text style={s.offerChipText}>{offerCount}</Text>
            </View>
          ) : null}
        </View>

        {shop?.tagline ? <Text style={s.tagline} numberOfLines={2}>{shop.tagline}</Text> : null}

        <View style={s.searchBar}>
          <Icon name="search" size={18} color={colors.onDarkMuted} />
          <TextInput
            style={s.searchInput}
            placeholder={t('searchInShop')}
            placeholderTextColor={colors.onDarkMuted}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Icon name="xCircle" size={19} color={colors.onDarkMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {shopCategories.length > 1 ? (
        <View style={s.catWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.catRow}>
            <Chip label={t('filterAll')} active={activeCat === null} onPress={() => setActiveCat(null)} />
            {shopCategories.map((key) => (
              <Chip
                key={key}
                label={t(CATEGORIES[key].labelKey)}
                icon={CATEGORIES[key].icon}
                active={activeCat === key}
                onPress={() => setActiveCat(activeCat === key ? null : key)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {loading ? (
        <SkeletonList rows={4} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(p) => p.id}
          numColumns={2}
          columnWrapperStyle={s.column}
          contentContainerStyle={[s.list, count > 0 && s.listWithBar]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            products.length === 0 ? (
              <EmptyState icon="bag" title={t('noProducts')} subtitle={t('noProductsSub')} />
            ) : (
              <EmptyState icon="search" title={t('searchNone')} subtitle={t('searchNoneSub')} />
            )
          }
          renderItem={({ item }) => (
            <ProductCard product={item} shopId={shopId} style={s.card} />
          )}
        />
      )}

      {count > 0 ? (
        <TouchableOpacity
          activeOpacity={0.9}
          style={s.cartBar}
          onPress={() => navigation.navigate('Checkout')}
        >
          <View style={s.cartBarIcon}>
            <Icon name="navCart" size={20} color={colors.onAccent} />
          </View>
          <View style={s.cartBarText}>
            <Text style={s.cartBarCount}>
              {count} {count === 1 ? t('itemWord') : t('itemsWord')}
            </Text>
            <Text style={s.cartBarTotal}>{money(total)}</Text>
          </View>
          <Text style={s.cartBarCta}>{t('viewCart')}</Text>
          <Icon name="chevronRight" size={18} color={colors.onAccent} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  header: {
    backgroundColor: colors.headerBg,
    // The gold lining, same edge and weight as every other header band.
    borderBottomWidth: 1,
    borderColor: colors.goldLine,
    paddingTop: 52,
    paddingHorizontal: spacing.lg + 2,
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  backBtn: {
    width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.onDarkSurface,
    alignItems: 'center', justifyContent: 'center',
  },
  // One chevron asset, flipped, rather than shipping a second near-identical PNG.
  backIcon: { transform: [{ rotate: '180deg' }] },
  headerText: { flex: 1 },
  headerTitle: { fontSize: 18, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },
  headerMeta: { fontSize: 11.5, fontFamily: 'Figtree-SemiBold', color: colors.onDarkMuted, marginTop: 2 },
  offerChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.yellow, borderRadius: radius.pill,
    paddingHorizontal: 9, paddingVertical: 5,
  },
  offerChipText: { fontSize: 11, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent },
  tagline: { fontSize: 12, fontFamily: 'Figtree-SemiBold', color: colors.onDarkMuted, marginTop: spacing.md, lineHeight: 17 },

  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.onDarkSurface,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.onDarkBorder,
    paddingHorizontal: spacing.lg, height: 44, marginTop: spacing.lg,
  },
  searchInput: { flex: 1, color: colors.onDark, fontSize: 13.5, fontFamily: 'Figtree-SemiBold', paddingVertical: 0 },

  catWrap: { borderBottomWidth: 1, borderBottomColor: colors.line },
  catRow: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },

  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  listWithBar: { paddingBottom: 96 },
  column: { gap: spacing.md },
  // maxWidth as well as flex: with numColumns={2}, a final row holding one
  // item would otherwise stretch that card across the full width.
  card: { flex: 1, maxWidth: '50%' },

  cartBar: {
    position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: 20,
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.green900, borderRadius: radius.lg,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 }, elevation: 14,
  },
  cartBarIcon: {
    width: 32, height: 32, borderRadius: radius.sm + 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center', justifyContent: 'center',
  },
  cartBarText: { flex: 1 },
  cartBarCount: { fontSize: 11, fontFamily: 'Figtree-Bold', color: colors.onAccent },
  cartBarTotal: { fontSize: 15, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent, marginTop: 1 },
  cartBarCta: { fontSize: 13, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent },
});

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, TextInput, ScrollView } from 'react-native';
import { supabase } from '../../lib/supabase';
import { useCart } from '../../lib/CartContext';
import { useLanguage } from '../../lib/LanguageContext';
import { colors, radius, spacing, money } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { EmptyState, SkeletonList, Chip } from '../../components/ui';
import { ProductCard } from '../../components/ProductCard';
import { CATEGORIES, ProductCategory, isCategory } from '../../lib/catalog';
import { Product } from '../../lib/types';

// Browse one category ACROSS every shop in Kovvur — the thing the category
// tiles on Home always looked like they did and never actually did (they all
// opened the same grocery shop list). This is why the category slug lives on
// the product rather than in the per-shop `categories` table the original
// schema had: only a global slug can answer "all the chicken in town".

type Sort = 'recommended' | 'priceLow' | 'priceHigh';
type Diet = 'all' | 'veg' | 'nonveg';

export default function CategoryScreen({ route, navigation }: any) {
  const raw: string | undefined = route.params?.category;
  const category = (isCategory(raw) ? raw : 'veg') as ProductCategory;
  const def = CATEGORIES[category];

  const { t } = useLanguage();
  const { count, total } = useCart();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [diet, setDiet] = useState<Diet>('all');
  const [offersOnly, setOffersOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('recommended');

  const load = useCallback(async () => {
    setLoading(true);
    // Out-of-stock items are fetched too, and sorted to the end rather than
    // hidden: a seasonal line like Pulasa should still tell you it exists.
    const { data, error } = await supabase
      .from('products')
      .select(
        'id, shop_id, name, description, price, mrp, unit, image_url, is_available, category, is_veg, duration_minutes, shops!inner(name, is_approved)'
      )
      .eq('category', category)
      .eq('shops.is_approved', true)
      .order('name');

    if (error) console.error('[Category] load failed:', error.message);
    else setProducts((data ?? []) as unknown as Product[]);
    setLoading(false);
  }, [category]);

  useEffect(() => {
    load();
  }, [load]);

  // Only offer the diet filter where it means something. A category of
  // chicken is entirely non-veg, and a filter whose every option returns the
  // same list is just a control that does nothing.
  const dietMatters = useMemo(() => {
    const veg = products.some((p) => p.is_veg !== false);
    const non = products.some((p) => p.is_veg === false);
    return veg && non;
  }, [products]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = products.filter((p) => {
      if (q && !(
        p.name.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q)
      )) return false;
      if (diet === 'veg' && p.is_veg === false) return false;
      if (diet === 'nonveg' && p.is_veg !== false) return false;
      if (offersOnly && !(p.mrp != null && p.mrp > p.price)) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      // Whatever the sort, anything unavailable falls to the bottom — an
      // out-of-stock card at the top of a "price low to high" list is a
      // cheapest-first list you cannot buy from.
      if (a.is_available !== b.is_available) return a.is_available ? -1 : 1;
      if (sort === 'priceLow') return a.price - b.price;
      if (sort === 'priceHigh') return b.price - a.price;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [products, query, diet, offersOnly, sort]);

  // Counted from what is on screen, not from everything fetched — a header
  // reading "24 items" above a filtered grid of 3 is just wrong.
  const shown = visible.length;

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
            <Text style={s.headerTitle} numberOfLines={1}>{t(def.labelKey)}</Text>
            <Text style={s.headerMeta} numberOfLines={1}>
              {loading ? ' ' : `${shown} ${shown === 1 ? t('itemWord') : t('itemsWord')}`}
            </Text>
          </View>

          <View style={s.headerArtWrap}>
            <Icon name={def.icon} size={24} color={colors.onDark} />
          </View>
        </View>

        <View style={s.searchBar}>
          <Icon name="search" size={18} color={colors.onDarkMuted} />
          <TextInput
            style={s.searchInput}
            placeholder={t('searchInCategory')}
            placeholderTextColor={colors.onDarkMuted}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <TouchableOpacity
              onPress={() => setQuery('')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Icon name="xCircle" size={19} color={colors.onDarkMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={s.filterWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
          {dietMatters ? (
            <>
              <Chip label={t('filterAll')} active={diet === 'all'} onPress={() => setDiet('all')} />
              <Chip label={t('filterVeg')} active={diet === 'veg'} onPress={() => setDiet('veg')} />
              <Chip label={t('filterNonVeg')} active={diet === 'nonveg'} onPress={() => setDiet('nonveg')} />
              <View style={s.filterSep} />
            </>
          ) : null}
          <Chip
            label={t('filterOffers')}
            icon="tag"
            active={offersOnly}
            onPress={() => setOffersOnly((v) => !v)}
          />
          <View style={s.filterSep} />
          <Chip label={t('sortRecommended')} active={sort === 'recommended'} onPress={() => setSort('recommended')} />
          <Chip label={t('sortPriceLow')} active={sort === 'priceLow'} onPress={() => setSort('priceLow')} />
          <Chip label={t('sortPriceHigh')} active={sort === 'priceHigh'} onPress={() => setSort('priceHigh')} />
        </ScrollView>
      </View>

      {loading ? (
        <SkeletonList rows={4} />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(p) => p.id}
          numColumns={2}
          columnWrapperStyle={s.column}
          contentContainerStyle={[s.list, count > 0 && s.listWithBar]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            products.length === 0 ? (
              <EmptyState icon={def.icon} title={t('categoryEmpty')} subtitle={t('categoryEmptySub')} />
            ) : (
              <EmptyState icon="search" title={t('searchNone')} subtitle={t('searchNoneSub')} />
            )
          }
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              shopId={item.shop_id}
              showShop
              style={s.card}
              onPress={() => navigation.navigate('ShopCatalogue', { shopId: item.shop_id })}
            />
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
  headerArtWrap: {
    width: 42, height: 42, borderRadius: radius.md,
    backgroundColor: colors.onDarkSurface,
    alignItems: 'center', justifyContent: 'center',
  },

  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.onDarkSurface,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.onDarkBorder,
    paddingHorizontal: spacing.lg, height: 44, marginTop: spacing.lg,
  },
  searchInput: { flex: 1, color: colors.onDark, fontSize: 13.5, fontFamily: 'Figtree-SemiBold', paddingVertical: 0 },

  filterWrap: { borderBottomWidth: 1, borderBottomColor: colors.line },
  filters: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  filterSep: { width: 1, marginHorizontal: 3, backgroundColor: colors.line },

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

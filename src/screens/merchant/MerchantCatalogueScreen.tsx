import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../lib/LanguageContext';
import { useMerchant } from '../../lib/MerchantContext';
import { colors, radius, spacing, type as typo, shadow, money } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { EmptyState, IconButton, LoadingView, VegMark } from '../../components/ui';
import { MerchantHeader, ChipRow, Toggle } from '../../components/merchantUi';
import { categoryDef } from '../../lib/catalog';
import { Product } from '../../lib/types';

type Filter = 'all' | 'in' | 'out' | 'offer' | 'uncat';

export default function MerchantCatalogueScreen({ navigation, route }: any) {
  const { t } = useLanguage();
  const { shopId, shop } = useMerchant();

  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>(route?.params?.filter ?? 'all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // A Set, not a single id: with one slot, toggling product A then quickly
  // product B meant A's write completing cleared the flag and re-enabled B's
  // switch while B's write was still in flight, so a fast second tap could
  // queue a contradictory write for the same row.
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    // Deliberately unfiltered by is_available: the merchant must be able to
    // see (and switch back on) items the customer app is hiding.
    const { data, error } = await supabase
      .from('products')
      .select('id, shop_id, name, description, price, mrp, unit, image_url, is_available, category, is_veg')
      .eq('shop_id', shopId)
      .order('is_available', { ascending: false })
      .order('name');

    if (error) {
      // Without this the merchant sees "Your catalogue is empty — add a
      // product" after a network blip, which is a frightening thing to show
      // someone who has forty products.
      console.error('[Catalogue] load failed:', error.message);
      setFailed(true);
      return;
    }
    setFailed(false);
    setProducts((data ?? []) as Product[]);
  }, [shopId]);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        await load();
        setLoading(false);
      })();
    }, [load])
  );

  // Dashboard deep-links here with ?filter=out; honour it once on arrival.
  useFocusEffect(
    useCallback(() => {
      const incoming = route?.params?.filter as Filter | undefined;
      if (incoming) {
        setFilter(incoming);
        navigation.setParams({ filter: undefined });
      }
    }, [route?.params?.filter, navigation])
  );

  const toggleAvailability = async (product: Product) => {
    if (savingIds.has(product.id)) return;
    const next = !product.is_available;
    setSavingIds((prev) => new Set(prev).add(product.id));
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, is_available: next } : p))
    );

    const { error } = await supabase
      .from('products')
      .update({ is_available: next })
      .eq('id', product.id);

    if (error) {
      console.error('[Catalogue] availability update failed:', error.message);
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, is_available: !next } : p))
      );
    }
    setSavingIds((prev) => {
      const nextSet = new Set(prev);
      nextSet.delete(product.id);
      return nextSet;
    });
  };

  const counts = useMemo(() => ({
    inStock: products.filter((p) => p.is_available).length,
    outOfStock: products.filter((p) => !p.is_available).length,
    // An uncategorised product still sells from the shop page, but it is
    // invisible to every category tile and to the category browse screen.
    // Surfacing the count is the only way an owner finds out.
    uncategorised: products.filter((p) => !categoryDef(p.category)).length,
  }), [products]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (filter === 'in' && !p.is_available) return false;
      if (filter === 'out' && p.is_available) return false;
      if (filter === 'offer' && !(p.mrp && p.mrp > p.price)) return false;
      if (filter === 'uncat' && categoryDef(p.category)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, query, filter]);

  // The "No category" chip only exists while something is uncategorised. Once
  // the merchant files the last one the chip unmounts, and a filter still set
  // to 'uncat' would leave them staring at an empty catalogue with no chip
  // showing as active — as though everything had been deleted.
  // `!failed` matters: a load error leaves `products` stale but the count
  // recomputed from it is still valid, whereas a load that errored before any
  // data arrived reports 0 and would silently kick the filter back to All.
  useEffect(() => {
    if (!failed && filter === 'uncat' && counts.uncategorised === 0) setFilter('all');
  }, [failed, filter, counts.uncategorised]);

  const retry = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  if (loading) return <LoadingView />;

  const isSearching = query.trim().length > 0 || filter !== 'all';

  return (
    <View style={s.container}>
      <MerchantHeader
        eyebrow={t('mCatalogueTitle')}
        title={`${products.length} ${t('mProductCount')} · ${counts.inStock} ${t('mInStock')}`}
        compact
      >
        <View style={s.searchBar}>
          <Icon name="search" size={18} color="rgba(255,255,255,0.82)" />
          <TextInput
            style={s.searchInput}
            placeholder={t('mSearchProducts')}
            placeholderTextColor="rgba(255,255,255,0.80)"
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
          />
        </View>
      </MerchantHeader>

      <View style={s.chipWrap}>
        <ChipRow<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { key: 'all', label: `${t('mFilterAll')} (${products.length})` },
            { key: 'in', label: `${t('mFilterInStock')} (${counts.inStock})` },
            { key: 'out', label: `${t('mFilterOutOfStock')} (${counts.outOfStock})` },
            { key: 'offer', label: t('mFilterOnOffer') },
            ...(counts.uncategorised > 0
              ? [{ key: 'uncat' as Filter, label: `${t('mUncategorised')} (${counts.uncategorised})` }]
              : []),
          ]}
        />
      </View>

      {/* A banner, not an empty state: a merchant with forty products whose
          refresh failed keeps seeing the (stale) list, so an error hidden
          inside ListEmptyComponent would never render for them at all. */}
      {failed ? (
        <TouchableOpacity style={s.errorBar} onPress={retry} activeOpacity={0.85} disabled={refreshing}>
          <Icon name="alert" size={18} color={colors.warn} />
          <Text style={s.errorText} numberOfLines={2}>{t('loadFailed')}</Text>
          <Text style={s.errorAction}>{refreshing ? t('loading') : t('retry')}</Text>
        </TouchableOpacity>
      ) : null}

      <FlatList
        data={visible}
        keyExtractor={(p) => p.id}
        contentContainerStyle={s.list}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.green900}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        ListEmptyComponent={
          failed ? (
            <EmptyState
              icon="alert"
              title={t('loadFailed')}
              subtitle={t('loadFailedSub')}
              actionLabel={t('retry')}
              onAction={retry}
            />
          ) : isSearching ? (
            <EmptyState icon="search" title={t('mNoMatch')} subtitle={t('mNoMatchSub')} />
          ) : (
            <EmptyState
              icon="clipboard"
              title={t('mEmptyCatalogue')}
              subtitle={t('mEmptyCatalogueSub')}
              actionLabel={t('mAddProduct')}
              onAction={() => navigation.navigate('MerchantProductEdit', { shopId })}
            />
          )
        }
        renderItem={({ item }) => {
          const hasOffer = !!item.mrp && item.mrp > item.price;
          const discount = hasOffer
            ? Math.round(((item.mrp! - item.price) / item.mrp!) * 100)
            : 0;

          const openEdit = () =>
            navigation.navigate('MerchantProductEdit', { shopId, productId: item.id });

          return (
            <View style={[s.card, !item.is_available && s.cardMuted]}>
              {/* The pencil used to be a 16px glyph INSIDE this row's single
                  touchable — it looked like a button, was the size of a
                  raisin, and was not actually one. It is a real 44dp button
                  now, sitting beside a tappable row rather than inside it, so
                  a shop owner working one-handed behind a counter can hit it
                  without aiming. Both still open the same editor. */}
              <View style={s.cardMain}>
                <TouchableOpacity activeOpacity={0.85} style={s.cardTap} onPress={openEdit}>
                  <View style={s.thumb}>
                    {/* The category's own glyph rather than a generic box:
                        the owner reads their catalogue by shape before they
                        read it by name. */}
                    <Icon
                      name={categoryDef(item.category)?.icon ?? 'box'}
                      size={26}
                      color={colors.green900}
                    />
                  </View>

                  <View style={s.info}>
                    <Text style={s.name} numberOfLines={1}>{item.name}</Text>
                    {item.description ? (
                      <Text style={s.desc} numberOfLines={1}>{item.description}</Text>
                    ) : null}

                    <View style={s.tagRow}>
                      {(() => {
                        const def = categoryDef(item.category);
                        if (!def) {
                          return (
                            <View style={[s.tag, s.tagWarn]}>
                              <Icon name="alert" size={14} color={colors.warn} />
                              <Text style={[s.tagText, s.tagTextWarn]}>{t('mUncategorised')}</Text>
                            </View>
                          );
                        }
                        return (
                          <View style={s.tag}>
                            <Icon name={def.icon} size={14} color={colors.muted} />
                            <Text style={s.tagText}>{t(def.labelKey)}</Text>
                          </View>
                        );
                      })()}
                      {(() => {
                        const v = categoryDef(item.category)?.vertical;
                        return v === 'meat' || v === 'food'
                          ? <VegMark veg={item.is_veg !== false} size={13} />
                          : null;
                      })()}
                    </View>

                    <View style={s.priceRow}>
                      <Text style={s.price}>{money(item.price)}</Text>
                      {hasOffer ? (
                        <>
                          <Text style={s.mrp}>{money(item.mrp!)}</Text>
                          <View style={s.offerBadge}>
                            <Text style={s.offerText}>{discount}% {t('mOff')}</Text>
                          </View>
                        </>
                      ) : null}
                      <Text style={s.unit}>/ {item.unit}</Text>
                    </View>
                  </View>
                </TouchableOpacity>

                <IconButton icon="edit" tone="surface" size={21} onPress={openEdit} />
              </View>

              <View style={s.stockRow}>
                <Text style={[s.stockLabel, !item.is_available && s.stockLabelOff]}>
                  {item.is_available ? t('mInStock') : t('mOutOfStock')}
                </Text>
                <Toggle
                  value={item.is_available}
                  disabled={savingIds.has(item.id)}
                  onValueChange={() => toggleAvailability(item)}
                />
              </View>
            </View>
          );
        }}
      />

      {/* A full-width button rather than a floating one: the shop owner is
          most likely holding the phone one-handed behind a counter. */}
      <View style={s.bar}>
        <TouchableOpacity
          activeOpacity={0.85}
          style={s.addBtn}
          onPress={() => navigation.navigate('MerchantProductEdit', { shopId })}
        >
          <Icon name="plus" size={20} color={colors.onAccent} />
          <Text style={s.addText}>{t('mAddProduct')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 9,
    backgroundColor: colors.onDarkSurface, borderRadius: radius.md + 1,
    paddingHorizontal: 13, paddingVertical: 11, marginTop: spacing.md,
  },
  searchInput: { flex: 1, fontSize: 13, fontFamily: 'Figtree-Regular', color: colors.onDark, padding: 0 },

  chipWrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },

  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.line, ...shadow.card,
  },
  cardMuted: { backgroundColor: colors.surfaceAlt },
  cardMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  // The tappable region and the edit button are siblings, not nested — a
  // touchable inside a touchable works, but only by accident of which one
  // claims the gesture first, and this row's two targets deserve to be
  // separate on purpose.
  cardTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  thumb: {
    width: 50, height: 50, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  info: { flex: 1 },
  name: { fontSize: 14, fontFamily: 'Figtree-Bold', color: colors.ink },
  desc: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 5, flexWrap: 'wrap' },
  price: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  mrp: { fontSize: 12, fontFamily: 'Figtree-SemiBold', color: colors.faint, textDecorationLine: 'line-through' },
  offerBadge: { backgroundColor: colors.green100, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  offerText: { fontSize: 10, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  unit: { fontSize: 11.5, fontFamily: 'Figtree-SemiBold', color: colors.muted },

  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  tag: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.surfaceAlt, borderRadius: radius.sm,
    paddingHorizontal: 7, paddingVertical: 3,
  },
  tagWarn: { backgroundColor: colors.warnBg },
  errorBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.warnBg, borderRadius: radius.md,
    marginHorizontal: spacing.lg, marginTop: spacing.md,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
  },
  errorText: { flex: 1, fontSize: 12, fontFamily: 'Figtree-Bold', color: colors.warn },
  errorAction: { fontSize: 12, fontFamily: 'Figtree-ExtraBold', color: colors.warn, textDecorationLine: 'underline' },
  tagText: { fontSize: 10, fontFamily: 'Figtree-Bold', color: colors.body },
  tagTextWarn: { color: colors.warn },

  stockRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderTopWidth: 1, borderTopColor: colors.line,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
  },
  stockLabel: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  stockLabelOff: { color: colors.danger },

  bar: {
    backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line,
    paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 20, ...shadow.bar,
  },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: colors.yellow, borderRadius: radius.md, paddingVertical: 14,
  },
  addText: { fontSize: 14.5, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent },
});

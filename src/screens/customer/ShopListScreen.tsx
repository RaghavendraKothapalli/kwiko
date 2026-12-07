import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, TextInput, ImageBackground,
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../lib/LanguageContext';
import { colors, radius, spacing, type as typo } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { EmptyState, SkeletonList, RatingChip, Chip } from '../../components/ui';
import { CATEGORY_ART } from '../../components/art';
import { Vertical, verticalDef, isVertical } from '../../lib/catalog';
import { Shop } from '../../lib/types';

// Every shop in one vertical. This was the last screen still wearing the
// native stack header — a pale bar with a "Home" pill on a page where every
// other screen draws its own dark one, which is exactly why it looked like it
// came from a different app. It now owns its header (headerShown is off for
// this route in App.tsx) and the rows carry what actually decides where
// someone shops: open or closed, how long delivery takes, and a rating.

type Filter = 'all' | 'open';

export default function ShopListScreen({ route, navigation }: any) {
  // `vertical` is what Home sends now. `category` is the older param shape,
  // still accepted so an existing deep link or a back-stack entry from a
  // previous build does not land on an empty list.
  const raw: string | undefined = route.params?.vertical ?? route.params?.category;
  // Data-driven rather than a list of the verticals that existed when this
  // line was written: the hardcoded version silently sent every "All
  // services" tap to the grocery shop list.
  const vertical: Vertical = isVertical(raw) ? raw : 'grocery';
  const def = verticalDef(vertical);

  const { t } = useLanguage();
  const [shops, setShops] = useState<Shop[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState<string>(route.params?.query ?? '');
  const [filter, setFilter] = useState<Filter>('all');
  // Without this, a failed query left `shops` empty and the screen rendered
  // "No meat shops yet — they will join in Kovvur soon" to someone who is
  // simply offline. Home already draws this distinction; this screen did not.
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('shops')
      .select('id, name, category, address, tagline, is_open, delivery_minutes, avg_rating, rating_count')
      .eq('category', def.shopCategory)
      .eq('is_approved', true)
      // Open shops first: a closed one is a dead end, however good its rating.
      .order('is_open', { ascending: false })
      .order('name');

    if (error) {
      console.error('[ShopList] load failed:', error.message);
      setFailed(true);
    } else {
      setFailed(false);
      setShops((data ?? []) as unknown as Shop[]);
    }
    setLoading(false);
  }, [def.shopCategory]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return shops.filter((shop) => {
      if (filter === 'open' && !shop.is_open) return false;
      if (!q) return true;
      return (
        shop.name.toLowerCase().includes(q) ||
        (shop.address ?? '').toLowerCase().includes(q) ||
        (shop.tagline ?? '').toLowerCase().includes(q)
      );
    });
  }, [shops, query, filter]);

  const openCount = shops.filter((s2) => s2.is_open).length;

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
            <Text style={s.headerTitle} numberOfLines={1}>{t(def.titleKey)}</Text>
            <Text style={s.headerMeta} numberOfLines={1}>
              {loading ? ' ' : `${shops.length} · ${openCount} ${t('open').toLowerCase()}`}
            </Text>
          </View>
        </View>

        <View style={s.searchBar}>
          <Icon name="search" size={18} color={colors.onDarkMuted} />
          <TextInput
            style={s.searchInput}
            placeholder={t('searchShops')}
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
        <Chip label={t('filterAll')} active={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip
          label={t('open')}
          active={filter === 'open'}
          onPress={() => setFilter(filter === 'open' ? 'all' : 'open')}
        />
      </View>

      {loading ? (
        <SkeletonList rows={4} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(shop) => shop.id}
          contentContainerStyle={s.list}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            // Three genuinely different situations, and only one of them is
            // worth retrying: the request failed, the town has no shops in
            // this vertical yet, or the customer's own search matched none.
            failed ? (
              <EmptyState
                icon="alert"
                title={t('loadFailed')}
                subtitle={t('loadFailedSub')}
                actionLabel={t('retry')}
                onAction={load}
              />
            ) : shops.length === 0 ? (
              <EmptyState icon="shops" title={t(def.emptyTitleKey)} subtitle={t(def.emptyKey)} />
            ) : filter === 'open' && !query.trim() ? (
              // "Try a different search" is the wrong advice for someone who
              // never typed one — at 10pm every shop is shut and the only
              // thing they did was tap the Open chip.
              <EmptyState icon="clock" title={t('noShopsOpen')} subtitle={t('noShopsOpenSub')} />
            ) : (
              <EmptyState icon="search" title={t('noShopsFound')} subtitle={t('noShopsFoundSub')} />
            )
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.88}
              style={s.card}
              onPress={() =>
                navigation.navigate('ShopCatalogue', { shopId: item.id, shopName: item.name })
              }
            >
              <ImageBackground
                source={CATEGORY_ART[def.allShopsArt]}
                style={s.banner}
                imageStyle={s.bannerImage}
              >
                <RatingChip
                  rating={item.avg_rating}
                  count={item.rating_count}
                  newLabel={t('ratingNew')}
                  tone="light"
                />
                {/* The closed state is a veil over the whole banner, not a
                    small grey pill: a shut shop should read as shut before
                    anyone taps in and finds an unbuyable catalogue. */}
                {!item.is_open ? (
                  <View style={s.closedVeil}>
                    <Text style={s.closedText}>{t('shopClosedNow')}</Text>
                  </View>
                ) : null}
              </ImageBackground>

              <View style={s.body}>
                <Text style={s.name} numberOfLines={1}>{item.name}</Text>
                {item.tagline ? (
                  <Text style={s.tagline} numberOfLines={1}>{item.tagline}</Text>
                ) : null}

                <View style={s.metaRow}>
                  <View style={s.metaChip}>
                    <Icon name="clock" size={13} color={colors.body} />
                    <Text style={s.metaChipText}>
                      {item.delivery_minutes ?? 20} {t('minsShort')}
                    </Text>
                  </View>
                  {item.address ? (
                    <View style={s.metaChip}>
                      <Icon name="pin" size={13} color={colors.body} />
                      <Text style={s.metaChipText} numberOfLines={1}>{item.address}</Text>
                    </View>
                  ) : null}
                </View>
              </View>

              <View style={s.chevron}>
                <Icon name="chevronRight" size={18} color={colors.faint} />
              </View>
            </TouchableOpacity>
          )}
        />
      )}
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

  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.onDarkSurface,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.onDarkBorder,
    paddingHorizontal: spacing.lg, height: 44, marginTop: spacing.lg,
  },
  searchInput: { flex: 1, color: colors.onDark, fontSize: 13.5, fontFamily: 'Figtree-SemiBold', paddingVertical: 0 },

  filterWrap: {
    flexDirection: 'row', gap: spacing.sm,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    borderBottomWidth: 1, borderBottomColor: colors.line,
  },

  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },

  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.line, overflow: 'hidden',
  },
  banner: { height: 92, padding: spacing.md, alignItems: 'flex-start' },
  bannerImage: { resizeMode: 'cover' },
  closedVeil: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    backgroundColor: 'rgba(8,11,9,0.74)',
    alignItems: 'center', justifyContent: 'center',
  },
  closedText: { fontSize: 12, fontFamily: 'Figtree-ExtraBold', color: colors.onDarkMuted, letterSpacing: 0.3 },

  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg, gap: 3 },
  name: { ...typo.h3, color: colors.ink },
  tagline: { fontSize: 11.5, fontFamily: 'Figtree-SemiBold', color: colors.muted, lineHeight: 16 },

  // paddingRight reserves the chevron's lane. Without it a long address
  // chip shrinks to fill the row and its truncated text runs underneath the
  // chevron glyph, which sits absolutely positioned over this same band.
  metaRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginTop: spacing.sm, paddingRight: 26,
  },
  metaChip: {
    flexShrink: 1,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.surfaceAlt, borderRadius: radius.sm,
    paddingHorizontal: 8, paddingVertical: 4,
  },
  metaChipText: { flexShrink: 1, fontSize: 10.5, fontFamily: 'Figtree-Bold', color: colors.body },

  chevron: { position: 'absolute', right: spacing.lg, bottom: spacing.lg + 2 },
});

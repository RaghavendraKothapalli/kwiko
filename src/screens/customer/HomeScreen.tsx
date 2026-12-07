import React, { useCallback, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, Linking,
  ImageBackground, StatusBar, RefreshControl, useWindowDimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/AuthContext';
import { useCart } from '../../lib/CartContext';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { colors, radius, spacing, type as typo, layout, discountPercent, slopTo } from '../../lib/theme';
import { useDisplay, fs } from '../../lib/DisplayContext';
import { Icon, IconName } from '../../components/Icon';
import { Avatar, Skeleton, RatingChip, BrandMark } from '../../components/ui';
import { fetchUnreadCount } from '../../lib/notifications';
import { ProductCard } from '../../components/ProductCard';
import { CATEGORY_ART, BANNER_ART, HERO_ART } from '../../components/art';
import { SUPPORT_PHONE } from '../../lib/config';
import {
  VERTICALS, CATEGORIES, verticalDef, Vertical, ProductCategory,
} from '../../lib/catalog';
import { Shop, Product } from '../../lib/types';

// Home is three storefronts behind one header. The mode pills at the top of
// the hero are the only control that matters here: switching one changes the
// banners, the category tiles, the shops rail and both product rails, because
// each vertical is a different set of shops selling different things. (Before
// this, the pills set a state variable nothing read — every tile in every
// mode opened the same grocery shop list.)


// 42dp control + 6 above + 6 below = 54dp of height, and nothing added
// sideways where the neighbours are.
const VSLOP = { top: 6, bottom: 6, left: 0, right: 0 };

// Carries its shop id so ADD can reach the cart without another lookup, and
// the shop's name so a cross-shop rail can say where the item came from.
type RailProduct = Product & { shop_id: string };

const greetingKey = (): TranslationKey => {
  const h = new Date().getHours();
  // 1am is not morning to anyone ordering food. The night bucket runs until
  // 5, which is also when the fish market opens.
  if (h < 5) return 'greetingNight';
  if (h < 12) return 'greetingMorning';
  if (h < 17) return 'greetingAfternoon';
  if (h < 21) return 'greetingEvening';
  return 'greetingNight';
};

// The glyph that fronts each vertical in the switcher strip. Kept here rather
// than on VerticalDef because it is a property of this one control, not of
// the vertical itself — the shop list and the category grid already have
// their own, richer artwork for the same three things.
const TAB_ICON: Record<Vertical, IconName> = {
  grocery: 'staples',
  meat: 'chicken',
  food: 'biryani',
  services: 'broom',
};

export default function HomeScreen({ navigation }: any) {
  const { count } = useCart();
  const { fullName, customerId } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();
  // Home's own catalogue text — section headings and the category grid —
  // follows the same setting the product cards do. The header band above it
  // deliberately does not: the greeting, the address and the search box are
  // chrome, not catalogue, and growing them eats the screen the goods are
  // supposed to be shown in.
  const { scale: textScale } = useDisplay();
  const s = stylesFor(textScale);

  const [vertical, setVertical] = useState<Vertical>('grocery');
  const [shops, setShops] = useState<Shop[]>([]);
  const [offers, setOffers] = useState<RailProduct[]>([]);
  const [fresh, setFresh] = useState<RailProduct[]>([]);
  const [again, setAgain] = useState<RailProduct[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [loadedFor, setLoadedFor] = useState<Vertical | null>(null);
  const [failed, setFailed] = useState(false);
  // The "Delivering to" line used to be a hardcoded string — literally
  // "Home · Kovvur" for every customer, whatever address they had saved. On a
  // delivery app that line is a promise about where the order is going, and
  // printing one the app has not checked is worse than printing nothing.
  const [deliverTo, setDeliverTo] = useState<{ label: string | null; text: string; pinned: boolean } | null>(null);

  // Tapping three mode pills quickly puts three loads in flight. Without a
  // guard the LAST response to arrive wins, which could leave `loadedFor` on
  // a mode the user already left — and because `loaded` compares the two,
  // Home would sit on loading skeletons permanently with no way back except
  // pull-to-refresh.
  const runId = useRef(0);
  const againRunId = useRef(0);
  const addressRunId = useRef(0);

  const def = verticalDef(vertical);

  // Four tiles per row and two cards per row, sized from the real screen
  // width. Percentages plus a fixed gap overflow by a fraction of a pixel on
  // a 320dp phone, and a flex-wrap row answers that by dropping to three
  // tiles per row — so the grid silently reflows on the smallest devices.
  const { width } = useWindowDimensions();
  // The -1 is slack: the fit is otherwise exact, and any future border or
  // margin on a tile would silently reflow the grid to three per row again.
  const gridInner = width - spacing.lg * 2 - 1;
  const tileWidth = (gridInner - spacing.md * 3) / 4;
  const freshWidth = (gridInner - spacing.md) / 2;
  // There is no catGlyph any more. The grid used to be coloured squares with
  // an outline icon floating in the middle, and the fix kept being "make the
  // glyph bigger" — 26px, then 54% of the tile — when the real problem was
  // that the tile itself said nothing. Each tile is now a drawing of its own
  // category, so the glyph it was carrying has been removed rather than
  // resized again.

  const load = useCallback(
    async (v: Vertical) => {
      const id = (runId.current += 1);
      const d = verticalDef(v);
      // Rails filter on the SHOP's vertical, not the product's category: a
      // product a merchant has not categorised yet still belongs in its
      // shop's storefront, and should not vanish from Home because of it.
      const productSelect =
        'id, shop_id, name, description, price, mrp, unit, image_url, is_available, category, is_veg, duration_minutes, shops!inner(name, is_approved, category)';

      const [shopRes, offerRes, freshRes] = await Promise.all([
        supabase
          .from('shops')
          .select('id, name, category, address, tagline, is_open, delivery_minutes, avg_rating, rating_count')
          .eq('category', d.shopCategory)
          .eq('is_approved', true)
          .order('is_open', { ascending: false })
          .order('name')
          .limit(12),
        // PostgREST cannot compare two columns, so "mrp > price" has to be
        // applied in JS. That means over-fetching deliberately: a bare
        // limit(14) on an unordered "mrp is not null" set could come back as
        // fourteen rows whose mrp is stale junk, and the offers rail would
        // vanish while real discounts sat one row further down.
        supabase
          .from('products')
          .select(productSelect)
          .not('mrp', 'is', null)
          .eq('is_available', true)
          .eq('shops.is_approved', true)
          .eq('shops.category', d.shopCategory)
          .order('created_at', { ascending: false })
          .limit(60),
        supabase
          .from('products')
          .select(productSelect)
          .eq('is_available', true)
          .eq('shops.is_approved', true)
          .eq('shops.category', d.shopCategory)
          .order('created_at', { ascending: false })
          // Deliberately more than the 8 rendered: the offers rail now takes
          // up to 12 of the newest rows and Fresh picks subtracts them, so a
          // limit of 16 could leave only 4 cards behind.
          .limit(28),
      ]);

      if (id !== runId.current) return; // a newer mode switch already answered

      // Keyed on the shops query alone, because the error card renders in the
      // shops slot. Requiring all three to fail was too weak: on flaky 3G one
      // request times out while the others succeed, and the shops rail would
      // fall back to the "we're onboarding shops in Kovvur" card — the exact
      // message this was added to stop showing to someone who is just offline.
      setFailed(!!shopRes.error);

      if (shopRes.error) console.error('[Home] shops failed:', shopRes.error.message);
      else setShops((shopRes.data ?? []) as unknown as Shop[]);

      // A non-null mrp is not the same as a discount: an mrp at or below the
      // selling price is a data-entry slip, and those cards would render in
      // "Best offers" with no badge and no struck-through price.
      const realOffers = ((offerRes.data ?? []) as unknown as RailProduct[])
        .filter((p) => discountPercent(p.price, p.mrp) != null)
        .slice(0, 12);
      if (offerRes.error) console.error('[Home] offers failed:', offerRes.error.message);
      else setOffers(realOffers);

      // Fresh picks excludes whatever the offers rail already showed, or Home
      // renders the same handful of products twice under two headings.
      const offerIds = new Set(realOffers.map((p) => p.id));
      if (freshRes.error) console.error('[Home] products failed:', freshRes.error.message);
      else {
        setFresh(
          ((freshRes.data ?? []) as unknown as RailProduct[]).filter((p) => !offerIds.has(p.id))
        );
      }

      setLoadedFor(v);
    },
    []
  );

  // "Order again" is the one rail that ignores the mode: someone who reorders
  // milk every week should not have to remember which storefront it was in.
  const loadAgain = useCallback(async () => {
    // Its own guard: on logout the synchronous setAgain([]) below can still be
    // overtaken by an in-flight fetch for the previous customer, which would
    // repopulate the rail with someone else's purchase history.
    const id = (againRunId.current += 1);
    if (!customerId) {
      setAgain([]);
      return;
    }
    // Two steps on purpose. PostgREST's `referencedTable` ordering sorts rows
    // INSIDE an embedded resource, not the parent rows — and `orders` is a
    // to-one embed here, so ordering by it sorts a one-element set and does
    // nothing at all. The parent order_items would come back in whatever
    // order the planner chose, and "Order again" would show arbitrary items
    // from arbitrary old orders. order_items has no timestamp of its own, so
    // the recency has to come from the orders themselves.
    const { data: orderRows, error: oErr } = await supabase
      .from('orders')
      .select('id')
      .eq('customer_id', customerId)
      // A cancelled order is not something to invite the customer to repeat.
      .neq('status', 'cancelled')
      .order('created_at', { ascending: false })
      .limit(12);

    if (id !== againRunId.current) return;
    if (oErr) {
      console.error('[Home] order history failed:', oErr.message);
      setAgain([]);
      return;
    }
    const orderIds = ((orderRows ?? []) as { id: string }[]).map((o) => o.id);
    if (orderIds.length === 0) {
      setAgain([]);
      return;
    }

    const { data: itemRows, error: iErr } = await supabase
      .from('order_items')
      .select('order_id, product_id')
      .in('order_id', orderIds)
      .not('product_id', 'is', null);

    if (id !== againRunId.current) return;
    if (iErr) {
      console.error('[Home] order items failed:', iErr.message);
      setAgain([]);
      return;
    }

    const rank = new Map(orderIds.map((id, i) => [id, i]));
    const ids: string[] = [];
    for (const row of [...((itemRows ?? []) as { order_id: string; product_id: string | null }[])]
      .sort((a, b) => (rank.get(a.order_id) ?? 99) - (rank.get(b.order_id) ?? 99))) {
      if (row.product_id && !ids.includes(row.product_id)) ids.push(row.product_id);
      if (ids.length >= 10) break;
    }
    if (ids.length === 0) {
      setAgain([]);
      return;
    }

    const { data, error: pErr } = await supabase
      .from('products')
      .select('id, shop_id, name, description, price, mrp, unit, image_url, is_available, category, is_veg, duration_minutes, shops!inner(name, is_approved)')
      .in('id', ids)
      .eq('is_available', true)
      .eq('shops.is_approved', true);

    if (id !== againRunId.current) return;
    if (pErr) {
      console.error('[Home] reorder products failed:', pErr.message);
      setAgain([]);
      return;
    }
    if (id !== againRunId.current) return;
    // Keep the order the ids were collected in — most recently bought first,
    // which the `.in()` result does not preserve.
    const byId = new Map((data ?? []).map((p: any) => [p.id, p as RailProduct]));
    setAgain(ids.map((id) => byId.get(id)).filter(Boolean) as RailProduct[]);
  }, [customerId]);

  // Where this customer's order would actually go. Its own query rather than
  // a join onto anything else: it is tiny, it does not change when the mode
  // pill changes, and it has to survive a failure of everything around it —
  // the header should still say the truth about the address even if the whole
  // storefront failed to load.
  const loadDeliverTo = useCallback(async () => {
    const id = (addressRunId.current += 1);
    if (!customerId) {
      setDeliverTo(null);
      return;
    }
    // limit(1), not maybeSingle(): two rows flagged default is a reachable
    // state (setting a default is two writes, not one), and maybeSingle turns
    // that into a hard error rather than a harmless extra row.
    const { data, error } = await supabase
      .from('addresses')
      .select('label, full_address, lat, lng')
      .eq('customer_id', customerId)
      .eq('is_default', true)
      .order('created_at', { ascending: false })
      .limit(1);

    if (id !== addressRunId.current) return;
    if (error) {
      console.error('[Home] address failed:', error.message);
      // Leave whatever was already showing rather than blanking a correct
      // line because one refresh timed out.
      return;
    }
    const row = data?.[0];
    if (!row) {
      setDeliverTo(null);
      return;
    }
    setDeliverTo({
      label: row.label?.trim() || null,
      // Only the first component: the header has one line, and "H.No 4-12,
      // Beside SBI, Main Road, Kovvur, 534350" truncated mid-word tells the
      // customer less than the part they actually recognise.
      text: String(row.full_address ?? '').split(',')[0].trim(),
      pinned: row.lat != null && row.lng != null,
    });
  }, [customerId]);

  useFocusEffect(
    useCallback(() => {
      load(vertical);
    }, [load, vertical])
  );

  useFocusEffect(
    useCallback(() => {
      loadDeliverTo();
    }, [loadDeliverTo])
  );

  // Separate from the vertical load: order history does not change when the
  // mode pill changes, and pairing them cost a wasted round trip per tap.
  useFocusEffect(
    useCallback(() => {
      loadAgain();
    }, [loadAgain])
  );

  useFocusEffect(
    useCallback(() => {
      let live = true;
      fetchUnreadCount('customer', customerId).then((n) => {
        if (live) setUnreadNotifs(n);
      });
      return () => {
        live = false;
      };
    }, [customerId])
  );

  const switchVertical = (next: Vertical) => {
    if (next === vertical) return;
    // Clear immediately so the previous mode's shops never flash under the
    // new mode's heading while the query is in flight.
    setVertical(next);
    setLoadedFor(null);
    setFailed(false);
    setShops([]);
    setOffers([]);
    setFresh([]);
  };

  const loaded = loadedFor === vertical;

  const openShopList = () => navigation.navigate('ShopList', { vertical });
  const openCategory = (category: ProductCategory) =>
    navigation.navigate('Category', { category });
  const openShop = (shop: Shop) =>
    navigation.navigate('ShopCatalogue', { shopId: shop.id, shopName: shop.name });

  const tiles = def.categories;

  return (
    <View style={s.container}>
      <StatusBar barStyle="light-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.green900}
            onRefresh={async () => {
              setRefreshing(true);
              // loadDeliverTo belongs here too. It was left out at first, so
              // an address query that timed out on a cold start left the
              // header reading "Add an address" over a saved address, and
              // pull-to-refresh — the obvious thing to try — refreshed
              // everything except the line that was wrong.
              await Promise.all([load(vertical), loadAgain(), loadDeliverTo()]);
              setRefreshing(false);
            }}
          />
        }
      >
        {/* ------------------------- Hero ------------------------- */}
        <ImageBackground source={HERO_ART} style={s.hero} imageStyle={s.heroImage}>
          <View style={s.heroTop}>
            <View style={s.brandRow}>
              <BrandMark size={46} />
              <View style={s.brandText}>
                <Text style={s.eyebrow}>
                  {fullName?.trim()
                    ? `${t(greetingKey())}, ${fullName.trim().split(' ')[0]}`
                    : t('brandEyebrow')}
                </Text>
                <Text style={s.heroTitle}>{t('deliveryTime')}</Text>
              </View>
            </View>

            {/* Vertical-only slop. These three buttons sit 7dp apart, so a
                symmetric slop of 6 would have each one reaching 6dp sideways
                into a 7dp gap — the later sibling wins a contested hit on
                both platforms, so a tap in the channel beside the language
                pill would silently dial support. Growing the target upward
                and downward gets them past 44dp with nothing to fight over. */}
            <View style={s.heroActions}>
              <TouchableOpacity style={s.langBtn} onPress={toggleLanguage} hitSlop={VSLOP}>
                <Text style={s.langBtnText}>{language === 'te' ? 'EN' : 'తె'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={s.iconBtn}
                onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)}
                hitSlop={VSLOP}
              >
                <Icon name="phone" size={20} color={colors.onDark} />
              </TouchableOpacity>
              <TouchableOpacity
                style={s.iconBtn}
                onPress={() => navigation.navigate('Notifications', { ownerType: 'customer', ownerId: customerId })}
                hitSlop={VSLOP}
              >
                <Icon name="bell" size={20} color={colors.onDark} />
                {unreadNotifs > 0 ? <View style={s.bellDot} /> : null}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('CAccount')}
                hitSlop={VSLOP}
              >
                <Avatar name={fullName} size={42} tone="light" />
              </TouchableOpacity>
            </View>
          </View>

          {/* The real saved address, or an honest invitation to add one. */}
          <TouchableOpacity
            style={s.locationRow}
            activeOpacity={0.75}
            onPress={() => navigation.navigate('AddressList')}
          >
            {/* The line and the icon are derived from ONE value. Computing
                them separately let the crosshair "pinned" icon show beside
                the words "Add an address" — an address row with coordinates
                but a full_address starting with a comma leaves the join
                empty, and only the text had a fallback. */}
            {(() => {
              const line = [deliverTo?.label, deliverTo?.text].filter(Boolean).join(' · ');
              const has = line.length > 0;
              return (
                <>
                  <Icon
                    name={has && deliverTo?.pinned ? 'locate' : 'pin'}
                    size={17}
                    color={colors.yellow}
                  />
                  <Text style={s.locationLabel}>{t('deliverTo')}</Text>
                  <Text style={s.locationValue} numberOfLines={1}>
                    {has ? line : t('setLocation')}
                  </Text>
                </>
              );
            })()}
            <Icon name="chevronRight" size={16} color={colors.onDarkMuted} />
          </TouchableOpacity>

          {/* A button, not an input: search lives in its own tab where it can
              search products as well as shops. Two search fields that behave
              differently is the confusing version. */}
          <TouchableOpacity
            style={s.searchBar}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('CSearch')}
          >
            <Icon name="search" size={18} color={colors.onDarkMuted} />
            <Text style={s.searchText}>{t('searchPlaceholder')}</Text>
          </TouchableOpacity>

          {/* Icon plus label, not label alone. Four word-pills in a row all
              look identical until you read them, which makes switching
              vertical a reading task rather than a pointing one — and this
              strip is the most-tapped control on the most-opened screen. The
              glyph is what the thumb aims at; the word confirms it. */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
            {VERTICALS.map((v) => {
              const active = vertical === v.key;
              return (
                <TouchableOpacity
                  key={v.key}
                  activeOpacity={0.75}
                  style={[s.tab, active && s.tabActive]}
                  onPress={() => switchVertical(v.key)}
                >
                  <Icon
                    name={TAB_ICON[v.key]}
                    size={18}
                    color={active ? colors.onAccent : colors.onDarkMuted}
                  />
                  <Text style={[s.tabText, active && s.tabTextActive]}>{t(v.labelKey)}</Text>
                </TouchableOpacity>
              );
            })}
            <View style={[s.tab, s.tabDisabled]}>
              <Icon name="medicine" size={18} color={colors.onDarkMuted} />
              <Text style={s.tabText}>{t('tabMedicine')} · {t('soon')}</Text>
            </View>
          </ScrollView>
        </ImageBackground>

        {/* ----------------------- Banners ------------------------ */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.bannerRow}
          snapToInterval={286}
          decelerationRate="fast"
        >
          {def.banners.map((banner) => (
            <TouchableOpacity key={banner.art} activeOpacity={0.9} onPress={openShopList}>
              <ImageBackground
                source={BANNER_ART[banner.art]}
                style={s.banner}
                imageStyle={s.bannerImage}
              >
                <View style={s.bannerIcon}>
                  <Icon name={banner.icon} size={25} color={colors.yellow} />
                </View>
                <Text style={s.bannerTitle} numberOfLines={2}>{t(banner.titleKey)}</Text>
                <Text style={s.bannerSub} numberOfLines={1}>{t(banner.subKey)}</Text>
              </ImageBackground>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* ---------------------- Categories ---------------------- */}
        <SectionTitle title={t('exploreCategories')} />
        <View style={s.grid}>
          {tiles.map((key) => {
            const cat = CATEGORIES[key];
            return (
              <TouchableOpacity
                key={key}
                activeOpacity={0.85}
                disabled={cat.comingSoon}
                style={[s.catTile, { width: tileWidth }]}
                onPress={() => openCategory(key)}
              >
                <ImageBackground
                  source={CATEGORY_ART[cat.art]}
                  style={s.catArt}
                  imageStyle={s.catArtImage}
                >
                  {/* No glyph. The tile behind is a drawing of the thing
                      itself, and stamping the outline icon over it gave every
                      tile two subjects. The icon still earns its place in the
                      category chips and on a product card, where there is no
                      illustration to carry the meaning. */}
                  {cat.comingSoon ? (
                    <View style={s.soonBadge}>
                      <Text style={s.soonText}>{t('soon')}</Text>
                    </View>
                  ) : null}
                </ImageBackground>
                <Text style={s.catLabel} numberOfLines={2}>{t(cat.labelKey)}</Text>
              </TouchableOpacity>
            );
          })}

          {/* The tile that closes the grid always goes to the shop list, so
              there is a way through to a shop that stocks something no tile
              covers. */}
          <TouchableOpacity activeOpacity={0.85} style={[s.catTile, { width: tileWidth }]} onPress={openShopList}>
            <ImageBackground
              source={CATEGORY_ART[def.allShopsArt]}
              style={s.catArt}
              imageStyle={s.catArtImage}
            >
              {/* Same as the tiles above: the shopfront is drawn into the
                  art, so there is no glyph to add over it. */}
            </ImageBackground>
            <Text style={s.catLabel} numberOfLines={2}>{t(def.allShopsLabelKey)}</Text>
          </TouchableOpacity>
        </View>

        {/* --------------------- Order again ---------------------- */}
        {again.length > 0 ? (
          <>
            <SectionTitle title={t('orderAgain')} subtitle={t('orderAgainSub')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail}>
              {again.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  shopId={product.shop_id}
                  showShop
                  onPress={() => navigation.navigate('ShopCatalogue', { shopId: product.shop_id })}
                />
              ))}
            </ScrollView>
          </>
        ) : null}

        {/* --------------------- Best offers ---------------------- */}
        {/* One heading for both states, with the same action row, so the
            section fills in rather than reflowing when the data lands. */}
        {!loaded || offers.length > 0 ? (
          <>
            <SectionTitle
              title={t('bestOffers')}
              subtitle={t('bestOffersSub')}
              actionLabel={t('seeAll')}
              onAction={openShopList}
            />
            {!loaded ? (
              <RailSkeleton />
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail}>
                {offers.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    shopId={product.shop_id}
                    showShop
                    onPress={() => navigation.navigate('ShopCatalogue', { shopId: product.shop_id })}
                  />
                ))}
              </ScrollView>
            )}
          </>
        ) : null}

        {/* ---------------------- Shops rail ---------------------- */}
        <SectionTitle
          title={t('shopsNearYou')}
          actionLabel={t('seeAll')}
          onAction={openShopList}
        />
        {!loaded ? (
          <RailSkeleton />
        ) : failed && shops.length === 0 ? (
          // Distinct from the empty state on purpose: "we could not reach the
          // server" and "there are no shops here" look identical to a user
          // otherwise, and only one of them is worth retrying.
          <View style={s.emptyCard}>
            <Icon name="alert" size={24} color={colors.warn} />
            <Text style={s.emptyTitle}>{t('loadFailed')}</Text>
            <Text style={s.emptySub}>{t('loadFailedSub')}</Text>
            <TouchableOpacity style={s.retryBtn} onPress={() => load(vertical)}>
              <Text style={s.retryText}>{t('retry')}</Text>
            </TouchableOpacity>
          </View>
        ) : shops.length === 0 ? (
          <View style={s.emptyCard}>
            <Icon name="shops" size={24} color={colors.faint} />
            <Text style={s.emptyTitle}>{t('noShops')}</Text>
            <Text style={s.emptySub}>{t(def.emptyKey)}</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail}>
            {shops.map((shop) => (
              <TouchableOpacity
                key={shop.id}
                activeOpacity={0.88}
                style={s.shopCard}
                onPress={() => openShop(shop)}
              >
                <ImageBackground
                  source={CATEGORY_ART[def.allShopsArt]}
                  style={s.shopArt}
                  imageStyle={s.shopArtImage}
                >
                  <View style={[s.shopDot, shop.is_open ? s.shopDotOpen : s.shopDotClosed]}>
                    <Text style={[s.shopDotText, !shop.is_open && s.shopDotTextClosed]}>
                      {shop.is_open ? t('open') : t('closed')}
                    </Text>
                  </View>
                  <View style={s.shopRating}>
                    <RatingChip
                      rating={shop.avg_rating}
                      count={shop.rating_count}
                      newLabel={t('ratingNew')}
                      tone="light"
                    />
                  </View>
                </ImageBackground>
                <View style={s.shopBody}>
                  <Text style={s.shopName} numberOfLines={1}>{shop.name}</Text>
                  <View style={s.shopMetaRow}>
                    <Icon name="clock" size={13} color={colors.muted} />
                    <Text style={s.shopMeta} numberOfLines={1}>
                      {shop.delivery_minutes ?? 20} {t('minsShort')}
                    </Text>
                    <Text style={s.shopDotSep}>·</Text>
                    <Text style={s.shopMeta} numberOfLines={1}>
                      {shop.address ?? t('locationLabel')}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* --------------------- Fresh picks ---------------------- */}
        {loaded && fresh.length > 0 ? (
          <>
            <SectionTitle
              title={t('freshPicks')}
              subtitle={t('freshPicksSub')}
              actionLabel={t('seeAll')}
              onAction={openShopList}
            />
            <View style={s.freshGrid}>
              {fresh.slice(0, 8).map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  shopId={product.shop_id}
                  showShop
                  style={{ width: freshWidth }}
                  onPress={() => navigation.navigate('ShopCatalogue', { shopId: product.shop_id })}
                />
              ))}
            </View>
          </>
        ) : null}

        {count > 0 ? <View style={s.cartSpacer} /> : null}
      </ScrollView>
    </View>
  );
}

/* ------------------------------------------------------------------ */

function SectionTitle({
  title, subtitle, actionLabel, onAction,
}: { title: string; subtitle?: string; actionLabel?: string; onAction?: () => void }) {
  // These two live outside HomeScreen, so they cannot borrow its `s` — they
  // have to read the setting themselves. This is the heading over every rail
  // on the screen, so it is precisely the text the control exists to grow.
  const { scale } = useDisplay();
  const s = stylesFor(scale);

  return (
    <View style={s.sectionRow}>
      <View style={s.sectionText}>
        <Text style={s.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={s.sectionSub}>{subtitle}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <TouchableOpacity onPress={onAction} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Text style={s.sectionAction}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function RailSkeleton() {
  const { scale } = useDisplay();
  const s = stylesFor(scale);

  return (
    <View style={s.railSkeleton}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={s.skeletonCard}>
          <Skeleton height={112} radius={radius.md} />
          <Skeleton width="70%" height={12} />
          <Skeleton width="45%" height={10} />
        </View>
      ))}
    </View>
  );
}

// Only the catalogue half of this sheet takes the scale — see the note by
// useDisplay() above. Everything else is a fixed size on purpose.
const makeStyles = (z: number) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: layout.tabBarSpace },

  /* Hero */
  hero: {
    paddingTop: 52,
    paddingHorizontal: spacing.lg + 2,
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: radius.xl + 8,
    borderBottomRightRadius: radius.xl + 8,
    overflow: 'hidden',
    // The gold lining, so the first screen carries the same edge as every
    // header behind it — and as the pamphlet the shop owner was handed.
    borderBottomWidth: 1,
    borderColor: colors.goldLine,
  },
  heroImage: { resizeMode: 'cover' },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 },
  brandText: { flex: 1 },
  eyebrow: { ...typo.tiny, fontSize: 9.5, fontFamily: 'Figtree-Regular', color: colors.onDarkMuted },
  heroTitle: { fontSize: 18, fontFamily: 'Figtree-ExtraBold', color: colors.onDark, marginTop: 2 },
  heroActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  langBtn: {
    height: 42, minWidth: 42, paddingHorizontal: 11, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.onDarkBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  langBtnText: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },
  iconBtn: {
    width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.onDarkSurface,
    borderWidth: 1, borderColor: colors.onDarkBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  bellDot: {
    position: 'absolute', top: 7, right: 7,
    width: 9, height: 9, borderRadius: 5,
    backgroundColor: colors.yellow,
    borderWidth: 1.5, borderColor: colors.headerBg,
  },

  // paddingVertical rather than a bare row: this is the tap target that opens
  // the address book, and it was a 16dp-tall strip of text.
  locationRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: spacing.md, paddingVertical: spacing.sm,
  },
  locationLabel: { fontSize: 11.5, fontFamily: 'Figtree-SemiBold', color: colors.onDarkMuted },
  locationValue: { flex: 1, fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },

  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.onDarkSurface,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.onDarkBorder,
    paddingHorizontal: spacing.lg, height: 46, marginTop: spacing.md,
  },
  searchText: { flex: 1, fontSize: 13.5, fontFamily: 'Figtree-SemiBold', color: colors.onDarkMuted },

  tabs: { gap: spacing.sm, paddingTop: spacing.lg, paddingRight: spacing.lg },
  // The switcher strip. This is the highest-consequence control on Home —
  // it decides which of four storefronts the customer is standing in — and
  // it was set in 12px, smaller than the product names underneath it. The
  // pills also grew: 10dp of vertical padding on a 14px label puts the
  // control comfortably over the 44dp thumb target, which matters because
  // these are tapped while walking.
  tab: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    paddingVertical: 10, paddingHorizontal: 16, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.onDarkBorder,
  },
  tabActive: { backgroundColor: colors.yellow, borderColor: colors.yellow },
  tabDisabled: { opacity: 0.55 },
  tabText: { fontSize: 14, fontFamily: 'Figtree-Bold', color: colors.onDarkMuted },
  tabTextActive: { color: colors.onAccent, fontFamily: 'Figtree-ExtraBold' },

  /* Banners */
  bannerRow: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.xl },
  banner: {
    width: 274, height: 112, borderRadius: radius.lg, overflow: 'hidden',
    padding: spacing.lg, justifyContent: 'center',
  },
  bannerImage: { resizeMode: 'cover' },
  bannerIcon: {
    width: 40, height: 40, borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm,
  },
  bannerTitle: { fontSize: 14.5, fontFamily: 'Figtree-ExtraBold', color: colors.onDark },
  bannerSub: { fontSize: 11.5, fontFamily: 'Figtree-SemiBold', color: colors.onDarkMuted, marginTop: 2 },

  /* Sections */
  sectionRow: {
    flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between',
    marginHorizontal: spacing.lg, marginTop: spacing.xxl, marginBottom: spacing.lg, gap: spacing.md,
  },
  sectionText: { flex: 1 },
  sectionTitle: { fontSize: fs(18, z), fontFamily: 'Figtree-ExtraBold', color: colors.ink, letterSpacing: -0.25 },
  sectionSub: { fontSize: fs(12.5, z), fontFamily: 'Figtree-SemiBold', color: colors.muted, marginTop: 2 },
  sectionAction: { color: colors.green900, fontFamily: 'Figtree-ExtraBold', fontSize: 12 },

  /* Category grid */
  grid: {
    flexDirection: 'row', flexWrap: 'wrap',
    paddingHorizontal: spacing.lg, gap: spacing.md,
  },
  // Width is set at the call site from the real screen width.
  catTile: { alignItems: 'center', gap: 7 },
  catArt: {
    width: '100%', aspectRatio: 1, borderRadius: radius.lg, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  catArtImage: { resizeMode: 'cover' },
  // 12, not 10.5. This label is the only text on the busiest grid in the app
  // and it was set smaller than the fine print on a product card — the tile
  // above it does most of the identifying, but "Oil, Ghee & Masala" and
  // "Dairy, Bread & Eggs" are not guessable from a drawing alone, which is
  // exactly when a shopper has to read the word.
  catLabel: {
    fontSize: fs(12, z), fontFamily: 'Figtree-Bold', color: colors.ink,
    textAlign: 'center', lineHeight: fs(16, z),
  },
  soonBadge: {
    position: 'absolute', bottom: 5,
    backgroundColor: 'rgba(8,11,9,0.76)', borderRadius: radius.sm,
    paddingHorizontal: 6, paddingVertical: 2,
  },
  soonText: { fontSize: 8.5, fontFamily: 'Figtree-ExtraBold', color: colors.onDarkMuted },

  /* Rails */
  rail: { gap: spacing.md, paddingHorizontal: spacing.lg },
  railSkeleton: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg },
  skeletonCard: { width: 156, gap: spacing.sm },

  /* Shop cards */
  shopCard: {
    width: 182, backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.line, overflow: 'hidden',
  },
  shopArt: {
    height: 86, padding: spacing.sm,
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between',
  },
  shopArtImage: { resizeMode: 'cover' },
  shopDot: { borderRadius: radius.sm, paddingHorizontal: 7, paddingVertical: 3 },
  shopDotOpen: { backgroundColor: colors.green900 },
  shopDotClosed: { backgroundColor: 'rgba(8,11,9,0.76)' },
  shopDotText: { fontSize: 9, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent },
  // On the dark "closed" pill the near-black onAccent would disappear.
  shopDotTextClosed: { color: colors.onDarkMuted },
  shopRating: {},
  shopBody: { padding: spacing.md, gap: 3 },
  shopName: { fontSize: 13.5, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  shopMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shopMeta: { flexShrink: 1, fontSize: 10.5, fontFamily: 'Figtree-SemiBold', color: colors.muted },
  shopDotSep: { fontSize: 10.5, fontFamily: 'Figtree-Regular', color: colors.faint },

  /* Fresh grid */
  freshGrid: {
    flexDirection: 'row', flexWrap: 'wrap',
    paddingHorizontal: spacing.lg, gap: spacing.md,
  },

  /* Empty */
  emptyCard: {
    marginHorizontal: spacing.lg, alignItems: 'center', gap: 6,
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.line, paddingVertical: spacing.xxl,
  },
  emptyTitle: { ...typo.h3, color: colors.ink, marginTop: spacing.sm },
  emptySub: { ...typo.small, color: colors.muted, textAlign: 'center', paddingHorizontal: spacing.xl },
  retryBtn: {
    marginTop: spacing.lg, backgroundColor: colors.green900,
    borderRadius: radius.md, paddingHorizontal: spacing.xl, paddingVertical: 10,
  },
  retryText: { fontSize: 13, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent },

  cartSpacer: { height: 8 },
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

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../lib/LanguageContext';
import { colors, radius, spacing, type as typo, shadow, money } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { Card, DarkStatusBar, EmptyState, LoadingView, VegMark } from '../../components/ui';
import { Toggle } from '../../components/merchantUi';
import {
  CATEGORIES, ProductCategory, VEG_LOCKED, categoryDef, pickerCategoriesFor, Vertical,
  isBookable, verticalForShopCategory,
} from '../../lib/catalog';

// Units a Kovvur kirana actually sells in. Free text would invite typos
// ("kg", "Kg", "kgs") that then show up inconsistently on the customer side.
const UNITS = ['kg', 'g', 'pc', 'litre', 'ml', 'pack', 'dozen', 'plate', 'bowl', 'glass', 'cup', 'tray'];

export default function MerchantProductEditScreen({ route, navigation }: any) {
  const { shopId, productId } = route.params ?? {};
  const isNew = !productId;
  const { t } = useLanguage();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [unit, setUnit] = useState('pc');
  // Minutes, as typed. Kept as a string like price and mrp are, so a
  // half-entered value does not become NaN on every keystroke.
  const [duration, setDuration] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [available, setAvailable] = useState(true);
  const [category, setCategory] = useState<ProductCategory | null>(null);
  const [isVeg, setIsVeg] = useState(true);
  // Which category chips to offer. A meat shop should not be scrolling past
  // "Atta, Rice & Dal" to reach "Mutton", so the picker is scoped to the
  // shop's own vertical.
  const [shopVertical, setShopVertical] = useState<Vertical>('grocery');
  // Falling back to 'grocery' when the shop row cannot be read would hand a
  // meat shop the grocery chips AND seed is_veg to true — a non-veg product
  // saved as veg, with nothing on screen saying anything went wrong.
  const [shopFailed, setShopFailed] = useState(false);
  // An edit whose product row has gone (deleted from another device, or a
  // stale id) used to render a blank form, and saving it issued an UPDATE
  // matching zero rows — which PostgREST reports as success, so the merchant
  // was told their edit saved when nothing was written.
  const [productMissing, setProductMissing] = useState(false);
  // The category the row arrived with. Kept separately from `category` so an
  // out-of-vertical value stays pinned to the chip row: keying the prepend on
  // the live selection made that chip vanish the moment anything else was
  // tapped, with no way back.
  const loadedCategory = useRef<ProductCategory | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: isNew ? t('mNewProduct') : t('mEditProduct') });
  }, [navigation, t, isNew]);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setShopFailed(false);
    setProductMissing(false);
    try {
      // The shop is fetched even when adding a brand new product: its vertical
      // is what decides which category chips this form shows at all.
      const [shopRes, productRes] = await Promise.all([
        supabase.from('shops').select('category').eq('id', shopId).maybeSingle(),
        isNew
          ? Promise.resolve({ data: null, error: null } as const)
          : supabase
              .from('products')
              .select('name, description, price, mrp, unit, image_url, is_available, category, is_veg, duration_minutes')
              .eq('id', productId)
              .maybeSingle(),
      ]);

      if (shopRes.error) console.error('[ProductEdit] shop load failed:', shopRes.error.message);
      if (shopRes.error || !shopRes.data) {
        setShopFailed(true);
        setLoading(false);
        return;
      }
      const raw = shopRes.data.category as string | undefined;
      const v: Vertical = verticalForShopCategory(raw);
      setShopVertical(v);

      const data = productRes.data as any;
      if (productRes.error) console.error('[ProductEdit] load failed:', productRes.error.message);
      // supabase-js resolves a failed fetch into { data: null, error } rather
      // than throwing, so a dead network and a genuinely deleted row arrive
      // looking identical. Telling a merchant on patchy 4G that their product
      // no longer exists — with no way to retry — is worse than the blank
      // form this replaced, so the error case gets the retryable state and
      // only a clean "no row" claims the product is gone.
      if (!isNew && productRes.error) {
        setShopFailed(true);
        setLoading(false);
        return;
      }
      if (!isNew && !data) {
        setProductMissing(true);
        setLoading(false);
        return;
      }
      if (data) {
        setName(data.name ?? '');
        setDescription(data.description ?? '');
        setPrice(String(data.price ?? ''));
        setMrp(data.mrp != null ? String(data.mrp) : '');
        setUnit(data.unit ?? 'pc');
        setDuration(data.duration_minutes != null ? String(data.duration_minutes) : '');
        setImageUrl(data.image_url ?? '');
        setAvailable(data.is_available ?? true);
        setCategory((data.category ?? null) as ProductCategory | null);
        loadedCategory.current = (data.category ?? null) as ProductCategory | null;
        setIsVeg(data.is_veg !== false);
      } else if (isNew) {
        // A meat shop's products are non-veg unless the owner says otherwise,
        // which saves a tap on nearly every item they will ever add.
        setIsVeg(v !== 'meat');
      }
      setLoading(false);
    } catch (e) {
      // supabase-js resolves fetch failures into { error } rather than
      // throwing, but anything that does throw here would otherwise leave
      // the spinner up forever with no way out.
      console.error('[ProductEdit] load threw:', e);
      setShopFailed(true);
      setLoading(false);
    }
  }, [isNew, productId, shopId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Offer the shop's own vertical, plus whatever this product is already
  // filed under — so a row categorised by hand in Supabase still shows its
  // current value selected instead of silently looking uncategorised.
  const categoryChoices = useMemo(() => {
    const list = pickerCategoriesFor(shopVertical);
    const pinned = loadedCategory.current;
    if (pinned && !list.includes(pinned)) return [pinned, ...list];
    return list;
  }, [shopVertical, loading]);

  // Null rather than 0 for an empty or nonsense entry: the column's check
  // constraint rejects 0, and "not stated" is a legitimate answer — the card
  // simply shows no duration rather than claiming the job takes no time.
  const durationValue = useMemo(() => {
    const n = Number.parseInt(duration.trim(), 10);
    return Number.isFinite(n) && n > 0 && n <= 1440 ? n : null;
  }, [duration]);

  const vegLocked = category != null && VEG_LOCKED[category] === true;
  const showVegControl = categoryDef(category)?.vertical === 'food';
  // Meat is always non-veg; everything else keeps whatever the row already
  // held. Forcing `true` whenever the control is hidden looked tidier but
  // rewrote is_veg on every unrelated save of an uncategorised product — a
  // silent data change to a column the merchant was never shown.
  const effectiveVeg = vegLocked ? false : isVeg;

  const priceValue = Number(price);
  const mrpValue = mrp.trim() ? Number(mrp) : null;
  const hasOffer = mrpValue != null && mrpValue > priceValue && priceValue > 0;
  const discount = hasOffer ? Math.round(((mrpValue! - priceValue) / mrpValue!) * 100) : 0;

  const save = async () => {
    if (!name.trim()) {
      Alert.alert(t('mSaveFailed'), t('mNameRequired'));
      return;
    }
    if (!Number.isFinite(priceValue) || priceValue <= 0) {
      Alert.alert(t('mSaveFailed'), t('mPriceRequired'));
      return;
    }
    if (mrpValue != null && (!Number.isFinite(mrpValue) || mrpValue <= priceValue)) {
      Alert.alert(t('mSaveFailed'), t('mMrpTooLow'));
      return;
    }

    setSaving(true);
    const payload = {
      shop_id: shopId,
      name: name.trim(),
      description: description.trim() || null,
      price: priceValue,
      mrp: mrpValue,
      unit,
      // A link rather than an upload: there is no storage bucket yet, and a
      // shop owner can paste a URL from wherever their product photos already
      // live. Blank means the app falls back to its generated artwork, which
      // is a designed state rather than a hole.
      image_url: imageUrl.trim() || null,
      is_available: available,
      category,
      is_veg: effectiveVeg,
      // Only ever written for a bookable category. Explicitly nulled
      // otherwise, so a product refiled from "Shoe care" to "Snacks" does not
      // keep a stale 30-minute duration that the card would then render as a
      // delivery promise.
      duration_minutes: isBookable(category) ? durationValue : null,
    };

    const { error } = isNew
      ? await supabase.from('products').insert(payload)
      : await supabase.from('products').update(payload).eq('id', productId);

    setSaving(false);

    if (error) {
      Alert.alert(t('mSaveFailed'), error.message);
      return;
    }
    navigation.goBack();
  };

  const remove = () => {
    Alert.alert(t('mDeleteConfirm'), t('mDeleteConfirmSub'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('mDelete'),
        style: 'destructive',
        onPress: async () => {
          setSaving(true);
          const { error } = await supabase.from('products').delete().eq('id', productId);
          setSaving(false);

          if (error) {
            // order_items keeps a foreign key to products, so anything that
            // has ever been ordered cannot be deleted without rewriting
            // order history. That is the right trade-off — point the owner
            // at the out-of-stock switch instead of failing cryptically.
            const isReferenced = error.code === '23503' || /foreign key/i.test(error.message);
            Alert.alert(
              isReferenced ? t('mDeleteBlocked') : t('mSaveFailed'),
              isReferenced ? t('mDeleteBlockedSub') : error.message
            );
            return;
          }
          navigation.goBack();
        },
      },
    ]);
  };

  if (loading) return <LoadingView />;

  if (productMissing) {
    return (
      <View style={s.flex}>
        <DarkStatusBar />
        <EmptyState
          icon="alert"
          title={t('mProductMissing')}
          subtitle={t('mProductMissingSub')}
          actionLabel={t('mBackToCatalogue')}
          onAction={() => navigation.goBack()}
        />
      </View>
    );
  }

  if (shopFailed) {
    return (
      <View style={s.flex}>
        <DarkStatusBar />
        <EmptyState
          icon="alert"
          title={t('mShopLoadFailed')}
          subtitle={t('mShopLoadFailedSub')}
          actionLabel={t('retry')}
          onAction={loadAll}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={s.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <DarkStatusBar />
      <ScrollView
        style={s.container}
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* -------- Basics -------- */}
        <Text style={s.label}>{t('mProductName')}</Text>
        <TextInput
          style={s.input}
          value={name}
          onChangeText={setName}
          placeholder={t('mProductNameHint')}
          placeholderTextColor={colors.faint}
        />

        <Text style={s.label}>{t('mProductDesc')}</Text>
        <TextInput
          style={s.input}
          value={description}
          onChangeText={setDescription}
          placeholder={t('mProductDescHint')}
          placeholderTextColor={colors.faint}
        />

        <Text style={s.label}>{t('mProductImage')}</Text>
        <TextInput
          style={s.input}
          value={imageUrl}
          onChangeText={setImageUrl}
          placeholder="https://…"
          placeholderTextColor={colors.faint}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <Text style={s.hint}>{t('mProductImageHint')}</Text>

        {/* -------- Pricing -------- */}
        <View style={s.priceRow}>
          <View style={s.priceCol}>
            <Text style={s.label}>{t('mSellingPrice')}</Text>
            <View style={s.moneyInput}>
              <Text style={s.rupeeSign}>₹</Text>
              <TextInput
                style={s.moneyField}
                value={price}
                onChangeText={(v) => setPrice(v.replace(/[^0-9.]/g, ''))}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.faint}
              />
            </View>
          </View>

          <View style={s.priceCol}>
            <Text style={s.label}>{t('mMrpLabel')}</Text>
            <View style={s.moneyInput}>
              <Text style={s.rupeeSign}>₹</Text>
              <TextInput
                style={s.moneyField}
                value={mrp}
                onChangeText={(v) => setMrp(v.replace(/[^0-9.]/g, ''))}
                keyboardType="decimal-pad"
                placeholder="—"
                placeholderTextColor={colors.faint}
              />
            </View>
          </View>
        </View>
        <Text style={s.hint}>{t('mMrpHint')}</Text>

        {/* -------- Unit -------- */}
        <Text style={s.label}>{t('mUnit')}</Text>
        <View style={s.unitRow}>
          {UNITS.map((u) => {
            const active = unit === u;
            return (
              <TouchableOpacity
                key={u}
                activeOpacity={0.8}
                style={[s.unitChip, active && s.unitChipActive]}
                onPress={() => setUnit(u)}
              >
                <Text style={[s.unitText, active && s.unitTextActive]}>{u}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* -------- Category -------- */}
        {/* This is what puts the product on a Home tile and inside the
            category browse screen. Left empty it still sells from the shop
            page, but nobody browsing "Chicken" will ever find it. */}
        <Text style={s.label}>{t('mCategory')}</Text>
        <View style={s.unitRow}>
          {categoryChoices.map((key) => {
            const def = CATEGORIES[key];
            const active = category === key;
            return (
              <TouchableOpacity
                key={key}
                activeOpacity={0.8}
                style={[s.catChip, active && s.catChipActive]}
                onPress={() => setCategory(active ? null : key)}
              >
                <Icon
                  name={def.icon}
                  size={16}
                  color={active ? colors.onAccent : colors.muted}
                />
                <Text style={[s.unitText, active && s.unitTextActive]}>{t(def.labelKey)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={s.hint}>
          {category ? t('mCategoryHint') : `${t('mUncategorised')} · ${t('mCategoryHint')}`}
        </Text>

        {/* -------- How long the job takes (services only) --------
            Sits under the category rather than beside the price because it
            only exists once a service category is chosen, and a field that
            appears and disappears next to the money is unsettling to a shop
            owner mid-edit. */}
        {isBookable(category) ? (
          <>
            <Text style={s.label}>{t('mDuration')}</Text>
            <TextInput
              style={s.input}
              value={duration}
              onChangeText={setDuration}
              keyboardType="number-pad"
              placeholder={t('mDurationPlaceholder')}
              placeholderTextColor={colors.faint}
            />
            <Text style={s.hint}>{t('mDurationHint')}</Text>
          </>
        ) : null}

        {/* -------- Veg / non-veg -------- */}
        {showVegControl ? (
          <>
            <Text style={s.label}>{t('mFoodType')}</Text>
            <View style={s.unitRow}>
              {[true, false].map((veg) => {
                const active = isVeg === veg;
                return (
                  <TouchableOpacity
                    key={String(veg)}
                    activeOpacity={0.8}
                    style={[s.catChip, active && s.vegChipActive]}
                    onPress={() => setIsVeg(veg)}
                  >
                    <VegMark veg={veg} size={13} />
                    <Text style={[s.unitText, active && s.vegTextActive]}>
                      {veg ? t('filterVeg') : t('filterNonVeg')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={s.hint}>{t('mFoodTypeHint')}</Text>
          </>
        ) : null}

        {/* -------- Availability -------- */}
        <Card style={s.availCard}>
          <View style={s.availText}>
            <Text style={s.availTitle}>{t('mAvailability')}</Text>
            <Text style={s.availSub}>{t('mAvailabilitySub')}</Text>
          </View>
          <Toggle value={available} onValueChange={setAvailable} />
        </Card>

        {/* -------- Live preview -------- */}
        {/* Shows the exact row the customer app renders, so pricing and
            offer changes can be judged before they go live. */}
        <Text style={s.previewLabel}>{t('mPreview')}</Text>
        <Card style={[s.preview, !available && s.previewMuted]}>
          <View style={s.previewThumb}>
            <Icon name={categoryDef(category)?.icon ?? 'box'} size={23} color={colors.green900} />
          </View>
          <View style={s.previewInfo}>
            <View style={s.previewNameRow}>
              {categoryDef(category)?.vertical === 'meat' ||
              categoryDef(category)?.vertical === 'food' ? (
                <VegMark veg={effectiveVeg} size={12} />
              ) : null}
              <Text style={s.previewName} numberOfLines={1}>
                {name.trim() || t('mProductNameHint')}
              </Text>
            </View>
            {description.trim() ? (
              <Text style={s.previewDesc} numberOfLines={1}>{description.trim()}</Text>
            ) : null}
            <View style={s.previewPriceRow}>
              <Text style={s.previewPrice}>{money(priceValue || 0)}</Text>
              {hasOffer ? (
                <>
                  <Text style={s.previewMrp}>{money(mrpValue!)}</Text>
                  <View style={s.previewBadge}>
                    <Text style={s.previewBadgeText}>{discount}% {t('mOff')}</Text>
                  </View>
                </>
              ) : null}
              <Text style={s.previewUnit}>/ {unit}</Text>
            </View>
          </View>
          {available ? (
            <View style={s.previewAdd}>
              <Text style={s.previewAddText}>{t('add')}</Text>
            </View>
          ) : (
            <Text style={s.previewOut}>{t('mOutOfStock')}</Text>
          )}
        </Card>

        {!isNew ? (
          <TouchableOpacity style={s.deleteLink} onPress={remove} disabled={saving}>
            <Icon name="trash" size={18} color={colors.danger} />
            <Text style={s.deleteText}>{t('mDeleteProduct')}</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>

      <View style={s.bar}>
        <TouchableOpacity
          activeOpacity={0.85}
          style={[s.saveBtn, saving && s.busy]}
          disabled={saving}
          onPress={save}
        >
          <Icon name="check" size={20} color={colors.onAccent} />
          <Text style={s.saveText}>{t('mSaveProduct')}</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1 },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xxxl },

  label: { ...typo.small, color: colors.body, fontFamily: 'Figtree-ExtraBold', marginTop: spacing.lg, marginBottom: spacing.sm },
  hint: { fontSize: 11.5, color: colors.muted, lineHeight: 16, marginTop: spacing.sm, fontFamily: 'Figtree-Medium' },
  input: {
    backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1.4, borderColor: colors.line,
    paddingHorizontal: spacing.lg, paddingVertical: 13,
    fontSize: 14.5, fontFamily: 'Figtree-Regular', color: colors.ink,
  },

  priceRow: { flexDirection: 'row', gap: spacing.md },
  priceCol: { flex: 1 },
  moneyInput: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1.4, borderColor: colors.line,
    paddingHorizontal: spacing.lg, paddingVertical: 13,
  },
  rupeeSign: { fontSize: 15, fontFamily: 'Figtree-ExtraBold', color: colors.muted },
  moneyField: { flex: 1, fontSize: 15, fontFamily: 'Figtree-Bold', color: colors.ink, padding: 0 },

  unitRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  unitChip: {
    paddingVertical: 9, paddingHorizontal: 15, borderRadius: radius.pill,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
  },
  unitChipActive: { backgroundColor: colors.green900, borderColor: colors.green900 },
  unitText: { fontSize: 12.5, fontFamily: 'Figtree-Bold', color: colors.body },
  unitTextActive: { color: colors.onAccent },
  // Same pill as a unit chip, but carrying an icon alongside the label.
  catChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingVertical: 9, paddingHorizontal: 13, borderRadius: radius.pill,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
  },
  catChipActive: { backgroundColor: colors.green900, borderColor: colors.green900 },
  // Outlined, not filled: the green veg mark all but disappears against a
  // solid green900 chip (about 1.45:1), so selecting "Veg" looked like the
  // mark had failed to render.
  vegChipActive: { backgroundColor: colors.surfaceAlt, borderColor: colors.green900, borderWidth: 1.8 },
  vegTextActive: { color: colors.ink, fontFamily: 'Figtree-ExtraBold' },

  availCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xl },
  availText: { flex: 1 },
  availTitle: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  availSub: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },

  previewLabel: {
    ...typo.tiny, color: colors.muted, marginTop: spacing.xxl, marginBottom: spacing.md,
  },
  preview: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  previewMuted: { backgroundColor: colors.surfaceAlt },
  previewThumb: {
    width: 46, height: 46, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  previewInfo: { flex: 1 },
  previewNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  previewName: { flexShrink: 1, fontSize: 14, fontFamily: 'Figtree-Bold', color: colors.ink },
  previewDesc: { ...typo.small, color: colors.muted, marginTop: 2, fontFamily: 'Figtree-Medium' },
  previewPriceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5, flexWrap: 'wrap' },
  previewPrice: { fontSize: 14, fontFamily: 'Figtree-ExtraBold', color: colors.ink },
  previewMrp: { fontSize: 12, fontFamily: 'Figtree-SemiBold', color: colors.faint, textDecorationLine: 'line-through' },
  previewBadge: { backgroundColor: colors.green100, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  previewBadgeText: { fontSize: 10, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  previewUnit: { fontSize: 11.5, fontFamily: 'Figtree-SemiBold', color: colors.muted },
  previewAdd: {
    borderWidth: 1.4, borderColor: colors.green900, borderRadius: radius.sm,
    paddingHorizontal: 14, paddingVertical: 7,
  },
  previewAddText: { fontSize: 12.5, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },
  previewOut: { fontSize: 11.5, fontFamily: 'Figtree-ExtraBold', color: colors.danger },

  deleteLink: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    marginTop: spacing.xxl, paddingVertical: spacing.md,
  },
  deleteText: { fontSize: 13, fontFamily: 'Figtree-ExtraBold', color: colors.danger },

  bar: {
    backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line,
    paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 26, ...shadow.bar,
  },
  saveBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: colors.yellow, borderRadius: radius.md, paddingVertical: 15,
  },
  saveText: { fontSize: 15, fontFamily: 'Figtree-ExtraBold', color: colors.onAccent },
  busy: { opacity: 0.5 },
});

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { useToast } from '../../components/Toast';
import { colors, radius, spacing, type as typo } from '../../lib/theme';
import { Icon } from '../../components/Icon';
import { Button, Card, EmptyState, Pill, ScreenHeader, SkeletonList } from '../../components/ui';
import { Address } from '../../lib/types';

export default function AddressListScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { customerId } = useAuth();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // A failed load used to render the "No addresses yet — Add address" empty
  // state, which is a lie with a call to action attached: the customer taps
  // it, retypes an address they already have, and now owns a duplicate.
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    if (!customerId) {
      setAddresses([]);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from('addresses')
      .select('id, customer_id, label, full_address, landmark, is_default, lat, lng, geo_accuracy_m, geo_source')
      // Default first, so the address most orders will use is always the one
      // at the top of the list rather than wherever it happened to be created.
      .eq('customer_id', customerId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[Addresses] load failed:', error.message);
      setFailed(true);
    } else {
      setFailed(false);
      setAddresses((data ?? []) as Address[]);
    }
    setLoading(false);
  }, [customerId]);

  // Refetch on focus so returning from the editor shows the change without a
  // manual pull-to-refresh.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const makeDefault = async (address: Address) => {
    if (address.is_default || !customerId) return;

    // Promote first, demote second. The other order — clear every default,
    // then set this one — leaves the customer with NO default if the second
    // write fails, and checkout answers a missing default by inserting a
    // brand new address row on every single order from then on. Doing it this
    // way can at worst leave two defaults for a moment, and the checkout
    // lookup already takes the most recent of those.
    const promote = await supabase
      .from('addresses')
      .update({ is_default: true })
      .eq('id', address.id);
    if (promote.error) {
      console.error('[Addresses] promote failed:', promote.error.message);
      toast(t('addressSaveFailed'), 'error');
      return;
    }

    const demote = await supabase
      .from('addresses')
      .update({ is_default: false })
      .eq('customer_id', customerId)
      .neq('id', address.id);
    if (demote.error) {
      // The chosen address IS the default now, which is what was asked for.
      // Log the leftover rather than telling the customer it failed.
      console.error('[Addresses] demote failed:', demote.error.message);
    }

    toast(t('addressSaved'), 'success');
    load();
  };

  const confirmDelete = (address: Address) => {
    Alert.alert(t('deleteAddressTitle'), t('deleteAddressSub'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('remove'),
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('addresses').delete().eq('id', address.id);
          if (error) {
            // orders.address_id references addresses, so an address used by a
            // past order cannot be deleted. Say that plainly instead of
            // showing a raw foreign-key error.
            console.error('[Addresses] delete failed:', error.message);
            toast(t('addressDeleteFailed'), 'error');
            return;
          }

          // Deleting the DEFAULT address used to leave the customer with none
          // at all, even though other addresses remained. Home then said "Add
          // an address" over a full address book, and checkout — finding no
          // default — inserted a brand new row on every order. Hand the flag
          // to the next most recent address instead.
          if (address.is_default && customerId) {
            const heir = addresses.find((a) => a.id !== address.id);
            if (heir) {
              const { error: promoteError } = await supabase
                .from('addresses')
                .update({ is_default: true })
                .eq('id', heir.id);
              if (promoteError) {
                // The delete DID happen, so this is not a failed deletion —
                // but the customer is now left with no default, which is the
                // state that makes checkout create a duplicate address on
                // every order. Say so, rather than reporting a clean success
                // and letting them find out weeks later.
                console.error('[Addresses] heir promotion failed:', promoteError.message);
                toast(t('addressNoDefault'), 'error');
                load();
                return;
              }
            }
          }

          toast(t('addressDeleted'), 'info');
          load();
        },
      },
    ]);
  };

  return (
    <View style={s.container}>
      <ScreenHeader
        title={t('menuAddresses')}
        subtitle={t('addressesEyebrow')}
        onBack={() => navigation.goBack()}
      />

      {loading ? (
        <SkeletonList rows={3} />
      ) : (
        <FlatList
          data={addresses}
          keyExtractor={(item) => item.id}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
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
                onAction={load}
              />
            ) : (
              <EmptyState
                icon="pin"
                title={t('noAddresses')}
                subtitle={t('noAddressesSub')}
                actionLabel={t('addAddress')}
                onAction={() => navigation.navigate('AddressEdit', {})}
              />
            )
          }
          renderItem={({ item }) => (
            <Card style={s.card}>
              <View style={s.cardTop}>
                <View style={s.pinWrap}>
                  <Icon name="pin" size={19} color={colors.green900} />
                </View>
                <View style={s.cardText}>
                  <View style={s.labelRow}>
                    <Text style={s.label} numberOfLines={1}>
                      {item.label?.trim() || t('labelOther')}
                    </Text>
                    {item.is_default ? <Pill label={t('defaultBadge')} tone="success" /> : null}
                    {/* Whether an address carries a GPS pin is the difference
                        between a rider finding the door and phoning from the
                        end of the lane, so it is worth saying on the row. */}
                    {item.lat != null && item.lng != null ? (
                      <View style={s.pinBadge}>
                        <Icon name="locate" size={12} color={colors.green900} />
                        <Text style={s.pinBadgeText}>{t('addressPinned')}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={s.address}>{item.full_address}</Text>
                  {item.landmark ? <Text style={s.landmark}>{item.landmark}</Text> : null}
                </View>
              </View>

              <View style={s.actions}>
                {!item.is_default ? (
                  <TouchableOpacity style={s.action} onPress={() => makeDefault(item)}>
                    <Icon name="check" size={16} color={colors.green900} />
                    <Text style={s.actionText}>{t('makeDefault')}</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  style={s.action}
                  onPress={() => navigation.navigate('AddressEdit', { address: item })}
                >
                  <Icon name="edit" size={16} color={colors.green900} />
                  <Text style={s.actionText}>{t('edit')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.action} onPress={() => confirmDelete(item)}>
                  <Icon name="trash" size={16} color={colors.danger} />
                  <Text style={[s.actionText, s.actionDanger]}>{t('remove')}</Text>
                </TouchableOpacity>
              </View>
            </Card>
          )}
        />
      )}

      {addresses.length > 0 ? (
        <View style={s.footer}>
          <Button
            label={t('addAddress')}
            variant="primary"
            icon="plus"
            onPress={() => navigation.navigate('AddressEdit', {})}
          />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },

  card: { gap: spacing.md },
  cardTop: { flexDirection: 'row', gap: spacing.md },
  pinWrap: {
    width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.green100,
    alignItems: 'center', justifyContent: 'center',
  },
  cardText: { flex: 1, gap: 3 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { ...typo.h3, color: colors.ink, flexShrink: 1 },
  address: { ...typo.body, color: colors.body, lineHeight: 19 },
  landmark: { ...typo.small, color: colors.muted, fontFamily: 'Figtree-Medium' },

  pinBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: colors.green100, borderRadius: radius.sm,
    paddingHorizontal: 6, paddingVertical: 3,
  },
  pinBadgeText: { fontSize: 9.5, fontFamily: 'Figtree-ExtraBold', color: colors.green900 },

  // The three actions were 17dp-tall text rows with no padding — legible, but
  // barely hittable, and one of them deletes an address. The padding IS the
  // touch target here; a hitSlop cannot be used because the three sit side by
  // side and slop wide enough to matter would overlap Remove onto Edit.
  // flexWrap so the three actions drop to a second line rather than pushing
  // "Remove" outside the card at a large accessibility font scale — the
  // padding that makes them hittable also took away the slack they used to
  // have on a 320dp screen.
  actions: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap',
    borderTopWidth: 1, borderTopColor: colors.line,
    paddingTop: spacing.xs, marginHorizontal: -spacing.sm,
  },
  action: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    minHeight: 42, paddingHorizontal: spacing.sm, paddingVertical: spacing.md - 1,
  },
  actionText: { fontSize: 11.5, fontFamily: 'Figtree-Bold', color: colors.green900 },
  actionDanger: { color: colors.danger },

  footer: {
    padding: spacing.lg,
    // 26 to match every other bottom bar in the app: clears the iOS home
    // indicator and the Android gesture bar, which would otherwise swallow
    // taps on the primary action.
    paddingBottom: 26,
    backgroundColor: colors.surface,
    borderTopWidth: 1, borderTopColor: colors.line,
  },
});

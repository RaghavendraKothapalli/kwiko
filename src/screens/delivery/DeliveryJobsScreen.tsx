import React, { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, Linking,
  RefreshControl, Alert, StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDelivery, DeliveryJob } from '../../lib/DeliveryContext';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage, TranslationKey } from '../../lib/LanguageContext';
import { directionsUrl } from '../../lib/location';

import {
  colors, radius, spacing, fonts, icon as iconSize, layout,
  money, type as typo, slopTo,
} from '../../lib/theme';
import { Button, Card, EmptyState, LoadingView, Divider } from '../../components/ui';
import { Toggle } from '../../components/merchantUi';
import { Icon } from '../../components/Icon';
import { useToast } from '../../components/Toast';

// The delivery partner's working screen.
//
// It answers one question at a time, and which question depends entirely on
// where the partner is in their shift:
//
//   offline      "Do you want to work?" — nothing else is on screen, because
//                nothing else is actionable.
//   online, idle "Here is what is going." — the open queue.
//   on a job     "Here is where you are going next." — the queue disappears
//                completely. A partner holding somebody's dinner does not
//                need a list of other people's dinners.
//
// Everything is sized for one-handed use with a helmet on: the primary action
// is a full-width button at the bottom of the card, the phone and directions
// are 44dp targets, and the cash figure is the largest number on the screen
// because getting it wrong costs the partner their own money.

export default function DeliveryJobsScreen({ navigation }: any) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const insets = useSafeAreaInsets();
  const { fullName } = useAuth();
  const {
    online, settingOnline, currentJob, available, loading, failed,
    locationProblem, refresh, goOnline, goOffline, acceptJob,
    markPickedUp, markDelivered,
  } = useDelivery();

  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const onPullRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const toggleOnline = async (next: boolean) => {
    if (!next) {
      await goOffline();
      return;
    }
    const result = await goOnline();
    if (!result.ok && result.reason !== 'error') {
      // Going online still succeeded — the location problem only bites once
      // there is a job in hand, and telling somebody their shift did not
      // start because of a permission dialog would be wrong.
      toast(t('dLocationSub'), 'info');
    }
  };

  const take = async (job: DeliveryJob) => {
    setBusy(true);
    const failure = await acceptJob(job.id);
    setBusy(false);
    if (failure) toast(t(failure as TranslationKey), 'error');
  };

  const pickUp = async () => {
    setBusy(true);
    const failure = await markPickedUp();
    setBusy(false);
    if (failure) toast(t(failure as TranslationKey), 'error');
  };

  // Confirmed rather than one-tap: this is the irreversible one. It closes
  // the order, releases the partner's location, and asserts that the cash in
  // their pocket is correct — the trigger in 010 will not let it be undone.
  const deliver = () => {
    Alert.alert(t('dConfirmDelivered'), t('dConfirmDeliveredSub'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('dMarkDelivered'),
        style: 'default',
        onPress: async () => {
          setBusy(true);
          const failure = await markDelivered();
          setBusy(false);
          if (failure) toast(t(failure as TranslationKey), 'error');
          else toast(t('statusDelivered'), 'success');
        },
      },
    ]);
  };

  return (
    <View style={s.flex}>
      <StatusBar barStyle="light-content" />

      <View style={[s.header, { paddingTop: insets.top + spacing.md }]}>
        <View style={s.headerRow}>
          <View style={s.headerText}>
            <Text style={s.eyebrow}>{t('dGreeting')}</Text>
            <Text style={s.name} numberOfLines={1}>
              {fullName || t('appName')}
            </Text>
          </View>

          <View style={s.onlineBox}>
            <Text style={[s.onlineLabel, online && s.onlineLabelOn]}>
              {online ? t('dOnline') : t('dOffline')}
            </Text>
            <Toggle value={online} onValueChange={toggleOnline} disabled={settingOnline} />
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[s.body, { paddingBottom: layout.tabBarSpace + spacing.lg }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onPullRefresh} tintColor={colors.green900} />
        }
      >
        {loading ? (
          <LoadingView />
        ) : failed ? (
          <EmptyState
            icon="alert"
            title={t('loadFailed')}
            subtitle={t('retry')}
            actionLabel={t('retry')}
            onAction={refresh}
          />
        ) : !online && !currentJob ? (
          <EmptyState icon="power" title={t('dOffline')} subtitle={t('dGoOnlineHint')} />
        ) : currentJob ? (
          <>
            {locationProblem ? (
              <LocationNotice
                problem={locationProblem}
                onFix={() => Linking.openSettings()}
              />
            ) : (
              <View style={s.liveRow}>
                <View style={s.liveDot} />
                <Text style={s.liveText}>{t('dSharingLive')}</Text>
              </View>
            )}

            <Text style={s.sectionTitle}>{t('dCurrentJob')}</Text>
            <JobCard job={currentJob} active />

            <Button
              label={currentJob.status === 'ready_for_pickup' ? t('dMarkPickedUp') : t('dMarkDelivered')}
              onPress={currentJob.status === 'ready_for_pickup' ? pickUp : deliver}
              loading={busy}
              disabled={busy}
              style={s.primaryAction}
            />
          </>
        ) : (
          <>
            <Text style={s.hint}>{t('dOnlineHint')}</Text>
            <Text style={s.sectionTitle}>{t('dAvailableJobs')}</Text>

            {available.length === 0 ? (
              <EmptyState icon="box" title={t('dNoJobs')} subtitle={t('dNoJobsSub')} />
            ) : (
              available.map((job) => (
                <View key={job.id} style={s.queueItem}>
                  <JobCard job={job} />
                  <Button
                    label={t('dTakeJob')}
                    variant="dark"
                    onPress={() => take(job)}
                    disabled={busy}
                  />
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------------------

function JobCard({ job, active = false }: { job: DeliveryJob; active?: boolean }) {
  const { t } = useLanguage();

  const itemCount = job.items.reduce((sum, line) => sum + (line.quantity ?? 0), 0);
  // What the customer physically hands over: the order total plus whatever
  // they tipped. The two live in separate columns precisely so commission is
  // never charged on the gratuity (see 005_tracking.sql), but at the door
  // they are one number and the partner needs that number, not the split.
  const cash = job.total_amount + job.tip_amount;
  const earns = (job.delivery_payout || job.delivery_fee) + job.tip_amount;

  const openDirections = (lat: number | null, lng: number | null) => {
    if (lat == null || lng == null) return;
    Linking.openURL(directionsUrl(lat, lng)).catch(() => {});
  };

  const callCustomer = () => {
    const phone = job.customer?.phone;
    if (phone) Linking.openURL(`tel:${phone}`).catch(() => {});
  };

  return (
    <Card style={s.job}>
      {/* Pickup */}
      <View style={s.leg}>
        <View style={s.legIcon}>
          <Icon name="shops" size={iconSize.sm} color={colors.green900} />
        </View>
        <View style={s.legBody}>
          <Text style={s.legLabel}>{t('dPickupFrom')}</Text>
          <Text style={s.legTitle} numberOfLines={1}>{job.shop?.name ?? '—'}</Text>
          {job.shop?.address ? (
            <Text style={s.legSub} numberOfLines={2}>{job.shop.address}</Text>
          ) : null}
        </View>
        {job.shop?.lat != null && job.shop?.lng != null ? (
          <TouchableOpacity
            style={s.legAction}
            onPress={() => openDirections(job.shop!.lat, job.shop!.lng)}
            hitSlop={slopTo(38)}
            accessibilityLabel={t('dToShop')}
          >
            <Icon name="navigate" size={iconSize.sm} color={colors.green900} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={s.legLine} />

      {/* Drop */}
      <View style={s.leg}>
        <View style={[s.legIcon, s.legIconDrop]}>
          <Icon name="pin" size={iconSize.sm} color={colors.yellow} />
        </View>
        <View style={s.legBody}>
          <Text style={s.legLabel}>{t('dDropAt')}</Text>
          <Text style={s.legTitle} numberOfLines={1}>
            {/* The customer's name only appears once the job is taken. A queue
                card is a decision about distance and money, and putting
                somebody's name on an offer nobody has accepted hands their
                details to every partner in town who scrolled past. */}
            {active ? (job.customer?.full_name || t('dDropAt')) : (job.address?.full_address ?? '—')}
          </Text>
          {active ? (
            <Text style={s.legSub} numberOfLines={2}>{job.address?.full_address ?? '—'}</Text>
          ) : null}
          {active && job.address?.landmark ? (
            <Text style={s.legSub} numberOfLines={1}>{job.address.landmark}</Text>
          ) : null}
        </View>
        <View style={s.legActions}>
          {active && job.customer?.phone ? (
            <TouchableOpacity
              style={s.legAction}
              onPress={callCustomer}
              hitSlop={slopTo(38)}
              accessibilityLabel={t('dCallCustomer')}
            >
              <Icon name="phone" size={iconSize.sm} color={colors.green900} />
            </TouchableOpacity>
          ) : null}
          {job.address?.lat != null && job.address?.lng != null ? (
            <TouchableOpacity
              style={s.legAction}
              onPress={() => openDirections(job.address!.lat, job.address!.lng)}
              hitSlop={slopTo(38)}
              accessibilityLabel={t('dToCustomer')}
            >
              <Icon name="navigate" size={iconSize.sm} color={colors.green900} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {job.notes && active ? (
        <View style={s.notes}>
          <Icon name="info" size={iconSize.xs} color={colors.info} />
          <Text style={s.notesText}>{job.notes}</Text>
        </View>
      ) : null}

      <Divider style={s.divider} />

      <View style={s.moneyRow}>
        <View style={s.moneyCell}>
          <Text style={s.moneyLabel}>{t('dCollectCash')}</Text>
          <Text style={s.moneyBig}>{money(cash)}</Text>
        </View>
        <View style={s.moneyDivider} />
        <View style={s.moneyCell}>
          <Text style={s.moneyLabel}>{t('dYouEarn')}</Text>
          <Text style={s.moneyEarn}>{money(earns)}</Text>
        </View>
        <View style={s.moneyDivider} />
        <View style={s.moneyCell}>
          <Text style={s.moneyLabel}>{t('dItemCount')}</Text>
          <Text style={s.moneyCount}>{itemCount}</Text>
        </View>
      </View>
    </Card>
  );
}

function LocationNotice({
  problem, onFix,
}: {
  problem: 'denied' | 'blocked' | 'disabled' | 'error';
  onFix: () => void;
}) {
  const { t } = useLanguage();
  return (
    <Card style={s.locNotice}>
      <View style={s.locHead}>
        <Icon name="locate" size={iconSize.sm} color={colors.warn} />
        <Text style={s.locTitle}>{t('dLocationTitle')}</Text>
      </View>
      <Text style={s.locBody}>
        {problem === 'blocked' ? t('dLocationBlocked') : t('dLocationSub')}
      </Text>
      <Button label={t('dLocationEnable')} variant="outline" onPress={onFix} />
    </Card>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },

  header: {
    backgroundColor: colors.headerBg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.goldLine,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerText: { flex: 1 },
  eyebrow: { ...typo.tiny, color: colors.onDarkMuted },
  name: { ...typo.h2, color: colors.onDark, marginTop: 2 },

  onlineBox: { alignItems: 'center', gap: 6 },
  onlineLabel: { ...typo.tiny, color: colors.onDarkMuted },
  onlineLabelOn: { color: colors.goldSoft },

  body: { padding: spacing.lg, gap: spacing.md },

  liveRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.savings },
  liveText: { ...typo.small, color: colors.savings },

  hint: { ...typo.small, color: colors.muted, lineHeight: 19 },
  sectionTitle: { ...typo.h2, color: colors.ink, marginTop: spacing.xs },

  queueItem: { gap: spacing.md, marginBottom: spacing.lg },

  job: { gap: spacing.md },

  leg: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  legIcon: {
    width: 36, height: 36, borderRadius: radius.sm,
    backgroundColor: colors.green100, alignItems: 'center', justifyContent: 'center',
  },
  legIconDrop: { backgroundColor: colors.scarceBg },
  legBody: { flex: 1, gap: 2 },
  legLabel: { ...typo.tiny, color: colors.faint },
  legTitle: { ...typo.bodyStrong, color: colors.ink },
  legSub: { ...typo.small, color: colors.muted, lineHeight: 18, fontFamily: fonts.medium },
  legActions: { flexDirection: 'row', gap: spacing.sm },
  legAction: {
    width: 38, height: 38, borderRadius: radius.sm,
    borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
  },
  // The thread between the two stops, so the card reads as one journey
  // rather than as two unrelated addresses.
  legLine: {
    width: 2, height: 14, backgroundColor: colors.track,
    marginLeft: 17, borderRadius: 1,
  },

  notes: {
    flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start',
    backgroundColor: colors.infoBg, borderRadius: radius.sm, padding: spacing.md,
  },
  notesText: { flex: 1, ...typo.small, color: colors.info, lineHeight: 18 },

  divider: { marginVertical: 0 },

  moneyRow: { flexDirection: 'row', alignItems: 'center' },
  moneyCell: { flex: 1, alignItems: 'center', gap: 3 },
  moneyDivider: { width: 1, height: 30, backgroundColor: colors.line },
  moneyLabel: { ...typo.tiny, color: colors.faint, textAlign: 'center' },
  // The biggest number on the screen. A partner who collects the wrong amount
  // makes up the difference out of their own pocket.
  moneyBig: { fontSize: 20, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.3 },
  moneyEarn: { fontSize: 17, fontFamily: fonts.extrabold, color: colors.savings, letterSpacing: -0.2 },
  moneyCount: { fontSize: 17, fontFamily: fonts.extrabold, color: colors.body },

  primaryAction: { marginTop: spacing.sm },

  locNotice: { gap: spacing.md },
  locHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  locTitle: { ...typo.h3, color: colors.ink },
  locBody: { ...typo.small, color: colors.body, lineHeight: 19 },
});

import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { AppState } from 'react-native';
import { supabase } from './supabase';
import { useAuth } from './AuthContext';
import { startBroadcast, stopBroadcast, BroadcastStart } from './tracking';
import { setOrderStatus } from './orderActions';

// The delivery partner's working state: are they online, what are they
// carrying, and what else is going.
//
// THE ONE RULE THIS FILE EXISTS TO ENFORCE
// A partner carries at most one order at a time. Not because the database
// could not express two, but because a person on a scooter with two bags of
// somebody else's dinner is how both of them arrive cold. `currentJob` is
// therefore singular everywhere, and the available queue is hidden while one
// is in progress — there is nothing to decide until the current one is done.
//
// LOCATION FOLLOWS THE JOB, NOT THE TOGGLE
// Broadcasting starts when a job is in hand and stops when it is finished.
// Being online is a statement about willingness to work, not consent to be
// tracked all evening; a partner sitting online outside a shop waiting for
// an order is not being followed. See tracking.ts.

const PRODUCT_LINES = 'quantity, product_name_snapshot';

// One shape for both queues, so a job card renders the same whether it is
// being offered or already accepted.
const JOB_SELECT = `
  id, status, total_amount, tip_amount, delivery_fee, delivery_payout,
  created_at, picked_up_at, assigned_at, notes, rider_id,
  shops ( id, name, address, lat, lng ),
  addresses ( full_address, landmark, lat, lng ),
  customers ( full_name, phone ),
  order_items ( ${PRODUCT_LINES} )
`;

export interface DeliveryJob {
  id: string;
  status: string;
  total_amount: number;
  tip_amount: number;
  delivery_fee: number;
  delivery_payout: number;
  created_at: string;
  picked_up_at: string | null;
  assigned_at: string | null;
  notes: string | null;
  rider_id: string | null;
  shop: { id: string; name: string; address: string | null; lat: number | null; lng: number | null } | null;
  address: { full_address: string; landmark: string | null; lat: number | null; lng: number | null } | null;
  customer: { full_name: string | null; phone: string } | null;
  items: { quantity: number; product_name_snapshot: string }[];
}

const one = <T,>(rel: T | T[] | null | undefined): T | null =>
  Array.isArray(rel) ? (rel[0] ?? null) : (rel ?? null);

function toJob(row: any): DeliveryJob {
  return {
    id: row.id,
    status: row.status,
    total_amount: Number(row.total_amount ?? 0),
    tip_amount: Number(row.tip_amount ?? 0),
    delivery_fee: Number(row.delivery_fee ?? 0),
    delivery_payout: Number(row.delivery_payout ?? 0),
    created_at: row.created_at,
    picked_up_at: row.picked_up_at ?? null,
    assigned_at: row.assigned_at ?? null,
    notes: row.notes ?? null,
    rider_id: row.rider_id ?? null,
    shop: one(row.shops),
    address: one(row.addresses),
    customer: one(row.customers),
    items: Array.isArray(row.order_items) ? row.order_items : [],
  };
}

interface DeliveryContextValue {
  riderId: string | null;
  online: boolean;
  settingOnline: boolean;
  currentJob: DeliveryJob | null;
  available: DeliveryJob[];
  loading: boolean;
  failed: boolean;
  /** Set when location could not be started, so the UI can explain which. */
  locationProblem: 'denied' | 'blocked' | 'disabled' | 'error' | null;

  refresh: () => Promise<void>;
  goOnline: () => Promise<BroadcastStart>;
  goOffline: () => Promise<void>;
  acceptJob: (orderId: string) => Promise<string | null>;
  markPickedUp: () => Promise<string | null>;
  markDelivered: () => Promise<string | null>;
}

const DeliveryContext = createContext<DeliveryContextValue | undefined>(undefined);

export function DeliveryProvider({ children }: { children: React.ReactNode }) {
  const { riderId } = useAuth();

  const [online, setOnline] = useState(false);
  const [settingOnline, setSettingOnline] = useState(false);
  const [currentJob, setCurrentJob] = useState<DeliveryJob | null>(null);
  const [available, setAvailable] = useState<DeliveryJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [locationProblem, setLocationProblem] =
    useState<'denied' | 'blocked' | 'disabled' | 'error' | null>(null);

  // Guards a refresh against its own slower predecessor: two loads in flight
  // (a focus and a realtime nudge, say) can land out of order, and the older
  // one would otherwise overwrite the newer list.
  const runId = useRef(0);

  const refresh = useCallback(async () => {
    if (!riderId) {
      setCurrentJob(null);
      setAvailable([]);
      setLoading(false);
      return;
    }
    const run = ++runId.current;
    setFailed(false);

    // Mine first. If something is in hand, the open queue does not matter.
    const { data: mineRows, error: mineErr } = await supabase
      .from('orders')
      .select(JOB_SELECT)
      .eq('rider_id', riderId)
      .in('status', ['ready_for_pickup', 'picked_up'])
      .order('assigned_at', { ascending: true })
      .limit(1);

    if (run !== runId.current) return;

    if (mineErr) {
      console.error('[delivery] current job load failed:', mineErr.message);
      setFailed(true);
      setLoading(false);
      return;
    }

    const mine = (mineRows ?? []).map(toJob)[0] ?? null;
    setCurrentJob(mine);

    if (mine) {
      setAvailable([]);
      setLoading(false);
      return;
    }

    // The open queue. The policy in 010 narrows this to unassigned orders
    // sitting at ready_for_pickup, so this filter is belt and braces rather
    // than the security boundary — but an explicit filter also means the
    // client never renders a row it would then be refused on accepting.
    const { data: openRows, error: openErr } = await supabase
      .from('orders')
      .select(JOB_SELECT)
      .is('rider_id', null)
      .eq('status', 'ready_for_pickup')
      .order('created_at', { ascending: true })
      .limit(25);

    if (run !== runId.current) return;

    if (openErr) {
      console.error('[delivery] queue load failed:', openErr.message);
      setFailed(true);
    } else {
      setAvailable((openRows ?? []).map(toJob));
    }
    setLoading(false);
  }, [riderId]);

  // Seed `online` from the partner's own row rather than defaulting to false.
  // Somebody who was online when the app was killed is still, as far as they
  // are concerned, at work.
  useEffect(() => {
    let alive = true;
    if (!riderId) return;
    supabase
      .from('riders')
      .select('is_online')
      .eq('id', riderId)
      .maybeSingle()
      .then(({ data }) => {
        if (alive && data) setOnline(Boolean(data.is_online));
      });
    return () => {
      alive = false;
    };
  }, [riderId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Live nudges. The queue is the one screen in this app where being a few
  // seconds late genuinely costs something — two partners staring at the same
  // stale list both reach for the same job.
  useEffect(() => {
    if (!riderId || !online) return;
    const channel = supabase
      .channel(`delivery-${riderId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        refresh();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [riderId, online, refresh]);

  // A partner returning to the app mid-shift gets a fresh queue rather than
  // whatever was on screen when they pocketed the phone.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  // The location lifecycle, in one place, driven by whether there is a job.
  // Deriving it from state rather than firing it inside the accept and
  // deliver handlers means the two can never disagree — which is how a
  // partner ends up still broadcasting an hour after their last delivery.
  useEffect(() => {
    let cancelled = false;
    if (currentJob && riderId) {
      startBroadcast(riderId).then((result) => {
        if (cancelled) return;
        setLocationProblem(result.ok ? null : result.reason);
      });
    } else {
      stopBroadcast();
      setLocationProblem(null);
    }
    return () => {
      cancelled = true;
    };
  }, [currentJob?.id, riderId]);

  // And a hard stop on unmount, for the case where the partner is suspended
  // or signs out while carrying something.
  useEffect(() => () => {
    stopBroadcast();
  }, []);

  const goOnline = useCallback(async (): Promise<BroadcastStart> => {
    if (!riderId) return { ok: false, reason: 'error' };
    setSettingOnline(true);
    const { error } = await supabase
      .from('riders')
      .update({ is_online: true, last_seen_at: new Date().toISOString() })
      .eq('id', riderId);
    setSettingOnline(false);
    if (error) {
      console.error('[delivery] going online failed:', error.message);
      return { ok: false, reason: 'error' };
    }
    setOnline(true);
    await refresh();
    return { ok: true };
  }, [riderId, refresh]);

  const goOffline = useCallback(async () => {
    if (!riderId) return;
    setSettingOnline(true);
    const { error } = await supabase
      .from('riders')
      .update({ is_online: false, last_seen_at: new Date().toISOString() })
      .eq('id', riderId);
    setSettingOnline(false);
    if (error) {
      console.error('[delivery] going offline failed:', error.message);
      return;
    }
    setOnline(false);
    setAvailable([]);
    await stopBroadcast();
  }, [riderId]);

  /**
   * Take a job.
   *
   * The `.is('rider_id', null)` in the WHERE clause is the whole race
   * condition handled in one line: two partners tapping the same card at the
   * same instant both send this, and Postgres applies them in some order —
   * the first matches a null rider_id and wins, the second matches no rows at
   * all and is told so. Without it, the second write would simply overwrite
   * the first and two people would ride to the same shop.
   */
  const acceptJob = useCallback(
    async (orderId: string): Promise<string | null> => {
      if (!riderId) return 'dJobFailed';

      const { data, error } = await supabase
        .from('orders')
        .update({ rider_id: riderId })
        .eq('id', orderId)
        .is('rider_id', null)
        .eq('status', 'ready_for_pickup')
        .select('id');

      if (error) {
        console.error('[delivery] accept failed:', error.message);
        await refresh();
        return 'dJobFailed';
      }
      if (!data || data.length === 0) {
        await refresh();
        return 'dJobGone';
      }
      await refresh();
      return null;
    },
    [riderId, refresh]
  );

  // Both status moves go through setOrderStatus so the customer's tracking
  // stepper gets its history row — the same path the merchant screens use.
  // The database trigger stamps picked_up_at / delivered_at from its own
  // clock and refuses any move that is not the next legal one.
  const advance = useCallback(
    async (next: 'picked_up' | 'delivered'): Promise<string | null> => {
      if (!currentJob) return 'dJobFailed';
      const failure = await setOrderStatus(currentJob.id, next, 'rider');
      if (failure) {
        console.error('[delivery] status move failed:', failure);
        await refresh();
        return 'dJobFailed';
      }
      await refresh();
      return null;
    },
    [currentJob, refresh]
  );

  const markPickedUp = useCallback(() => advance('picked_up'), [advance]);
  const markDelivered = useCallback(() => advance('delivered'), [advance]);

  const value = useMemo<DeliveryContextValue>(
    () => ({
      riderId,
      online,
      settingOnline,
      currentJob,
      available,
      loading,
      failed,
      locationProblem,
      refresh,
      goOnline,
      goOffline,
      acceptJob,
      markPickedUp,
      markDelivered,
    }),
    [
      riderId, online, settingOnline, currentJob, available, loading, failed,
      locationProblem, refresh, goOnline, goOffline, acceptJob, markPickedUp, markDelivered,
    ]
  );

  return <DeliveryContext.Provider value={value}>{children}</DeliveryContext.Provider>;
}

export function useDelivery() {
  const ctx = useContext(DeliveryContext);
  if (!ctx) throw new Error('useDelivery must be used within DeliveryProvider');
  return ctx;
}

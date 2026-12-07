import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { registerForPushNotifications, deactivateCurrentDeviceToken } from './notifications';
import { TERMS_VERSION } from './legal';

// Who is using the app, according to the database rather than according to
// the app.
//
// WHAT REPLACED WHAT
//
// This file used to hold a customer id that `loginAs()` had written into
// memory after looking up a phone number nobody had verified. Anyone could
// type any number and become that customer; nothing was signed; auth.uid()
// was null on every request, which is why every row-level policy in the
// database had to allow everything. That version is gone.
//
// Now: Supabase Auth issues a real session after an OTP it generated is typed
// back correctly (delivered by supabase/functions/sms-hook via MSG91). Every
// request the app makes carries that session's JWT, and the policies in
// 010_auth_roles.sql compare it against the row being touched.
//
// THE ROLE IS NOT DECIDED HERE
//
// This is the part worth being careful about. There is no `setRole` in this
// file and there must never be one. The app asks `my_identity()` — a
// server-side function reading the verified phone out of the JWT — and does
// as it is told. A rebuilt APK that lies about being a merchant is still
// handed 'customer', because the lie is never consulted; and even if it
// skipped this file entirely and drew the merchant screens anyway, every
// query behind them would come back empty.
//
// WHY IT RE-ASKS ON FOREGROUND
//
// Approving somebody is a row change in the database, made while their phone
// is in their pocket. Nothing pushes that to the handset. Re-resolving the
// role every time the app comes back to the foreground is what turns "I
// approved them" into "they opened the app and they were a merchant" — with
// no logout, no reinstall, and no support call. It is also what makes a
// suspension take effect, which is the same mechanism pointed the other way.

export type Role = 'none' | 'customer' | 'merchant' | 'delivery';

interface Identity {
  role: Role;
  customerId: string | null;
  shopId: string | null;
  riderId: string | null;
  phone: string | null;
  fullName: string | null;
  /** 'merchant' | 'delivery' while an application is waiting on you. */
  pendingKind: 'merchant' | 'delivery' | null;
  /** 'pending' | 'approved' | 'suspended' for somebody in the riders table. */
  riderStatus: string | null;
  /** The terms version this person last accepted, for their current role. */
  acceptedTermsVersion: string | null;
}

const EMPTY: Identity = {
  role: 'none',
  customerId: null,
  shopId: null,
  riderId: null,
  phone: null,
  fullName: null,
  pendingKind: null,
  riderStatus: null,
  acceptedTermsVersion: null,
};

interface AuthContextValue extends Identity {
  session: Session | null;
  /** False until the stored session has been read and the role resolved once.
   *  The app shows its splash rather than guessing during this window. */
  ready: boolean;
  loading: boolean;
  /** True when this person has agreed to the CURRENT terms for their role. */
  termsCurrent: boolean;

  sendOtp: (phone10: string) => Promise<string | null>;
  verifyOtp: (phone10: string, code: string) => Promise<string | null>;
  acceptTerms: (role: Role, language: string) => Promise<boolean>;
  refreshIdentity: () => Promise<Identity>;
  updateProfile: (patch: { full_name?: string | null }) => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const toRole = (raw: unknown): Role =>
  raw === 'merchant' || raw === 'delivery' || raw === 'customer' ? raw : 'none';

// Which id the notification tables key this person's devices on. A merchant's
// push token belongs to their SHOP, not to them personally, because that is
// what every merchant table in this database already keys on — see the note
// in 006_notifications.sql.
function pushOwner(id: Identity): { type: 'customer' | 'merchant' | 'delivery'; id: string } | null {
  if (id.role === 'merchant' && id.shopId) return { type: 'merchant', id: id.shopId };
  if (id.role === 'delivery' && id.riderId) return { type: 'delivery', id: id.riderId };
  if (id.customerId) return { type: 'customer', id: id.customerId };
  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [identity, setIdentity] = useState<Identity>(EMPTY);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);

  // What this device's push token is currently registered against, so a role
  // change can retire the old registration rather than leaving a delivery
  // partner still receiving a shop's order alerts.
  const registeredAs = useRef<{ type: 'customer' | 'merchant' | 'delivery'; id: string } | null>(null);

  const refreshIdentity = useCallback(async (): Promise<Identity> => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData?.user) {
      setIdentity(EMPTY);
      return EMPTY;
    }

    const { data, error } = await supabase.rpc('my_identity');
    if (error || !data) {
      // A failed lookup is not a demotion. Leaving the last known identity in
      // place means a network blip on the way back from the background does
      // not bounce a merchant into the customer app mid-shift; the next
      // foreground tries again.
      console.error('[auth] identity lookup failed:', error?.message);
      return identity;
    }

    const row = data as Record<string, unknown>;
    const next: Identity = {
      role: toRole(row.role),
      customerId: (row.customer_id as string) ?? null,
      shopId: (row.shop_id as string) ?? null,
      riderId: (row.rider_id as string) ?? null,
      phone: (row.phone as string) ?? null,
      fullName: (row.full_name as string) ?? null,
      pendingKind:
        row.pending_kind === 'merchant' || row.pending_kind === 'delivery'
          ? row.pending_kind
          : null,
      riderStatus: (row.rider_status as string) ?? null,
      acceptedTermsVersion: (row.terms_version as string) ?? null,
    };
    setIdentity(next);

    // Register this device against whichever side of the app it now belongs
    // to. Fire-and-forget: a refused push permission is not a failed login.
    const owner = pushOwner(next);
    const prev = registeredAs.current;
    if (owner && (prev?.type !== owner.type || prev?.id !== owner.id)) {
      if (prev) deactivateCurrentDeviceToken(prev.type, prev.id);
      registeredAs.current = owner;
      registerForPushNotifications(owner.type, owner.id);
    }

    return next;
  }, [identity]);

  // Kept in a ref so the AppState listener below can call the newest version
  // without being torn down and re-registered every time identity changes —
  // re-subscribing on every render is how foreground events get missed.
  const refreshRef = useRef(refreshIdentity);
  refreshRef.current = refreshIdentity;

  // One subscription for the whole app's session lifecycle: the stored
  // session on cold start, a sign-in, a sign-out, and every background token
  // refresh all arrive here.
  useEffect(() => {
    let alive = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session ?? null);
      if (data.session) await refreshRef.current();
      if (alive) setReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next ?? null);
      if (event === 'SIGNED_OUT') {
        setIdentity(EMPTY);
        registeredAs.current = null;
        return;
      }
      if (next && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED')) {
        refreshRef.current();
      }
    });

    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // The approval mechanism, from the handset's side.
  useEffect(() => {
    const onChange = (state: AppStateStatus) => {
      if (state === 'active') refreshRef.current();
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, []);

  // --- Login ---------------------------------------------------------------
  // Both of these return null on success and a short message on failure, so
  // the login screen can put a sentence on the screen without a try/catch.

  const sendOtp = useCallback(async (phone10: string): Promise<string | null> => {
    const digits = phone10.replace(/[^0-9]/g, '');
    if (digits.length !== 10) return 'badPhone';
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({ phone: `+91${digits}` });
      if (error) {
        console.error('[auth] sendOtp failed:', error.message);
        // Supabase rate-limits OTP sends per number. Saying so is far more
        // useful than "something went wrong" to somebody who has tapped the
        // button four times because the first SMS was slow.
        if (/rate|limit|seconds/i.test(error.message)) return 'otpTooMany';
        return 'smsNotSetUp';
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const verifyOtp = useCallback(async (phone10: string, code: string): Promise<string | null> => {
    const digits = phone10.replace(/[^0-9]/g, '');
    setLoading(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        phone: `+91${digits}`,
        token: code.replace(/[^0-9]/g, ''),
        type: 'sms',
      });
      if (error) {
        console.error('[auth] verifyOtp failed:', error.message);
        if (/expired/i.test(error.message)) return 'otpExpired';
        return 'otpWrong';
      }
      // The session exists now, but the row the trigger creates for a brand
      // new user is written in the same instant. Resolving identity here —
      // rather than leaving it to the listener — means the screen that comes
      // next already knows which app to draw.
      await refreshRef.current();
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const acceptTerms = useCallback(
    async (role: Role, language: string): Promise<boolean> => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid || role === 'none') return false;

      const { error } = await supabase.from('terms_acceptances').upsert(
        {
          auth_user_id: uid,
          role,
          terms_version: TERMS_VERSION,
          language,
        },
        { onConflict: 'auth_user_id,role,terms_version', ignoreDuplicates: true }
      );
      if (error) {
        console.error('[auth] terms acceptance failed:', error.message);
        return false;
      }
      setIdentity((prev) => ({ ...prev, acceptedTermsVersion: TERMS_VERSION }));
      return true;
    },
    []
  );

  const updateProfile = useCallback(
    async (patch: { full_name?: string | null }) => {
      if (!identity.customerId) return false;
      const { error } = await supabase.from('customers').update(patch).eq('id', identity.customerId);
      if (error) {
        console.error('[auth] failed to update profile:', error.message);
        return false;
      }
      if ('full_name' in patch) {
        setIdentity((prev) => ({ ...prev, fullName: patch.full_name ?? null }));
      }
      return true;
    },
    [identity.customerId]
  );

  const logout = useCallback(async () => {
    // Retire this device's push token BEFORE the session goes: the delete
    // runs under that session's policies, and afterwards it would be refused.
    const owner = registeredAs.current;
    if (owner) await deactivateCurrentDeviceToken(owner.type, owner.id);
    registeredAs.current = null;
    await supabase.auth.signOut();
    setIdentity(EMPTY);
    setSession(null);
  }, []);

  const termsCurrent =
    identity.role !== 'none' && identity.acceptedTermsVersion === TERMS_VERSION;

  return (
    <AuthContext.Provider
      value={{
        ...identity,
        session,
        ready,
        loading,
        termsCurrent,
        sendOtp,
        verifyOtp,
        acceptTerms,
        refreshIdentity,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

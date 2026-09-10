import React, { createContext, useContext, useState, useCallback } from 'react';
import { supabase } from './supabase';
import { registerForPushNotifications, deactivateCurrentDeviceToken } from './notifications';

// Stands in for real phone-OTP auth until an SMS provider is connected.
// Real login (once wired) and the test "Skip login" button both funnel
// through loginAs(), which finds-or-creates a `customers` row for that
// phone number and holds the resulting id here — every screen that needs
// "who is ordering right now" reads it from this context instead of
// `supabase.auth.getUser()`, which only ever has a session once real OTP
// verification exists.
//
// Note: this is in-memory only, so it resets on a full app reload. Once
// real login ships, replace loginAs's "create if missing" behaviour with a
// lookup keyed to the verified Supabase Auth session instead.
interface AuthContextValue {
  customerId: string | null;
  phone: string | null;
  fullName: string | null;
  loading: boolean;
  loginAs: (phone: string) => Promise<string | null>;
  updateProfile: (patch: { full_name?: string | null }) => Promise<boolean>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [fullName, setFullName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loginAs = useCallback(async (rawPhone: string) => {
    const normalized = rawPhone.replace(/[^0-9]/g, '');
    if (normalized.length !== 10) return null;
    const fullPhone = `+91${normalized}`;

    setLoading(true);
    try {
      const { data: existing } = await supabase
        .from('customers')
        .select('id, full_name')
        .eq('phone', fullPhone)
        .maybeSingle();

      if (existing?.id) {
        setCustomerId(existing.id);
        setPhone(fullPhone);
        setFullName(existing.full_name ?? null);
        // Fire-and-forget: a login should never wait on push permission UI,
        // and a customer who dismisses that prompt is still logged in fine.
        registerForPushNotifications('customer', existing.id);
        return existing.id;
      }

      const { data: created, error } = await supabase
        .from('customers')
        .insert({ phone: fullPhone })
        .select('id, full_name')
        .single();

      if (error || !created) {
        console.error('[AuthContext] failed to create customer:', error?.message);
        return null;
      }

      setCustomerId(created.id);
      setPhone(fullPhone);
      setFullName(created.full_name ?? null);
      registerForPushNotifications('customer', created.id);
      return created.id;
    } finally {
      setLoading(false);
    }
  }, []);

  // Writes first, then mirrors into state — so a failed write leaves the UI
  // showing what is actually stored rather than an edit that never landed.
  const updateProfile = useCallback(
    async (patch: { full_name?: string | null }) => {
      if (!customerId) return false;
      const { error } = await supabase.from('customers').update(patch).eq('id', customerId);
      if (error) {
        console.error('[AuthContext] failed to update profile:', error.message);
        return false;
      }
      if ('full_name' in patch) setFullName(patch.full_name ?? null);
      return true;
    },
    [customerId]
  );

  const logout = useCallback(() => {
    // Read before clearing — deactivateCurrentDeviceToken needs to know WHO
    // this device's token currently belongs to in order to retire it; after
    // setCustomerId(null) that information is gone.
    if (customerId) deactivateCurrentDeviceToken('customer', customerId);
    setCustomerId(null);
    setPhone(null);
    setFullName(null);
  }, [customerId]);

  return (
    <AuthContext.Provider
      value={{ customerId, phone, fullName, loading, loginAs, updateProfile, logout }}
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

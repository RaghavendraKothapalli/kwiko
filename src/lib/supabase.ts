import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// Project settings → API → Project URL / anon public key.
//
// The anon key is PUBLIC BY DESIGN and ships inside the APK; anyone can read
// it out in about a minute. That is fine, and always was — what makes it safe
// is that every table's row-level policies are written against the signed-in
// person (supabase/010_auth_roles.sql), so this key on its own opens nothing.
// Before 010 that was not true, and this key was effectively a password to
// the whole database.
const SUPABASE_URL = 'https://cdjbxmnefmrvkhmtvgbq.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkamJ4bW5lZm1ydmtobXR2Z2JxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg0NDkxOTksImV4cCI6MjEwNDAyNTE5OX0.maXO00mYp8tU8Qe2O1f1iBbmBuOWCkJfvw5QJYgBbRg';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    // Without a storage adapter, supabase-js keeps the session in memory and
    // the customer is signed out every time the app is killed — which on a
    // budget Android handset behind a shop counter is several times a day.
    // React Native has no localStorage, so the adapter has to be handed in.
    storage: AsyncStorage,
    persistSession: true,

    // The access token lives an hour. This swaps it for a fresh one in the
    // background so a long session never dies mid-checkout.
    autoRefreshToken: true,

    // A browser-only concern: supabase-js otherwise looks for OAuth tokens in
    // window.location on startup, which does not exist here and costs a
    // pointless branch on every cold start.
    detectSessionInUrl: false,
  },
});

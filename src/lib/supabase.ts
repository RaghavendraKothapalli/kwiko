import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

// Fill these in once you create your free Supabase project at supabase.com
// Project Settings -> API -> Project URL / anon public key
const SUPABASE_URL = 'https://cdjbxmnefmrvkhmtvgbq.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkamJ4bW5lZm1ydmtobXR2Z2JxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg0NDkxOTksImV4cCI6MjEwNDAyNTE5OX0.maXO00mYp8tU8Qe2O1f1iBbmBuOWCkJfvw5QJYgBbRg';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

import { createClient } from '@supabase/supabase-js';

// Public values: the URL and publishable key are meant to ship in the browser.
// Row-level security in the database decides what each visitor may read or write.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://shajqoxregpwqnaycznm.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_bAZqVFf6orbqB4ZzVocF3A_C4FEKS5F';
export const SITE = import.meta.env.VITE_SITE_SLUG || 'beyond-destiny';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: `studio-auth-${SITE}` },
});

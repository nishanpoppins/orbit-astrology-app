/**
 * Optional Supabase sync. The app is fully functional in local/guest mode;
 * when VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY are set, this client is
 * used for auth + per-user rows guarded by RLS (see supabase/migrations).
 * The anon key is a public client key by design — never put the
 * service-role key in the client.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  url && anon && !url.includes('your-project') ? createClient(url, anon) : null;

export const syncMode = supabase ? 'supabase' : 'local';

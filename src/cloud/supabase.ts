import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { loadSave, mergeSaveData, persistSave, type SaveData } from '../state/save';

/**
 * Optional cloud save (Supabase). Local storage stays the source of truth
 * offline; the cloud row mirrors the same SaveData JSON per signed-in user.
 * The anon key below is publishable by design — row-level security on the
 * `saves` table is what protects each player's row.
 */
const FALLBACK_ANON_KEY = 'sb_publishable_AmkDzDpZh8K9fF-XPsc1iw_6kKHYvt5';

export const SUPABASE_URL: string =
  import.meta.env.VITE_SUPABASE_URL ?? 'https://hnttxtvyzhoshfzlzbcj.supabase.co';
export const SUPABASE_ANON_KEY: string =
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? FALLBACK_ANON_KEY;

export function isCloudConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!isCloudConfigured()) {
    throw new Error('cloud-not-configured');
  }
  client ??= createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}

export async function cloudGetUser(): Promise<User | null> {
  if (!isCloudConfigured()) {
    return null;
  }
  const { data } = await getSupabase().auth.getUser();
  return data.user;
}

export async function cloudSignUp(email: string, password: string) {
  return getSupabase().auth.signUp({ email, password });
}

export async function cloudSignIn(email: string, password: string) {
  return getSupabase().auth.signInWithPassword({ email, password });
}

export async function cloudSignOut(): Promise<void> {
  await getSupabase().auth.signOut();
}

interface CloudRow {
  user_id: string;
  data: SaveData;
  updated_at: string;
}

/** Fetch the cloud copy of the save; returns null data when the user has none yet. */
export async function cloudFetchSave(
  userId: string,
): Promise<{ data: SaveData | null; updatedAt: number }> {
  const { data, error } = await getSupabase()
    .from('saves')
    .select('data, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    return { data: null, updatedAt: 0 };
  }
  const row = data as unknown as CloudRow;
  const updatedAt = Date.parse(row.updated_at) || row.data.updatedAt || 0;
  return { data: { ...row.data, updatedAt }, updatedAt };
}

export async function cloudPushSave(userId: string, save: SaveData): Promise<void> {
  const { error } = await getSupabase()
    .from('saves')
    .upsert(
      { user_id: userId, data: save, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    );
  if (error) {
    throw error;
  }
}

/** Merge the cloud copy into the local save (persisting both sides), then push the merged result. */
export async function syncCloudSave(userId: string): Promise<SaveData> {
  const local = loadSave();
  const cloud = await cloudFetchSave(userId);
  const merged = cloud.data ? mergeSaveData(local, cloud.data) : local;
  persistSave(merged);
  await cloudPushSave(userId, loadSave());
  return loadSave();
}

/** Best-effort push used after gameplay events; silently skips when not signed in. */
export async function pushCurrentSaveIfSignedIn(): Promise<void> {
  try {
    if (!isCloudConfigured()) {
      return;
    }
    const user = await cloudGetUser();
    if (user) {
      await cloudPushSave(user.id, loadSave());
    }
  } catch {
    // Offline or signed out: the local save remains authoritative.
  }
}

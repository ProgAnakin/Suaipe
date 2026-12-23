// How long a discount code counts as valid in the staff area. Kept apart from the tab that edits it, so that
// session helpers (and their tests) do not pull in the Supabase client.
export const TTL_STORAGE_KEY = "wm_code_ttl_hours";

export function getCodeTtlMs(): number {
  try {
    const v = localStorage.getItem(TTL_STORAGE_KEY);
    const hours = v ? parseInt(v, 10) : 24;
    return (Number.isFinite(hours) ? hours : 24) * 3_600_000;
  } catch { return 24 * 3_600_000; }
}

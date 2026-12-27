import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllPages, type PageResult } from "@/lib/fetchAllPages";
import type { AuditLogEntry } from "./managerDashboardUtils";

/**
 * Loads the manager_audit_log into memory whenever the caller flips
 * `enabled` to true (typically when the History tab is opened). Returns
 * the rows + loading/error flags and a manual refetch.
 */
export const useAuditLog = (enabled: boolean) => {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      // all of it: the search, the totals and the CSV speak of the whole history
      const { rows, error: queryError } = await fetchAllPages<AuditLogEntry>((from, to) => supabase
        .from("manager_audit_log")
        .select("id, created_at, action, product_id, old_active, new_active, store_id, user_id, user_email")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to) as PromiseLike<PageResult<AuditLogEntry>>, { key: (e) => String(e.id) });
      if (queryError) setError(true);
      else setEntries(rows);
    } catch {
      setError(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (enabled) refetch();
  }, [enabled, refetch]);

  return { entries, loading, error, refetch };
};

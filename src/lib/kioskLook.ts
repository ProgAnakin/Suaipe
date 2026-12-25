import { createContext, useContext } from "react";

/**
 * Which look the kiosk wears. The redesign (docs/design/vitrine) ships switched off and is turned on store by store:
 * VITE_KIOSK_V2_STORES="milano,lisboa" ("all" = every store). On one device `localStorage.wb_ui` decides instead: "2" the
 * new look, "1" the old one — for trying it on a real iPad, or for backing out of it at the counter without a deployment.
 */
export function usesNewLook(
  storeId: string | null,
  enabledStores: unknown = import.meta.env.VITE_KIOSK_V2_STORES,
): boolean {
  try {
    const forced = localStorage.getItem("wb_ui");
    if (forced === "2") return true;
    if (forced === "1") return false;
  } catch { /* storage unavailable */ }
  const stores = typeof enabledStores === "string" ? enabledStores.split(",").map((s) => s.trim()).filter(Boolean) : [];
  return stores.includes("all") || (storeId !== null && stores.includes(storeId));
}

/** true inside the redesigned kiosk: shared pieces (the PIN overlay) dress accordingly. */
export const NewLookContext = createContext(false);
export const useNewLook = () => useContext(NewLookContext);

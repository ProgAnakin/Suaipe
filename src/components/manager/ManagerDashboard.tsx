import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Guides } from "@/components/consulente/Guides";
import { StaffShell } from "@/components/staff/StaffShell";
import { mayOpen, type Place } from "@/components/staff/places";
import { useLeave } from "@/components/staff/unsaved";
import { STORES, getStoredStoreId, getStoreById } from "@/data/stores";
import { useIdleLogout } from "@/hooks/useIdleLogout";
import { endStaffSession } from "@/lib/staffSession";
import { AuditLogTab } from "./AuditLogTab";
import { EmailTemplateTab } from "./EmailTemplateTab";
import { GuideEditorTab } from "./GuideEditorTab";
import { ProductsPage } from "./ProductsPage";
import { QuizCardsTab } from "./QuizCardsTab";
import type { StaffRole } from "./RoleGate";
import { RolesTab } from "./RolesTab";
import { SessionsTab } from "./SessionsTab";
import { TabErrorFallback } from "./TabErrorFallback";
import { useAuditLog } from "./useAuditLog";
import { useProductCatalog } from "./useProductCatalog";

/** The store this page shows. NOT the one the device's kiosk belongs to (wb_store_id, chosen behind the staff PIN): looking at another
 *  store from a shop's iPad used to file that shop's next leads under it. */
const VIEWED_STORE_KEY = "wb_manager_store";
const viewedStore = () => { try { return localStorage.getItem(VIEWED_STORE_KEY); } catch { return null; } };

const HERE: Place[] = ["products", "customers", "guides", "cards", "email", "staff", "history"];

interface ManagerDashboardProps {
  userRole: StaffRole;
  onLogout: () => void;
}

/** Everything of /manager: the place is in the address (?p=…), so Back and a reload stay where the work is. */
export const ManagerDashboard = ({ userRole, onLogout }: ManagerDashboardProps) => {
  const { role } = userRole;
  const locked = role === "consulente_responsabile";
  const [storeId, setStoreId] = useState<string>(
    () => (locked ? userRole.store_id : [viewedStore(), getStoredStoreId()].find((id) => id && getStoreById(id))) ?? STORES[0].id
  );
  const [params, setParams] = useSearchParams();
  const asked = HERE.find((p) => p === params.get("p") && mayOpen(role, p)) ?? "products";

  // Back and Forward change the address before anybody was asked: text not saved keeps its page until the answer.
  const [place, setPlace] = useState<Place>(asked);
  const { mayLeave, dialog } = useLeave();
  const leave = useRef(mayLeave);
  leave.current = mayLeave;
  useEffect(() => {
    if (asked === place) return;
    void leave.current().then((yes) => { if (yes) setPlace(asked); else setParams({ p: place }, { replace: true }); });
  }, [asked, place, setParams]);
  useEffect(() => { window.scrollTo(0, 0); }, [place]);

  const catalog = useProductCatalog(storeId);
  const auditLog = useAuditLog(place === "history");
  useIdleLogout(onLogout);
  const signOut = async () => { await endStaffSession(); onLogout(); };
  const chooseStore = (id: string) => {
    try { localStorage.setItem(VIEWED_STORE_KEY, id); } catch { /* storage blocked: chosen for this visit only */ }
    setStoreId(id);
  };

  const frame = (children: React.ReactNode) => <StaffShell role={role} storeId={locked ? storeId : null} place={place} onSignOut={signOut}>
    <ErrorBoundary resetKeys={[place, storeId]} fallback={(reset) => <TabErrorFallback onRetry={reset} />}>{children}</ErrorBoundary>
    {dialog}
  </StaffShell>;

  if (place === "guides" && locked) return <Guides frame={frame} />;
  return frame(
    place === "customers" ? <SessionsTab storeId={storeId} isGlobal={!locked} />
      : place === "guides" ? <GuideEditorTab />
      : place === "cards" ? <QuizCardsTab />
      : place === "email" ? <EmailTemplateTab />
      : place === "staff" ? <RolesTab />
      : place === "history" ? <AuditLogTab loading={auditLog.loading} error={auditLog.error} entries={auditLog.entries} catalogProducts={catalog.customProducts} onRefresh={auditLog.refetch} />
      : <ProductsPage storeId={storeId} locked={locked} onStore={chooseStore} catalog={catalog} />,
  );
};

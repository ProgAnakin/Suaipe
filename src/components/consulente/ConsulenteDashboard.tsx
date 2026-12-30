import { StaffShell } from "@/components/staff/StaffShell";
import { Guides } from "./Guides";

interface ConsulenteDashboardProps {
  onLogout: () => void;
  /** A manager or a store responsible keeps the way back to the other places. */
  role: string | null;
}

/** Read-only: managers write the guides in /manager. */
export const ConsulenteDashboard = ({ onLogout, role }: ConsulenteDashboardProps) => (
  <Guides frame={(list) => <StaffShell role={role} place="guides" onSignOut={onLogout}>{list}</StaffShell>} />
);

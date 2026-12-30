import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, LoaderCircle } from "lucide-react";
import low from "@/assets/kiosk/s-low.webp";
import top from "@/assets/kiosk/s-top.webp";
import { useViewportKeyboard } from "@/hooks/useViewportKeyboard";

// The staff areas before the sign-in: small on purpose, /reset-password carries it into the kiosk's own bundle.

/** Nothing to read yet: the wall, and a wheel that shows up only when the wait is worth mentioning. */
export const StaffLoading = () => (
  <div className="staff grid place-items-center">
    <p role="status" className="s-late s-sub flex items-center gap-2"><LoaderCircle className="s-spin" aria-hidden /> Loading…</p>
  </div>
);

interface StaffDoorProps {
  title: string;
  lead?: ReactNode;
  /** How far apart the two halves of the S stand, in %: open at the password, nearly closed at the code. */
  open?: number;
  /** Instead of the S (the square code of the second factor). */
  pane?: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** One frame for sign-in, code, second factor, new password, no access and no connection. */
export const StaffDoor = ({ title, lead, open = 11, pane, className = "", children }: StaffDoorProps) => {
  const navigate = useNavigate();
  useViewportKeyboard();
  return (
    <div className={`staff s-leaf s-door ${className}`}>
      <div className="s-pane">
        <button type="button" className="s-back" onClick={() => navigate("/")}><ChevronLeft aria-hidden /> Back to the kiosk</button>
        {pane ?? (
          <div className="s-halves" style={{ "--open": `${open}%` } as React.CSSProperties} aria-hidden>
            {[[top, -1], [low, 1]].map(([src, side]) => <img key={side} src={src as string} alt="" style={{ "--side": side } as React.CSSProperties} />)}
          </div>
        )}
      </div>
      <main className="s-paper">
        <div className="s-form">
          <h1 className="s-title">{title}</h1>
          {lead && <p className="s-lead">{lead}</p>}
          {children}
        </div>
      </main>
    </div>
  );
};

/** The sentence above the button of a form: read aloud when it appears. */
export const DoorError = ({ children }: { children: string }) => <p role="alert" className={children ? "s-help is-bad" : "sr-only"}>{children}</p>;

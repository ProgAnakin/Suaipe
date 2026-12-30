import { useEffect } from "react";
import { useAsk } from "./useAsk";

// Text that was typed and not saved is never lost in silence: whoever leads away from it asks first.

export const LEAVE = { title: "Leave without saving?", text: "What you typed will be lost.", yes: "Leave", no: "Stay", destroy: true };

let unsaved = false;

/** While `dirty`, leaving asks. */
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    unsaved = true;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => { unsaved = false; window.removeEventListener("beforeunload", warn); };
  }, [dirty]);
}

/** `if (await mayLeave()) …`; render `dialog` once. */
export function useLeave() {
  const { ask, dialog } = useAsk();
  const mayLeave = async () => {
    if (unsaved && !(await ask(LEAVE))) return false;
    unsaved = false;
    return true;
  };
  return { mayLeave, dialog };
}

/** The same for a sheet: closing it asks only when something in it was changed. */
export function useLeaveSheet(dirty: boolean, onClose: () => void) {
  const { ask, dialog } = useAsk();
  useUnsaved(dirty);
  return { close: async () => { if (!dirty || await ask(LEAVE)) onClose(); }, dialog };
}

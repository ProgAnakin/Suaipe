import { useCallback, useState } from "react";
import { Dialog, type Question } from "./Layer";

/** `if (!(await ask({ … }))) return;` — the dialog in place of window.confirm. Render `dialog` once. */
export function useAsk() {
  const [open, setOpen] = useState<(Question & { answer: (yes: boolean) => void }) | null>(null);
  const ask = useCallback((q: Question) => new Promise<boolean>((resolve) => setOpen({ ...q, answer: (yes) => { setOpen(null); resolve(yes); } })), []);
  return { ask, dialog: open && <Dialog {...open} onYes={() => open.answer(true)} onNo={() => open.answer(false)} /> };
}

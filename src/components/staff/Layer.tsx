import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";

// What floats over a staff page: sheet (work), dialog (a question), menu (a choice). One stack: Esc and Tab belong to the layer on top.

const stack: object[] = [];
const FOCUSABLE = 'button:not([disabled]),[href],input:not([disabled]):not([type="file"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Focus goes in, stays in, and returns to what opened the layer. */
function useLayer(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const me = {}, box = ref.current, before = document.activeElement as HTMLElement | null;
    stack.push(me);
    (box?.querySelector<HTMLElement>("[data-first]") ?? box)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (stack.at(-1) !== me || !box) return;
      if (e.key === "Escape") { e.preventDefault(); close.current(); return; }
      if (e.key !== "Tab") return;
      const all = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      const [first, last] = [all[0], all.at(-1)];
      if (!first || !last) return e.preventDefault();
      const at = document.activeElement;
      if (!box.contains(at) || at === (e.shiftKey ? first : last) || (e.shiftKey && at === box)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      stack.splice(stack.indexOf(me), 1);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}

const Portal = ({ children }: { children: ReactNode }) => createPortal(<div className="staff is-layer s-lock">{children}</div>, document.body);

interface SheetProps {
  title: string;
  onClose: () => void;
  /** The word on the left. "Done" (default) for what saves at once; "Cancel" when there is a button on the right. */
  close?: string;
  /** The button on the right. */
  action?: ReactNode;
  /** On a phone: as tall as its content instead of the whole screen. */
  short?: boolean;
  width?: number;
  children: ReactNode;
}

export const Sheet = ({ title, onClose, close, action, short, width, children }: SheetProps) => {
  const ref = useLayer(onClose), id = useId();
  const word = close ?? (action ? "Cancel" : "Done");
  const closer = <button type="button" className="s-btn is-quiet" onClick={onClose}>{word}</button>;
  return (
    <Portal>
      <div className="s-veil is-sheet" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className={`s-sheet ${short ? "is-short" : ""}`} style={width ? { "--w": `${width}px` } as React.CSSProperties : undefined}>
          <header>{action ? closer : <span />}<h2 id={id}>{title}</h2>{action ?? closer}</header>
          <div className="s-body">{children}</div>
        </div>
      </div>
    </Portal>
  );
};

export interface Question {
  title: string;
  text?: ReactNode;
  /** The word on the button that does it. */
  yes: string;
  /** "" = nothing to choose, one button */
  no?: string;
  /** Red: it deletes, or customers feel it at once. */
  destroy?: boolean;
}

interface DialogProps extends Question { onYes: () => void; onNo: () => void; busy?: string }

export const Dialog = ({ title, text, yes, no = "Cancel", destroy, onYes, onNo, busy }: DialogProps) => {
  const ref = useLayer(() => { if (!busy) onNo(); }), id = useId();
  return (
    <Portal>
      <div className="s-veil">
        <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby={id} aria-describedby={`${id}t`} tabIndex={-1} className="s-dialog">
          <h2 id={id} className="s-head">{title}</h2>
          <div id={`${id}t`} className="s-sub">{text}</div>
          <div className="s-actions">
            {no && <button type="button" data-first className="s-btn" onClick={onNo} disabled={!!busy}>{no}</button>}
            <button type="button" className={`s-btn ${destroy ? "is-destroy" : "is-main"}`} onClick={onYes} disabled={!!busy}>{busy ?? yes}</button>
          </div>
        </div>
      </div>
    </Portal>
  );
};

const CloseMenu = createContext<() => void>(() => {});

interface MenuProps {
  /** What the menu is about, for a screen reader. */
  label: string;
  /** The button that opens it: its content and class. */
  className?: string;
  word: ReactNode;
  align?: "start" | "end";
  children: ReactNode;
}

export const Menu = ({ label, className = "s-btn", word, align = "start", children }: MenuProps) => {
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button ref={button} type="button" className={className} aria-haspopup="menu" aria-expanded={open} aria-label={typeof word === "string" ? undefined : label} onClick={() => setOpen(true)}>{word}</button>
      {open && <MenuList anchor={button.current!} align={align} label={label} onClose={() => setOpen(false)}>{children}</MenuList>}
    </>
  );
};

const MenuList = ({ anchor, align, label, onClose, children }: { anchor: HTMLElement; align: "start" | "end"; label: string; onClose: () => void; children: ReactNode }) => {
  const ref = useLayer(onClose);
  // under its button, or above it when there is no room; never outside the screen
  useLayoutEffect(() => {
    const el = ref.current!, a = anchor.getBoundingClientRect(), { offsetWidth: w, scrollHeight: h } = el;
    const below = innerHeight - a.bottom - 20, above = a.top - 20, up = h > below && above > below;
    el.style.left = `${Math.max(12, Math.min(align === "end" ? a.right - w : a.left - 8, innerWidth - w - 12))}px`;
    el.style.maxHeight = `${up ? above : below}px`;
    if (up) el.style.bottom = `${innerHeight - a.top + 6}px`; else el.style.top = `${a.bottom + 6}px`;
  }, [ref, anchor, align]);
  const move = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = [...ref.current!.querySelectorAll<HTMLElement>("button:not([disabled])")], at = all.indexOf(document.activeElement as HTMLElement);
    all[(at + (e.key === "ArrowDown" ? 1 : at < 0 ? 0 : -1) + all.length) % all.length]?.focus();
  };
  return (
    <Portal>
      <div className="fixed inset-0 z-50" onMouseDown={onClose} />
      <div ref={ref} role="menu" aria-label={label} tabIndex={-1} className="s-menu" onKeyDown={move}>
        <CloseMenu.Provider value={onClose}>{children}</CloseMenu.Provider>
      </div>
    </Portal>
  );
};

interface MenuItemProps { onSelect: () => void; children: ReactNode; /** true/false: one of several choices, ticked or not */ on?: boolean; hint?: ReactNode; danger?: boolean; disabled?: boolean }

export const MenuItem = ({ onSelect, children, on, hint, danger, disabled }: MenuItemProps) => {
  const close = useContext(CloseMenu);
  return (
    <button type="button" role={on === undefined ? "menuitem" : "menuitemradio"} aria-checked={on} disabled={disabled} className={danger ? "is-danger" : undefined} onClick={() => { close(); onSelect(); }}>
      <span><span className={on ? "s-strong" : undefined}>{children}</span>{hint && <span className="s-cap">{hint}</span>}</span>
      {on && <Check aria-hidden />}
    </button>
  );
};

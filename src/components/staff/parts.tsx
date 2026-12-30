import { useEffect, useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Check as Tick, ChevronDown, CircleAlert, Package, Search as Glass } from "lucide-react";
import mark from "@/assets/suaipe-mark.webp";
import { hasPhoto, isCutOut, kioskPhoto } from "@/lib/productPhoto";

// The parts every staff page is made of (src/staff.css, docs/design/staff/README.md). They hold no data.

/** Saves at once. While it does, it takes no touch. */
export const Switch = ({ on, onChange, label, disabled }: { on: boolean; onChange: () => void; label: string; disabled?: boolean }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className="s-switch" onClick={onChange} />
);

export const Check = ({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) => (
  <button type="button" role="checkbox" aria-checked={on} aria-label={label} className="s-check" onClick={onChange}><i><Tick aria-hidden /></i></button>
);

interface SegProps<T extends string | number> { label: string; value: T | null; onChange: (value: T) => void; options: ReadonlyArray<{ value: T; word: ReactNode; label?: string; dot?: boolean }>; disabled?: boolean; className?: string }

/** One of two to five. */
export const Seg = <T extends string | number>({ label, value, onChange, options, disabled, className = "" }: SegProps<T>) => (
  <div className={`s-seg ${className}`} role="group" aria-label={label}>
    {options.map((o) => (
      <button key={o.value} type="button" aria-pressed={o.value === value} aria-label={o.label} disabled={disabled} onClick={() => onChange(o.value)}>{o.word}{o.dot && <i className="s-dot" />}</button>
    ))}
  </div>
);

interface FieldProps { label: ReactNode; help?: ReactNode; error?: string | null; children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode }

/** Label above, the help or the error below. */
export const Field = ({ label, help, error, children }: FieldProps) => {
  const id = useId(), note = error || help;
  return (
    <div className="s-field">
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-describedby": note ? `${id}h` : undefined, "aria-invalid": error ? true : undefined })}
      {note && <p id={`${id}h`} role={error ? "alert" : undefined} className={`s-help ${error ? "is-bad" : ""}`}>{note}</p>}
    </div>
  );
};

export const Input = ({ className = "", ...p }: InputHTMLAttributes<HTMLInputElement>) => <input type="text" {...p} className={`s-in ${className}`} />;

/** Grows with its text (`field-sizing` where Safari has it, the measured height elsewhere). */
export const Area = ({ className = "", ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || CSS.supports("field-sizing", "content")) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [p.value]);
  return <textarea rows={1} {...p} ref={ref} className={`s-in ${className}`} />;
};

/** The list of the system, in the clothes of a field. */
export const Pick = ({ children, className = "", ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <div className={`s-pick ${className}`}><select {...p} className="s-in">{children}</select><ChevronDown aria-hidden /></div>
);

export const Search = ({ value, onChange, placeholder, label = placeholder }: { value: string; onChange: (value: string) => void; placeholder: string; label?: string }) => (
  <div className="s-search"><Glass aria-hidden /><input type="search" className="s-in" placeholder={placeholder} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} /></div>
);

/** Something is wrong, and stays wrong until a person acts. */
export const Warn = ({ title, children, action, wait }: { title: ReactNode; children?: ReactNode; action?: ReactNode; wait?: boolean }) => (
  <div role={wait ? "status" : "alert"} className={`s-warn ${wait ? "is-wait" : ""}`}>
    <CircleAlert aria-hidden /><div><p className="s-strong">{title}</p>{children && <p className="s-sub">{children}</p>}</div>{action}
  </div>
);

/** A place with nothing in it says why, and what to do. */
export const None = ({ title, children, action, art }: { title: string; children?: ReactNode; action?: ReactNode; art?: boolean }) => (
  <div className="s-none">{art && <img src={mark} alt="" />}<p className="s-head">{title}</p>{children && <p className="s-sub">{children}</p>}{action}</div>
);

export const Bones = ({ rows = 6, label = "Loading" }: { rows?: number; label?: string }) => (
  <div className="s-group" role="status" aria-label={label}>
    {Array.from({ length: rows }, (_, i) => <div key={i} className="s-row"><span className="s-main"><span className="s-bone" style={{ width: `${34 + (i * 17) % 28}%` }} /></span><span className="s-bone" style={{ width: 72 }} /></div>)}
  </div>
);

export const Pic = ({ src, className = "" }: { src: string | null | undefined; className?: string }) => {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  const image = src ?? "";
  if (broken || !hasPhoto({ name: "", image, tags: [] })) return <span className={`s-pic ${className}`} aria-hidden><Package /></span>;
  return <img src={kioskPhoto(image)} alt="" className={`s-pic ${isCutOut(image) ? "" : "is-photo"} ${className}`} loading="lazy" onError={() => setBroken(true)} />;
};

/** The arrow on the left always means one step back. */
export { ChevronLeft as Left, ChevronRight as Right } from "lucide-react";

interface ChoicesProps<T extends string> { label: string; value: T | null; onChange: (value: T) => void; options: ReadonlyArray<{ value: T; word: ReactNode; hint?: ReactNode }>; hideLabel?: boolean }

/** One of a few that need a sentence each. */
export const Choices = <T extends string>({ label, value, onChange, options, hideLabel }: ChoicesProps<T>) => (
  <div className="s-field" role="radiogroup" aria-label={label}>
    {!hideLabel && <span className="s-label">{label}</span>}
    <div className="s-choices">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          <span className="s-main"><span>{o.word}</span>{o.hint && <span className="s-sub">{o.hint}</span>}</span><Tick aria-hidden />
        </button>
      ))}
    </div>
  </div>
);

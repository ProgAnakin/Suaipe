interface CodeInputProps { value: string; onChange: (digits: string) => void; onEnter: () => void; bad?: boolean; autoFocus?: boolean }

/** Six drawn boxes over ONE real field, so that pasting and the keyboard's own suggestion work. */
export const CodeInput = ({ value, onChange, onEnter, bad, autoFocus }: CodeInputProps) => (
  <div className="s-code">
    <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="6-digit code" aria-invalid={bad || undefined} autoFocus={autoFocus}
      value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => e.key === "Enter" && onEnter()} />
    <div aria-hidden>
      {[0, 1, 2, -1, 3, 4, 5].map((i) => i < 0 ? <span key={i} /> : <i key={i} className={i === Math.min(value.length, 5) ? "is-now" : ""}>{value[i] ?? ""}</i>)}
    </div>
  </div>
);

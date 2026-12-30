import { useId, useState, type InputHTMLAttributes } from "react";

export const PasswordField = ({ label, ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) => {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="s-field">
      <label htmlFor={id}>{label}</label>
      <div className="s-secret">
        <input id={id} type={shown ? "text" : "password"} className="s-in" {...input} />
        <button type="button" onClick={() => setShown((v) => !v)} aria-pressed={shown} aria-label={shown ? "Hide the password" : "Show the password"}>{shown ? "Hide" : "Show"}</button>
      </div>
    </div>
  );
};

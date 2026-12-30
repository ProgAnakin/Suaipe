import { useNavigate } from "react-router-dom";

/** The places of the staff area. /stats has an address of its own; the others are /manager?p=… */
export type Place = "products" | "customers" | "stats" | "guides" | "cards" | "email" | "staff" | "history";

/** Behind "More": the four that are opened now and then. */
export const RARE: Array<{ id: Place; word: string; hint: string }> = [
  { id: "cards", word: "Quiz questions", hint: "What the kiosk asks" },
  { id: "email", word: "E-mail", hint: "What customers receive" },
  { id: "staff", word: "Staff", hint: "Who may work here" },
  { id: "history", word: "History", hint: "Who changed what" },
];

/** A store responsible has no part in what belongs to every store. */
export const mayOpen = (role: string | null, place: Place) => role === "manager" || !["cards", "email", "staff"].includes(place);

export function useGoTo() {
  const navigate = useNavigate();
  return (place: Place) => navigate(place === "stats" ? "/stats" : `/manager?p=${place}`);
}

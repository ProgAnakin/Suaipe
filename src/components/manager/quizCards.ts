import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { MAX_ACTIVE_QUIZ_CARDS, type QuizCard } from "@/data/quiz-cards";
import { STORES } from "@/data/stores";
import { supabase } from "@/integrations/supabase/client";
import { usesNewLook } from "@/lib/kioskLook";

/** The questions belong to every store: as soon as one of them wears the new look, that is the one shown. */
export const newLook = () => STORES.some((s) => usesNewLook(s.id));

/** A category is a tag of the matching: lower case, no spaces. */
export function tagToSlug(tag: string): string {
  return tag.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

export async function logCard(action: string, cardId: number | null, cardTag: string, newActive?: boolean) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("manager_audit_log").insert({
    user_id: user.id,
    user_email: user.email ?? null,
    product_id: `quiz_card:${cardId ?? cardTag}`,
    action,
    new_active: newActive ?? null,
  });
}

/** An UPDATE or DELETE the database did not apply (no permission, session over, card gone) comes back WITHOUT an error: only the rows tell. */
const applied = async (q: PromiseLike<{ data: unknown[] | null; error: unknown }>) => {
  const { data, error } = await q;
  return !error && !!data?.length;
};
const write = (id: number, values: { active?: boolean; sort_order?: number }) =>
  applied(supabase.from("quiz_cards").update({ ...values, updated_at: new Date().toISOString() }).eq("id", id).select("id"));

/** The questions of the quiz and every act on the list; what one question says is written by QuizCardSheet. */
export function useQuizCards() {
  const [cards, setCards] = useState<QuizCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** the card that is being switched */
  const [busyId, setBusyId] = useState<number | null>(null);
  const [working, setWorking] = useState(false);
  const activeCount = cards.filter((c) => c.active).length;

  const refetch = useCallback(async () => {
    const { data, error } = await supabase
      .from("quiz_cards")
      .select("id, emoji, image_url, tag, sort_order, active, text_it, text_en, text_pt, text_es, text_fr")
      .order("sort_order", { ascending: true });
    setLoadError(error?.message ?? null);
    if (!error) setCards((data ?? []) as QuizCard[]);
    setLoading(false);
  }, []);
  useEffect(() => { void refetch(); }, [refetch]);

  const notSaved = () => {
    toast.error("Not saved. Check the connection and try again.");
    void refetch(); // show what the kiosks really have
  };

  const toggle = async (card: QuizCard) => {
    // Putting a 9th in is blocked; taking one out is always allowed.
    if (!card.active && activeCount >= MAX_ACTIVE_QUIZ_CARDS) {
      toast.error(`The quiz has room for ${MAX_ACTIVE_QUIZ_CARDS} questions. Take one out first.`);
      return;
    }
    setBusyId(card.id);
    const ok = await write(card.id, { active: !card.active });
    setBusyId(null);
    if (!ok) return notSaved();
    void logCard("quiz_card_toggle", card.id, card.tag, !card.active);
    setCards((prev) => prev.map((c) => c.id === card.id ? { ...c, active: !c.active } : c));
  };

  const reorder = async (reordered: QuizCard[]) => {
    const next = reordered.map((c, i) => ({ ...c, sort_order: i + 1 }));
    setCards(next);
    const saved = await Promise.all(next.map((c) => write(c.id, { sort_order: c.sort_order })));
    if (saved.includes(false)) return notSaved();
    void logCard("quiz_card_reorder", null, "batch");
  };

  /** true = done */
  const toggleMany = async (selected: Set<number>, target: boolean) => {
    if (target && activeCount + cards.filter((c) => selected.has(c.id) && !c.active).length > MAX_ACTIVE_QUIZ_CARDS) {
      toast.error(`That would make more than ${MAX_ACTIVE_QUIZ_CARDS} questions. Take some out first, or select fewer.`);
      return false;
    }
    setWorking(true);
    const saved = await Promise.all([...selected].map((id) => write(id, { active: target })));
    setWorking(false);
    if (saved.includes(false)) { notSaved(); return false; }
    setCards((prev) => prev.map((c) => selected.has(c.id) ? { ...c, active: target } : c));
    const n = selected.size === 1 ? "1 question" : `${selected.size} questions`;
    toast.success(target ? `${n} put in the quiz.` : `${n} taken out of the quiz.`);
    return true;
  };

  return { cards, activeCount, loading, loadError, busyId, working, refetch, toggle, reorder, toggleMany };
}

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Sheet } from "@/components/staff/Layer";
import { Area, Field, Input, Pick } from "@/components/staff/parts";
import { useAsk } from "@/components/staff/useAsk";
import { useLeaveSheet } from "@/components/staff/unsaved";
import { AVAILABLE_TAGS } from "@/data/products";
import { MAX_ACTIVE_QUIZ_CARDS, type QuizCard } from "@/data/quiz-cards";
import { supabase } from "@/integrations/supabase/client";
import { resizeImagePng } from "@/lib/imageProcessing";
import { CardFigure } from "./CardFigure";
import { logCard, newLook, tagToSlug } from "./quizCards";

// Recommended source size for card images — square, transparent PNG. We resize to this on upload, so larger uploads are fine.
const CARD_IMAGE_PX = 600;

const LANGS = [
  { key: "text_it", word: "Italian", lang: "it" },
  { key: "text_en", word: "English", lang: "en" },
  { key: "text_pt", word: "Portuguese", lang: "pt" },
  { key: "text_es", word: "Spanish", lang: "es" },
  { key: "text_fr", word: "French", lang: "fr" },
] as const;
type TextKey = typeof LANGS[number]["key"];

type Where = "emoji" | "tag" | "text_it" | "picture" | "form";

interface QuizCardSheetProps {
  /** null = a new one */
  card: QuizCard | null;
  cards: QuizCard[];
  onClose: () => void;
  /** something was written: read the list again, then close */
  onDone: () => Promise<void>;
}

/** One question: the card as customers see it, beside its five languages. */
export const QuizCardSheet = ({ card, cards, onClose, onDone }: QuizCardSheetProps) => {
  const [start] = useState(() => ({
    emoji: card?.emoji ?? "❓", image_url: card?.image_url ?? "", tag: card?.tag ?? "",
    text_it: card?.text_it ?? "", text_en: card?.text_en ?? "", text_pt: card?.text_pt ?? "", text_es: card?.text_es ?? "", text_fr: card?.text_fr ?? "",
  }));
  const [form, setForm] = useState(start);
  const [shown, setShown] = useState<TextKey>("text_it");
  const tags = [...new Set([...AVAILABLE_TAGS, ...cards.map((c) => c.tag)])].sort();
  const [ownTag, setOwnTag] = useState(false);
  const [error, setError] = useState<{ at: Where; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { ask, dialog } = useAsk();
  const { close, dialog: leave } = useLeaveSheet(!saving && JSON.stringify(form) !== JSON.stringify(start), onClose);
  const body = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const modern = newLook();

  useEffect(() => {
    if (!error) return;
    body.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    body.current?.querySelector("[role=alert]")?.scrollIntoView({ block: "nearest" });
  }, [error]);

  const set = (values: Partial<typeof form>) => { setForm((f) => ({ ...f, ...values })); setError(null); };
  const at = (where: Where) => (error?.at === where ? error.text : null);

  // Stored as a transparent PNG in the `product-images` bucket the catalog uses. A timestamped filename gives a
  // fresh URL on every upload, sidestepping CDN/browser caching of replacements.
  const upload = async (rawFile: File) => {
    const wrong = (text: string) => { setError({ at: "picture", text }); setUploading(false); };
    if (rawFile.size > 5 * 1024 * 1024) return wrong("Image too large — maximum 5 MB.");
    if (!["image/png", "image/webp", "image/jpeg"].includes(rawFile.type)) return wrong("Unsupported format — use PNG (with transparency), WebP or JPEG.");
    setUploading(true);
    setError(null);
    let image: File;
    try {
      image = await resizeImagePng(rawFile, CARD_IMAGE_PX);
    } catch (e) {
      return wrong(e instanceof Error ? e.message : "The image could not be processed.");
    }
    const path = `quiz-cards/${card?.id ?? "new"}-${Date.now()}.png`;
    const { error: failed } = await supabase.storage.from("product-images").upload(path, image, { upsert: true, contentType: "image/png" });
    if (failed) return wrong("Image upload error: " + failed.message);
    set({ image_url: supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl });
    setUploading(false);
  };

  const save = async () => {
    const wrong = (where: Where, text: string) => { setSaving(false); setError({ at: where, text }); };
    if (!form.text_it.trim()) return wrong("text_it", "The Italian text is required.");
    if (!form.tag.trim()) return wrong("tag", "Choose a category.");
    const slug = tagToSlug(form.tag);
    if (!slug) return wrong("tag", "Use only letters, numbers and dashes.");
    if (!form.emoji.trim()) return wrong("emoji", "The emoji is required.");

    setSaving(true);
    setError(null);
    const payload = {
      emoji: form.emoji.trim(),
      image_url: form.image_url.trim() || null,
      tag: slug,
      text_it: form.text_it.trim(),
      text_en: form.text_en.trim() || null,
      text_pt: form.text_pt.trim() || null,
      text_es: form.text_es.trim() || null,
      text_fr: form.text_fr.trim() || null,
      updated_at: new Date().toISOString(),
    };
    if (card) {
      const { data, error: failed } = await supabase.from("quiz_cards").update(payload).eq("id", card.id).select("id");
      if (failed || !data?.length) return wrong("form", `Nothing was saved. ${failed?.message ?? "This question no longer exists, or your session has ended."}`);
      void logCard("quiz_card_edit", card.id, slug);
      toast.success("Question saved.");
    } else {
      const maxOrder = cards.reduce((m, c) => Math.max(m, c.sort_order), 0);
      // A new one joins the quiz only if there is room; otherwise it waits outside, to be swapped in later.
      const full = cards.filter((c) => c.active).length >= MAX_ACTIVE_QUIZ_CARDS;
      const { data: inserted, error: failed } = await supabase.from("quiz_cards").insert({ ...payload, sort_order: maxOrder + 1, active: !full }).select("id").single();
      if (failed) return wrong("form", `Nothing was saved. ${failed.message}`);
      void logCard("quiz_card_add", inserted?.id ?? null, slug, !full);
      toast.success(full ? `Question saved. The quiz already has ${MAX_ACTIVE_QUIZ_CARDS}, so it is not asked yet.` : "Question added to the quiz.");
    }
    await onDone();
  };

  const remove = async () => {
    if (!card || !await ask({
      title: "Delete this question?",
      text: <>“{card.text_it}”<br />{card.active ? "It is in the quiz now. It is deleted for every store and cannot be restored." : "It is deleted for every store and cannot be restored."}</>,
      yes: "Delete", destroy: true,
    })) return;
    setSaving(true);
    const { data: gone, error: failed } = await supabase.from("quiz_cards").delete().eq("id", card.id).select("id");
    if (failed || !gone?.length) {
      setSaving(false);
      return setError({ at: "form", text: `Not deleted. ${failed?.message ?? "The question is already gone, or your session has ended."}` });
    }
    void logCard("quiz_card_delete", card.id, card.tag, false);
    toast.success("Question deleted.");
    await onDone();
  };

  const reading = form[shown].trim() ? shown : "text_it";
  return (
    <Sheet title={card ? "Question" : "New question"} width={760} onClose={() => { if (!saving) void close(); }}
      action={<button type="button" className="s-btn is-main" onClick={save} disabled={saving || uploading}>{saving ? "Saving…" : card ? "Save" : "Add"}</button>}>
      <div ref={body} className="s-cardform">
        <figure>
          <div className={`s-kiosk ${modern ? "" : "is-old"}`}><div>
            <CardFigure card={{ ...form, tag: tagToSlug(form.tag), emoji: form.emoji.trim() }} />
            <p lang={LANGS.find((l) => l.key === reading)?.lang}>{form[reading].trim() || "Your question"}</p>
          </div></div>
          <figcaption className="s-cap">As customers read it in {LANGS.find((l) => l.key === shown)?.word}</figcaption>
        </figure>
        <div className="s-fields">
          {at("form") && <p role="alert" className="s-help is-bad">{at("form")}</p>}
          {LANGS.map(({ key, word, lang }) => (
            <Field key={key} label={word} error={key === "text_it" ? at("text_it") : null}>
              {(p) => <Area {...p} lang={lang} value={form[key]} onFocus={() => setShown(key)} onChange={(e) => set({ [key]: e.target.value })}
                placeholder={key === "text_it" ? "Do you…?" : "Empty: customers read the Italian"} />}
            </Field>
          ))}
          <div className="grid gap-[22px] sm:grid-cols-[1fr_120px]">
            <Field label="Category" error={at("tag")} help="A yes counts for the products with this topic.">
              {(p) => ownTag
                ? <Input {...p} autoFocus autoCapitalize="none" autoCorrect="off" placeholder="coffee" value={form.tag} onChange={(e) => set({ tag: e.target.value })} />
                : <Pick {...p} className="capitalize" value={form.tag} onChange={(e) => { if (e.target.value === "+") { setOwnTag(true); set({ tag: "" }); } else set({ tag: e.target.value }); }}>
                    <option value="" disabled>Choose</option>
                    {tags.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
                    <option value="+">New category…</option>
                  </Pick>}
            </Field>
            <Field label="Emoji" error={at("emoji")}>{(p) => <Input {...p} maxLength={4} className="text-center" value={form.emoji} onChange={(e) => set({ emoji: e.target.value })} />}</Field>
          </div>
          <div className="s-field">
            <span className="s-label">Picture</span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
              <CardFigure card={{ ...form, tag: tagToSlug(form.tag) }} className="mr-2" />
              <button type="button" className="s-btn" disabled={uploading} onClick={() => file.current?.click()}>{uploading ? "Uploading…" : form.image_url ? "Change picture" : "Use your own"}</button>
              {form.image_url && <button type="button" className="s-btn is-danger" onClick={() => set({ image_url: "" })}>Remove</button>}
            </div>
            <input ref={file} type="file" accept="image/png,image/webp,image/jpeg" className="hidden" aria-label="Picture file" disabled={uploading} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
            <p role={at("picture") ? "alert" : undefined} className={`s-help ${at("picture") ? "is-bad" : ""}`}>
              {at("picture") ?? <>Best square, with a transparent background, about {CARD_IMAGE_PX} × {CARD_IMAGE_PX}. {modern ? "Without it the card shows the object of its category; the emoji appears only on kiosks with the earlier look." : "Without it the card shows the emoji."}</>}
            </p>
          </div>
          {card && <div className="s-end"><button type="button" className="s-btn is-danger" onClick={remove} disabled={saving}>Delete this question</button></div>}
        </div>
      </div>
      {dialog}{leave}
    </Sheet>
  );
};

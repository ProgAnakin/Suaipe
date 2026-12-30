import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Area, Bones, Field, Input, Seg, Warn } from "@/components/staff/parts";
import { useUnsaved } from "@/components/staff/unsaved";
import { products } from "@/data/products";
import { splitProductName } from "@/lib/productText";
import { supabase } from "@/integrations/supabase/client";
import { TEMPLATE_DEFAULTS, buildEmail, fillTemplate, type EmailTpl, type Lang } from "../../../supabase/functions/on-session-created/email";

const SUPPORTED_LANGS: Lang[] = ["it", "en", "pt", "es", "fr"];

const LANG_NAME: Record<Lang, string> = { it: "Italian", en: "English", pt: "Portuguese", es: "Spanish", fr: "French" };

type EmailTemplate = EmailTpl;

/** The visit of the preview. The code ends with its discount, like the real ones. */
const SAMPLE = { nome: "Marco", cognome: "Rossi", email: "marco.rossi@example.com", pct: 87, product: products[0], code: "SUP-A3F2B18710" };

// header_title and header_subtitle are interpolated as raw HTML by the Edge
// Function so managers can use <strong>/<em>/<span style=…> for emphasis.
// Strip anything that could execute JS before persisting: <script>, on*=
// handlers, javascript: URLs, and data: URIs that could carry payloads.
function sanitizeTemplateHtml(html: string): string {
  return String(html)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/data:text\/html/gi, "");
}

type Key = keyof EmailTemplate;
/** `vars`: the first name and the match can be put in the text */
const FIELDS: { key: Key; label: string; help?: string; vars?: boolean; long?: boolean }[] = [
  { key: "sender_name", label: "Sender", help: "The name customers see in their inbox, at most 70 characters." },
  { key: "subject_template", label: "Subject", vars: true },
  { key: "header_title", label: "Title", vars: true },
  { key: "header_subtitle", label: "Text under the title", vars: true },
  { key: "note", label: "A word from the store", help: "Optional: opening hours, where to find you, a thank-you. Empty, it is not in the e-mail.", long: true },
  { key: "footer_store_name", label: "Signature", help: "At the top, under your word and at the end: your store or a name." },
];
const VARS = [["{{nome}}", "First name"], ["{{pct}}", "Match %"]] as const;

/** The e-mail itself: the page the customer's mail program gets, from the function that sends it. `at`: the text being written, outlined where it lands. */
const EmailPreview = ({ form, at, lang }: { form: EmailTemplate; at: Key | null; lang: Lang }) => {
  const frame = useRef<HTMLIFrameElement>(null);
  const clean = { ...form, header_title: sanitizeTemplateHtml(form.header_title), header_subtitle: sanitizeTemplateHtml(form.header_subtitle) };
  const tpl = fillTemplate(clean, lang, SAMPLE.nome, SAMPLE.pct);
  const html = buildEmail({
    lang, nome: SAMPLE.nome, cognome: SAMPLE.cognome, email: SAMPLE.email, pct: SAMPLE.pct, code: SAMPLE.code, faq: [], tpl, siteUrl: window.location.origin,
    productName: splitProductName(SAMPLE.product.name).title, productPrice: SAMPLE.product.price, productImage: SAMPLE.product.image, productVideo: "",
  });

  // Written into a frame where no script can run (no allow-scripts), in place: a reload at every letter would flicker and lose the scroll.
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    const page = new DOMParser().parseFromString(html, "text/html");
    doc.documentElement.lang = lang;
    doc.head.replaceChildren(...page.head.children);
    doc.head.append(Object.assign(doc.createElement("style"), { textContent: `a{pointer-events:none}${at ? `.f-${at}{outline:2px solid #0A48D8;outline-offset:3px;border-radius:4px}` : ""}` }));
    doc.body.replaceWith(page.body);
    const fit = () => { if (frame.current) frame.current.style.height = `${doc.documentElement.offsetHeight}px`; };
    fit();
    for (const img of doc.images) img.addEventListener("load", fit);
    const watch = new ResizeObserver(fit);
    watch.observe(frame.current!);
    return () => watch.disconnect();
  }, [html, at, lang]);

  return (
    <div className="s-mail">
      <div className="s-inbox"><p className="s-strong"><span className={at === "sender_name" ? "is-now" : undefined}>{tpl.sender_name}</span></p><p><span className={at === "subject_template" ? "is-now" : undefined}>{tpl.subject}</span></p></div>
      <iframe ref={frame} title={`The e-mail in ${LANG_NAME[lang]}`} sandbox="allow-same-origin" className="s-letter" />
    </div>
  );
};

/** /manager → E-mail: the texts a manager may write, one set per language, beside what the customer gets. */
export function EmailTemplateTab() {
  const [stored, setStored] = useState<Record<Lang, EmailTemplate>>(TEMPLATE_DEFAULTS);
  const [forms, setForms] = useState<Record<Lang, EmailTemplate>>(TEMPLATE_DEFAULTS);
  const [lang, setLang] = useState<Lang>("it");
  const [view, setView] = useState<"texts" | "preview">("texts");
  const [writing, setWriting] = useState<Key | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasNote, setHasNote] = useState(false);
  const page = useRef<HTMLDivElement>(null);

  const isDirty = (l: Lang) => JSON.stringify(forms[l]) !== JSON.stringify(stored[l]);
  const dirty = SUPPORTED_LANGS.filter(isDirty);
  useUnsaved(dirty.length > 0);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    const { data, error: readErr } = await supabase
      .from("email_template")
      .select("*"); // `note` came later: a database that does not have it yet shows no such field
    // the built-in texts must not look like the saved ones: saving them would overwrite the shop's own
    setLoadError(!!readErr);
    const next = { ...TEMPLATE_DEFAULTS };
    for (const row of data ?? []) {
      const l = row.language as Lang;
      if (SUPPORTED_LANGS.includes(l)) next[l] = Object.fromEntries(FIELDS.map(({ key }) => [key, row[key] ?? ""])) as unknown as EmailTemplate;
    }
    setHasNote((data ?? []).some((row) => "note" in row));
    setStored(next);
    setForms(next);
    setLoading(false);
  }, []);

  useEffect(() => { void fetchTemplates(); }, [fetchTemplates]);

  const form = forms[lang];
  const set = (values: Partial<EmailTemplate>) => { setError(null); setForms((prev) => ({ ...prev, [lang]: { ...prev[lang], ...values } })); };

  /** Where the cursor was, or at the end. */
  const insert = (key: Key, variable: string) => {
    const el = page.current?.querySelector<HTMLTextAreaElement>(`[name="${key}"]`), text = form[key];
    const from = el?.selectionStart ?? text.length, to = el?.selectionEnd ?? text.length;
    const put = /\S$/.test(text.slice(0, from)) ? ` ${variable}` : variable, end = from + put.length;
    set({ [key]: text.slice(0, from) + put + text.slice(to) });
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(end, end); });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const failed: Lang[] = [], done: Lang[] = [];
    let why = "";
    for (const l of dirty) {
      const cleaned: EmailTemplate = { ...forms[l], header_title: sanitizeTemplateHtml(forms[l].header_title), header_subtitle: sanitizeTemplateHtml(forms[l].header_subtitle) };
      // an empty subject or sender would be an e-mail without one: an emptied field goes back to the standard text
      for (const { key } of FIELDS) cleaned[key] = cleaned[key].trim() || TEMPLATE_DEFAULTS[l][key];
      const { data: written, error: err } = await supabase
        .from("email_template")
        .update({ ...cleaned, ...(!hasNote && { note: undefined }), updated_at: new Date().toISOString() })
        .eq("language", l)
        .select("language");
      if (err || !written?.length) {
        failed.push(l);
        why = err?.message ?? "The database holds no texts for this language, or this account may not change them.";
        continue;
      }
      done.push(l);
      // what is on screen is exactly what was stored: without the scrubbed markup
      setStored((prev) => ({ ...prev, [l]: cleaned }));
      setForms((prev) => ({ ...prev, [l]: cleaned }));
    }
    if (failed.length) setError(`Nothing was saved for ${failed.map((l) => LANG_NAME[l]).join(", ")}. ${why}`);
    if (done.length) toast.success(`Saved: ${done.map((l) => LANG_NAME[l]).join(", ")}. The next e-mail uses it.`);
    setSaving(false);
  };

  return (
    <div ref={page} className={`s-email is-${view}`}>
      <div className="s-top"><div><h1 className="s-title">E-mail</h1><p className="s-sub">What customers receive, in the language they chose. A change counts from the next e-mail.</p></div></div>
      {loadError && (
        <Warn title="The saved texts could not be read" action={<button type="button" className="s-btn is-quiet" onClick={fetchTemplates}>Try again</button>}>
          Below are the standard ones, not yours, so saving is off.
        </Warn>
      )}
      <div className="s-tools">
        <Seg label="Language of the e-mail" value={lang} onChange={(l) => { setLang(l); setWriting(null); }}
          options={SUPPORTED_LANGS.map((l) => ({ value: l, label: LANG_NAME[l], word: <><span className="s-long">{LANG_NAME[l]}</span><span className="s-short">{l.toUpperCase()}</span></>, dot: isDirty(l) }))} />
        <span className="s-sp" />
        <Seg className="s-view" label="Show" value={view} onChange={setView} options={[{ value: "texts", word: "Texts" }, { value: "preview", word: "Preview" }]} />
      </div>
      {loading ? <Bones rows={5} label="Loading texts" /> : (
        <div className="s-compose">
          <div className="s-group s-texts">
            {FIELDS.filter(({ key }) => key !== "note" || hasNote).map(({ key, label, help, vars, long }) => {
              const field = { name: key, lang, value: form[key], onFocus: () => setWriting(key), onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }) };
              return (
                <div key={key}>
                  <Field label={label} help={help}>{(p) => vars || long ? <Area {...p} {...field} maxLength={long ? 600 : undefined} /> : <Input {...p} {...field} maxLength={70} />}</Field>
                  {vars && <div className="s-vars" role="group" aria-label={`Put into: ${label}`}>{VARS.map(([v, word]) => <button key={v} type="button" onClick={() => insert(key, v)}>+ {word}</button>)}</div>}
                </div>
              );
            })}
            {JSON.stringify(form) !== JSON.stringify(TEMPLATE_DEFAULTS[lang]) && !loadError && <div className="s-end"><button type="button" className="s-btn is-quiet -ml-2.5" onClick={() => set(TEMPLATE_DEFAULTS[lang])}>Use the standard {LANG_NAME[lang]} texts</button></div>}
          </div>
          <div className="s-look">
            <EmailPreview form={form} at={writing} lang={lang} />
            <p className="s-cap">The real e-mail, with an invented customer. The video and the questions come from the product.</p>
          </div>
        </div>
      )}
      {(dirty.length > 0 || error) && !loading && (
        <div className="s-savebar" role="region" aria-label="Changes not saved"><div>
          <p className={error ? "s-help is-bad" : "s-sub"} role={error ? "alert" : undefined}>{error ?? `Not saved yet: ${dirty.map((l) => LANG_NAME[l]).join(", ")}`}</p>
          <button type="button" className="s-btn is-quiet" disabled={saving} onClick={() => { setForms(stored); setError(null); }}>Discard</button>
          <button type="button" className="s-btn is-main" disabled={saving || loadError} onClick={save}>{saving ? "Saving…" : "Save"}</button>
        </div></div>
      )}
    </div>
  );
}

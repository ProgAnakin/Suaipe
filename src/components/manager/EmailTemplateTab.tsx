import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Area, Bones, Field, Input, Pic, Seg, Warn } from "@/components/staff/parts";
import { useUnsaved } from "@/components/staff/unsaved";
import { products } from "@/data/products";
import { supabase } from "@/integrations/supabase/client";

const SUPPORTED_LANGS = ["it", "en", "pt", "es", "fr"] as const;
type Lang = typeof SUPPORTED_LANGS[number];

const LANG_NAME: Record<Lang, string> = { it: "Italian", en: "English", pt: "Portuguese", es: "Spanish", fr: "French" };

interface EmailTemplate {
  sender_name: string;
  subject_template: string;
  header_title: string;
  header_subtitle: string;
  footer_store_name: string;
}

const DEFAULTS_BY_LANG: Record<Lang, EmailTemplate> = {
  it: {
    sender_name: "Suaipe Shop",
    subject_template: "{{nome}}, il tuo match è {{pct}}% — Codice sconto valido 24h ⏰",
    header_title: "Abbiamo trovato il tuo match!",
    header_subtitle: "Il nostro algoritmo ha analizzato le tue risposte e ha selezionato il gadget perfetto per il tuo stile di vita.",
    footer_store_name: "Suaipe",
  },
  en: {
    sender_name: "Suaipe Shop",
    subject_template: "{{nome}}, your match is {{pct}}% — Discount code valid 24h ⏰",
    header_title: "We found your match!",
    header_subtitle: "Our algorithm analysed your answers and selected the perfect gadget for your lifestyle.",
    footer_store_name: "Suaipe",
  },
  fr: {
    sender_name: "Suaipe Shop",
    subject_template: "{{nome}}, votre match est de {{pct}}% — Code de réduction valable 24h ⏰",
    header_title: "Nous avons trouvé votre match !",
    header_subtitle: "Notre algorithme a analysé vos réponses et a sélectionné le gadget parfait pour votre style de vie.",
    footer_store_name: "Suaipe",
  },
  es: {
    sender_name: "Suaipe Shop",
    subject_template: "{{nome}}, tu match es {{pct}}% — Código de descuento válido 24h ⏰",
    header_title: "¡Encontramos tu match!",
    header_subtitle: "Nuestro algoritmo analizó tus respuestas y seleccionó el gadget perfecto para tu estilo de vida.",
    footer_store_name: "Suaipe",
  },
  pt: {
    sender_name: "Suaipe Shop",
    subject_template: "{{nome}}, o seu match é {{pct}}% — Código de desconto válido 24h ⏰",
    header_title: "Encontrámos o seu match!",
    header_subtitle: "O nosso algoritmo analisou as suas respostas e selecionou o gadget perfeito para o seu estilo de vida.",
    footer_store_name: "Suaipe",
  },
};

const SAMPLE = { nome: "Marco", pct: "87", product: products[0], code: "SUP-A3F2B18710" };

/** As the customer reads it: the name and the match filled in, and <strong> and <em> are formatting, not text. */
const interpolate = (tpl: string) => tpl.replace(/\{\{nome\}\}/g, SAMPLE.nome).replace(/\{\{pct\}\}/g, SAMPLE.pct);
const plain = (html: string) => interpolate(html).replace(/<[^>]+>/g, "");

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
const FIELDS: { key: Key; label: string; help?: string; vars?: boolean }[] = [
  { key: "sender_name", label: "Sender", help: "The name customers see in their inbox, at most 70 characters." },
  { key: "subject_template", label: "Subject", vars: true },
  { key: "header_title", label: "Title", vars: true },
  { key: "header_subtitle", label: "Text under the title", vars: true },
  { key: "footer_store_name", label: "Signature", help: "On the discount code and at the end: your store or a name." },
];
const VARS = [["{{nome}}", "First name"], ["{{pct}}", "Match %"]] as const;

/** The e-mail in its own colours. `at`: the field being written, outlined where its text lands. */
const EmailPreview = ({ form, at }: { form: EmailTemplate; at: Key | null }) => {
  const part = (key: Key, children: ReactNode) => <span className={at === key ? "is-now" : undefined}>{children}</span>;
  return (
    <div className="s-mail">
      <div className="s-inbox"><p className="s-strong">{part("sender_name", form.sender_name)}</p><p>{part("subject_template", interpolate(form.subject_template))}</p></div>
      <div className="s-letter">
        <div><b className="s-stamp">SUAIPE</b><h3>Hi <em>{SAMPLE.nome}</em>,<br />{part("header_title", plain(form.header_title))}</h3><p>{part("header_subtitle", plain(form.header_subtitle))}</p></div>
        <div><p className="s-pct">{SAMPLE.pct}%</p><p>Compatibility</p></div>
        <div><span className="s-goods"><Pic src={SAMPLE.product.image} /></span><h4>{SAMPLE.product.name}</h4><p className="s-tag">{SAMPLE.product.price}</p></div>
        <div className="s-coupon"><div><b>Special discount</b><span>{part("footer_store_name", form.footer_store_name)}</span></div><strong>{SAMPLE.code}</strong><p>24 hours, in store, one use</p></div>
        <div><h4>{form.footer_store_name}</h4></div>
      </div>
    </div>
  );
};

/** /manager → E-mail: the texts a manager may write, one set per language, beside what the customer gets. */
export function EmailTemplateTab() {
  const [stored, setStored] = useState<Record<Lang, EmailTemplate>>(DEFAULTS_BY_LANG);
  const [forms, setForms] = useState<Record<Lang, EmailTemplate>>(DEFAULTS_BY_LANG);
  const [lang, setLang] = useState<Lang>("it");
  const [view, setView] = useState<"texts" | "preview">("texts");
  const [writing, setWriting] = useState<Key | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const page = useRef<HTMLDivElement>(null);

  const isDirty = (l: Lang) => JSON.stringify(forms[l]) !== JSON.stringify(stored[l]);
  const dirty = SUPPORTED_LANGS.filter(isDirty);
  useUnsaved(dirty.length > 0);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    const { data, error: readErr } = await supabase
      .from("email_template")
      .select("language, sender_name, subject_template, header_title, header_subtitle, footer_store_name");
    // the built-in texts must not look like the saved ones: saving them would overwrite the shop's own
    setLoadError(!!readErr);
    const next = { ...DEFAULTS_BY_LANG };
    for (const { language, ...texts } of data ?? []) if (SUPPORTED_LANGS.includes(language as Lang)) next[language as Lang] = texts;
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
      for (const { key } of FIELDS) cleaned[key] = cleaned[key].trim() || DEFAULTS_BY_LANG[l][key];
      const { data: written, error: err } = await supabase
        .from("email_template")
        .update({ ...cleaned, updated_at: new Date().toISOString() })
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
            {FIELDS.map(({ key, label, help, vars }) => {
              const field = { name: key, lang, value: form[key], onFocus: () => setWriting(key), onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }) };
              return (
                <div key={key}>
                  <Field label={label} help={help}>{(p) => vars ? <Area {...p} {...field} /> : <Input {...p} {...field} maxLength={70} />}</Field>
                  {vars && <div className="s-vars" role="group" aria-label={`Put into: ${label}`}>{VARS.map(([v, word]) => <button key={v} type="button" onClick={() => insert(key, v)}>+ {word}</button>)}</div>}
                </div>
              );
            })}
            {JSON.stringify(form) !== JSON.stringify(DEFAULTS_BY_LANG[lang]) && !loadError && <div className="s-end"><button type="button" className="s-btn is-quiet -ml-2.5" onClick={() => set(DEFAULTS_BY_LANG[lang])}>Use the standard {LANG_NAME[lang]} texts</button></div>}
          </div>
          <div className="s-look">
            <EmailPreview form={form} at={writing} />
            <p className="s-cap">An example with invented data.{lang !== "en" && ` The parts you do not write here are shown in English; customers read them in ${LANG_NAME[lang]}.`}</p>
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

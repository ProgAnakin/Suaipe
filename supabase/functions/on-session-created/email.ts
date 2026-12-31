// The customer's e-mail: its words in five languages and its HTML. Plain functions, no Deno and no network, because two readers use them:
// the Edge Function (index.ts) sends what buildEmail returns, and Manager → E-mail shows the very same page as its preview.
// Mail programs are not browsers: tables, inline styles, no web font, nothing that matters in a picture.

export interface EmailTpl {
  sender_name: string;
  subject_template: string;
  header_title: string;
  header_subtitle: string;
  footer_store_name: string;
  /** a few words of the shop, e.g. its opening hours; empty = the block is not there */
  note: string;
}

export type Lang = "it" | "en" | "pt" | "es" | "fr";

interface Words {
  /** before the name, and what to call who left none */
  hello: string; customer: string;
  title: string;
  preheader: (code: string) => string;
  yourProduct: string;
  /** "87% match", then its badge: from 90, from 80, from 65, below */
  compatibility: string; badges: readonly [string, string, string, string];
  yourCode: string; discount: string; terms: string;
  howTo: string; steps: readonly [readonly [string, string], readonly [string, string], readonly [string, string]];
  video: string; videoSub: string;
  faq: string;
  codeExpiry: string; received: string; sentTo: string; privacy: string;
}

export const EMAIL_WORDS: Record<Lang, Words> = {
  it: {
    hello: "Ciao", customer: "Cliente", title: "Il tuo match Suaipe", preheader: (code) => `Il tuo codice è ${code}. Vale 24 ore, in negozio.`,
    yourProduct: "Il tuo prodotto", compatibility: "di compatibilità", badges: ["Match perfetto", "Ottimo match", "Buon match", "Match trovato"],
    yourCode: "Il tuo codice", discount: "di sconto", terms: "Vale 24 ore, in negozio, una volta",
    howTo: "Come usare il codice", steps: [["Mostra l'email", "Al consulente in negozio"], ["Prendi il tuo match", "Lo sconto vale solo su questo prodotto"], ["Dai il codice alla cassa", "Lo sconto è immediato"]],
    video: "Guarda la presentazione", videoSub: "Un breve video sul tuo prodotto", faq: "Domande frequenti",
    codeExpiry: "Il codice sconto è valido 24 ore dalla ricezione.", received: "Hai ricevuto questa email perché hai partecipato a Suaipe in negozio.", sentTo: "Inviato a", privacy: "Perché ricevi questa email e come revocare il consenso",
  },
  en: {
    hello: "Hi", customer: "Hello", title: "Your Suaipe match", preheader: (code) => `Your code is ${code}. It is valid for 24 hours, in store.`,
    yourProduct: "Your product", compatibility: "match", badges: ["Perfect match", "Great match", "Good match", "Match found"],
    yourCode: "Your code", discount: "off", terms: "Valid for 24 hours, in store, once",
    howTo: "How to use the code", steps: [["Show the email", "To the store consultant"], ["Take your match", "The discount is for this product only"], ["Give the code at the till", "The discount is immediate"]],
    video: "Watch the presentation", videoSub: "A short video about your product", faq: "Frequently asked questions",
    codeExpiry: "The discount code is valid for 24 hours from receipt.", received: "You received this email because you took part in Suaipe in store.", sentTo: "Sent to", privacy: "Why you get this email and how to withdraw your consent",
  },
  pt: {
    hello: "Olá", customer: "Olá", title: "O seu match Suaipe", preheader: (code) => `O seu código é ${code}. Vale 24 horas, na loja.`,
    yourProduct: "O seu produto", compatibility: "de compatibilidade", badges: ["Match perfeito", "Ótimo match", "Bom match", "Match encontrado"],
    yourCode: "O seu código", discount: "de desconto", terms: "Vale 24 horas, na loja, uma vez",
    howTo: "Como usar o código", steps: [["Mostre o email", "Ao consultor na loja"], ["Leve o seu match", "O desconto vale só para este produto"], ["Dê o código na caixa", "O desconto é imediato"]],
    video: "Veja a apresentação", videoSub: "Um vídeo curto sobre o seu produto", faq: "Perguntas frequentes",
    codeExpiry: "O código de desconto é válido por 24 horas após a receção.", received: "Recebeu este email porque participou no Suaipe na loja.", sentTo: "Enviado para", privacy: "Por que recebe este email e como retirar o consentimento",
  },
  es: {
    hello: "Hola", customer: "Hola", title: "Tu match Suaipe", preheader: (code) => `Tu código es ${code}. Vale 24 horas, en tienda.`,
    yourProduct: "Tu producto", compatibility: "de compatibilidad", badges: ["Match perfecto", "Gran match", "Buen match", "Match encontrado"],
    yourCode: "Tu código", discount: "de descuento", terms: "Vale 24 horas, en tienda, una vez",
    howTo: "Cómo usar el código", steps: [["Muestra el email", "Al consultor en tienda"], ["Llévate tu match", "El descuento vale solo para este producto"], ["Da el código en la caja", "El descuento es inmediato"]],
    video: "Mira la presentación", videoSub: "Un vídeo corto sobre tu producto", faq: "Preguntas frecuentes",
    codeExpiry: "El código de descuento es válido 24 horas desde la recepción.", received: "Recibiste este email porque participaste en Suaipe en tienda.", sentTo: "Enviado a", privacy: "Por qué recibes este email y cómo retirar tu consentimiento",
  },
  fr: {
    hello: "Bonjour", customer: "Bonjour", title: "Votre match Suaipe", preheader: (code) => `Votre code est ${code}. Il est valable 24 heures, en boutique.`,
    yourProduct: "Votre produit", compatibility: "de compatibilité", badges: ["Match parfait", "Excellent match", "Bon match", "Match trouvé"],
    yourCode: "Votre code", discount: "de réduction", terms: "Valable 24 heures, en boutique, une fois",
    howTo: "Comment utiliser le code", steps: [["Montrez l'email", "Au conseiller en boutique"], ["Prenez votre match", "La réduction ne vaut que pour ce produit"], ["Donnez le code à la caisse", "La réduction est immédiate"]],
    video: "Regardez la présentation", videoSub: "Une courte vidéo sur votre produit", faq: "Questions fréquentes",
    codeExpiry: "Le code de réduction est valable 24 heures après réception.", received: "Vous avez reçu cet email car vous avez participé à Suaipe en boutique.", sentTo: "Envoyé à", privacy: "Pourquoi vous recevez cet email et comment retirer votre consentement",
  },
};

/** What an e-mail says where the manager wrote nothing: the row is missing, or a field was emptied. */
export const TEMPLATE_DEFAULTS: Record<Lang, EmailTpl> = {
  it: { sender_name: "Suaipe Shop", footer_store_name: "Suaipe", note: "", subject_template: "{{nome}}, il tuo match è {{pct}}% — Codice sconto valido 24h ⏰", header_title: "Abbiamo trovato il tuo match!", header_subtitle: "Il nostro algoritmo ha analizzato le tue risposte e ha selezionato il gadget perfetto per il tuo stile di vita." },
  en: { sender_name: "Suaipe Shop", footer_store_name: "Suaipe", note: "", subject_template: "{{nome}}, your match is {{pct}}% — Discount code valid 24h ⏰", header_title: "We found your match!", header_subtitle: "Our algorithm analysed your answers and selected the perfect gadget for your lifestyle." },
  pt: { sender_name: "Suaipe Shop", footer_store_name: "Suaipe", note: "", subject_template: "{{nome}}, o seu match é {{pct}}% — Código de desconto válido 24h ⏰", header_title: "Encontrámos o seu match!", header_subtitle: "O nosso algoritmo analisou as suas respostas e selecionou o gadget perfeito para o seu estilo de vida." },
  es: { sender_name: "Suaipe Shop", footer_store_name: "Suaipe", note: "", subject_template: "{{nome}}, tu match es {{pct}}% — Código de descuento válido 24h ⏰", header_title: "¡Encontramos tu match!", header_subtitle: "Nuestro algoritmo analizó tus respuestas y seleccionó el gadget perfecto para tu estilo de vida." },
  fr: { sender_name: "Suaipe Shop", footer_store_name: "Suaipe", note: "", subject_template: "{{nome}}, votre match est de {{pct}}% — Code de réduction valable 24h ⏰", header_title: "Nous avons trouvé votre match !", header_subtitle: "Notre algorithme a analysé vos réponses et a sélectionné le gadget parfait pour votre style de vie." },
};

export const emailLang = (language: unknown): Lang => (Object.keys(EMAIL_WORDS).includes(String(language)) ? String(language) as Lang : "it");

export function escHtml(s: string): string {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// ⚠ Synced copy of toAbsoluteAssetUrl() from src/lib/validators.ts: absolute https URLs as they are, root-relative
// "/products/x.png" from the site, nothing else. Tests: src/__tests__/validators.test.ts.
export function safeUrl(url: string, siteUrl: string): string {
  const u = String(url).trim();
  if (/^https:\/\//i.test(u)) return u;
  if (/^\/[^/]/.test(u)) return siteUrl + u;
  return "";
}

// ⚠ Synced copy — kept in lockstep with src/lib/validators.ts: watch?v=, youtu.be/, /shorts/, /embed/.
function youtubeId(url: string): string | null {
  const m = url.match(/(?:v=|youtu\.be\/|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

/** The manager's texts with the visitor's name and match in them. An emptied field counts as "not set": the provider refuses a mail without subject or sender. */
export function fillTemplate(row: Partial<Record<keyof EmailTpl, unknown>> | null | undefined, lang: Lang, nome: string, pct: number): EmailTpl & { subject: string } {
  const field = (key: keyof EmailTpl) => String(row?.[key] ?? "").trim() || TEMPLATE_DEFAULTS[lang][key];
  const name = nome || EMAIL_WORDS[lang].customer;
  const fill = (text: string, n: string) => text.replace(/\{\{nome\}\}/g, () => n).replace(/\{\{pct\}\}/g, String(pct));
  return {
    sender_name:       field("sender_name").slice(0, 70),
    subject_template:  field("subject_template"),
    subject:           fill(field("subject_template"), name),
    header_title:      fill(field("header_title"), escHtml(name)),
    header_subtitle:   fill(field("header_subtitle"), escHtml(name)),
    footer_store_name: field("footer_store_name"),
    note:              field("note").slice(0, 600),
  };
}

export interface EmailFacts {
  lang: Lang;
  nome: string; cognome: string; email: string;
  pct: number;
  productName: string; productPrice: string; productImage: string; productVideo: string;
  code: string;
  faq: Array<{ q: string; a: string }>;
  tpl: EmailTpl;
  /** origin of the site that holds the pictures and the privacy notice */
  siteUrl: string;
}

// the colours of the staff pages and of the kiosk's new look (docs/design/staff)
const C = { wall: "#EDF2FB", paper: "#FFFFFF", line: "#DCE7F7", night: "#071A55", slate: "#33477F", blue: "#0A48D8" } as const;
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function buildEmail(f: EmailFacts): string {
  const w = EMAIL_WORDS[f.lang];
  const name = escHtml(f.nome.trim()), fullName = [name, escHtml(f.cognome.trim())].filter(Boolean).join(" ");
  const product = escHtml(f.productName || w.yourProduct), price = escHtml(f.productPrice);
  const image = escHtml(safeUrl(f.productImage, f.siteUrl)), video = escHtml(safeUrl(f.productVideo, f.siteUrl));
  const clip = video ? youtubeId(f.productVideo) : null;
  const shop = escHtml(f.tpl.footer_store_name), note = escHtml(f.tpl.note.trim()).replace(/\r?\n/g, "<br/>");
  const badge = w.badges[f.pct >= 90 ? 0 : f.pct >= 80 ? 1 : f.pct >= 65 ? 2 : 3];
  const off = Number(/(\d{2})$/.exec(f.code)?.[1] ?? 0); // the code ends with its discount
  // f-… = the place of a text the manager writes: the preview outlines the one being typed
  const row = (html: string, style = "") => `<tr><td class="pad" style="padding:0 40px 36px;${style}">${html}</td></tr>`;
  const heading = (text: string) => `<h2 style="margin:0 0 16px;font-size:20px;line-height:26px;font-weight:700;color:${C.night};">${text}</h2>`;

  return `<!DOCTYPE html>
<html lang="${f.lang}">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light only"/>
<meta name="supported-color-schemes" content="light only"/>
<title>${w.title}</title>
<style>
:root{color-scheme:light only}
body{margin:0;padding:0;background:${C.wall};-webkit-text-size-adjust:100%}
img{border:0;display:block}
@media only screen and (max-width:620px){
.out{padding:20px 12px 36px!important}.pad{padding-left:22px!important;padding-right:22px!important}
h1{font-size:27px!important;line-height:33px!important}.off{font-size:36px!important;line-height:40px!important}.code{font-size:23px!important;letter-spacing:0!important}.clip{max-height:44vw!important}
}
</style>
</head>
<body style="margin:0;padding:0;background:${C.wall};">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:${C.wall};">${w.preheader(f.code)}${"&nbsp;&zwnj;".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.wall};">
<tr><td class="out" align="center" style="padding:32px 16px 48px;font-family:${FONT};">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="padding:0 8px 20px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="44" valign="middle"><img src="${f.siteUrl}/email/logo.png" width="36" alt="Suaipe" style="width:36px;height:auto;font-size:15px;font-weight:700;color:${C.night};"/></td>
    <td align="right" valign="middle" style="font-size:15px;line-height:20px;color:${C.slate};">${shop}</td>
  </tr></table>
</td></tr>
<tr><td style="padding:0 0 4px;background:${C.paper};border-radius:24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${row(`<h1 style="margin:0 0 12px;font-size:32px;line-height:38px;font-weight:700;letter-spacing:-0.02em;color:${C.night};">${name ? `${w.hello} ${name},<br/>` : ""}<span class="f-header_title">${f.tpl.header_title}</span></h1>
  <p class="f-header_subtitle" style="margin:0;font-size:17px;line-height:26px;color:${C.slate};">${f.tpl.header_subtitle}</p>`, "padding-top:40px;")}
${row(`${image ? `<img src="${image}" alt="${product}" width="460" style="width:100%;max-width:460px;height:auto;max-height:320px;object-fit:contain;margin:0 auto 20px;"/>` : ""}
  <p style="margin:0;font-size:22px;line-height:28px;font-weight:700;color:${C.night};">${product}</p>
  ${price ? `<p style="margin:4px 0 0;font-size:22px;line-height:28px;color:${C.night};">${price}</p>` : ""}
  <p style="margin:8px 0 0;font-size:15px;line-height:22px;color:${C.slate};">${f.pct}% ${w.compatibility} · ${badge}</p>`)}
${row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-radius:20px;background:${C.blue};background:linear-gradient(135deg,#1E7BF2,#0A48D8 55%,#0A36B0);"><tr><td style="padding:28px 24px 26px;text-align:center;color:#ffffff;">
    ${off > 0 ? `<p class="off" style="margin:0 0 18px;font-size:44px;line-height:48px;font-weight:700;letter-spacing:-0.02em;">${off}% <span style="font-size:22px;font-weight:600;letter-spacing:0;">${w.discount}</span></p>` : ""}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:14px 8px 16px;border-radius:14px;background:#ffffff;text-align:center;">
      <p style="margin:0 0 4px;font-size:13px;line-height:18px;color:${C.slate};">${w.yourCode}</p>
      <p class="code" style="margin:0;font-size:28px;line-height:34px;font-weight:700;letter-spacing:0.03em;color:${C.night};font-family:'SF Mono',Menlo,Consolas,'Courier New',monospace;white-space:nowrap;">${f.code}</p>
    </td></tr></table>
    <p style="margin:14px 0 0;font-size:15px;line-height:22px;text-wrap:balance;">${w.terms}</p>
  </td></tr></table>`)}
${row(`${heading(w.howTo)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${w.steps.map(([title, sub], i) => { const pad = `${i ? 12 : 0}px 0 ${i < w.steps.length - 1 ? 12 : 0}px`; return `<tr><td width="36" valign="top" style="padding:${pad};font-size:20px;line-height:20px;font-weight:700;color:${C.blue};${i ? `border-top:1px solid ${C.line};` : ""}">${i + 1}</td><td style="padding:${pad};${i ? `border-top:1px solid ${C.line};` : ""}"><p style="margin:0;font-size:16px;line-height:22px;font-weight:600;color:${C.night};">${title}</p><p style="margin:2px 0 0;font-size:15px;line-height:22px;color:${C.slate};">${sub}</p></td></tr>`; }).join("\n")}
</table>`)}
${note ? row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:20px 24px;border-radius:16px;background:${C.wall};font-size:16px;line-height:24px;color:${C.night};"><span class="f-note">${note}</span><br/><span style="font-size:15px;color:${C.slate};">${shop}</span></td></tr></table>`) : ""}
${video ? row(`<a href="${video}" target="_blank" style="display:block;text-decoration:none;color:${C.blue};">
  ${clip ? `<img src="https://img.youtube.com/vi/${clip}/hqdefault.jpg" class="clip" alt="" width="520" height="292" style="width:100%;height:auto;max-height:292px;object-fit:cover;border-radius:16px;margin:0 0 14px;"/>` : ""}
  <span style="font-size:17px;line-height:24px;font-weight:600;">&#9654;&#xFE0E; ${w.video}</span><br/><span style="font-size:15px;line-height:22px;color:${C.slate};">${w.videoSub}</span></a>`) : ""}
${f.faq.length ? row(`${heading(w.faq)}${f.faq.map(({ q, a }, i) => `<div style="padding:${i ? 14 : 0}px 0 ${i < f.faq.length - 1 ? 14 : 0}px;${i ? `border-top:1px solid ${C.line};` : ""}"><p style="margin:0 0 4px;font-size:16px;line-height:22px;font-weight:600;color:${C.night};">${escHtml(q)}</p><p style="margin:0;font-size:15px;line-height:23px;color:${C.slate};">${escHtml(a)}</p></div>`).join("")}`) : ""}
</table>
</td></tr>
<tr><td class="pad" style="padding:28px 24px 0;text-align:center;text-wrap:balance;font-size:13px;line-height:20px;color:${C.slate};">
  <p class="f-footer_store_name" style="margin:0 0 10px;font-size:15px;font-weight:600;color:${C.night};">${shop}</p>
  <p style="margin:0 0 10px;">${w.codeExpiry}<br/>${w.received}</p>
  ${f.email ? `<p style="margin:0 0 10px;">${w.sentTo} ${fullName ? `${fullName}, ` : ""}<span style="word-break:break-word;">${escHtml(f.email)}</span></p>` : ""}
  <p style="margin:0;"><a href="${f.siteUrl}/privacy?lang=${f.lang}" style="color:${C.slate};text-decoration:underline;">${w.privacy}</a>${shop === "Suaipe" ? "" : "<br/>Powered by Suaipe"}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

// Supabase Edge Function — triggered by Database Webhook on quiz_sessions INSERT
// Generates a unique discount code, sends the match email via Brevo,
// then updates the session row with the code and email_sent = true.
// Deploy: supabase functions deploy on-session-created
//
// Required secrets (set via Supabase Dashboard → Edge Functions → Secrets):
//   BREVO_API_KEY             — from brevo.com
//   SUPABASE_URL              — auto-injected by Supabase runtime
//   SUPABASE_SERVICE_ROLE_KEY — auto-injected by Supabase runtime

import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BREVO_KEY        = Deno.env.get("BREVO_API_KEY") ?? "";
const SUPABASE_URL     = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY      = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ALLOWED_ORIGIN   = Deno.env.get("ALLOWED_ORIGIN") ?? "";
const SHEETS_WEBHOOK   = Deno.env.get("GOOGLE_SHEETS_WEBHOOK_URL") ?? "";
// Shared secret for the Supabase Database Webhook. When set, the function
// rejects requests that don't carry a matching x-webhook-secret header.
// Leave unset only for local development — production must always set this.
const WEBHOOK_SECRET   = Deno.env.get("WEBHOOK_SECRET") ?? "";
// The clock of the CRM sheet's date column (the server runs on UTC)
const SHEETS_TIMEZONE  = Deno.env.get("SHEETS_TIMEZONE") || "Europe/Rome";
const EMAIL_SENDER     = Deno.env.get("EMAIL_SENDER") ?? "noreply@suaipe.app";
// Where a customer's "Reply" goes. Defaults to the sender (a verified, monitored-or-noreply mailbox of
// YOUR domain) — it used to be hard-coded to the product's own domain.
const EMAIL_REPLY_TO   = Deno.env.get("EMAIL_REPLY_TO") ?? EMAIL_SENDER;
// Deployed site origin used to absolutise root-relative product images
// ("/products/x.png") for the email. Defaults to the production Vercel domain;
// override with the SITE_URL secret if the deployment domain changes.
const SITE_URL         = (Deno.env.get("SITE_URL") ?? "https://suaipe.vercel.app").replace(/\/+$/, "");

if (!WEBHOOK_SECRET) {
  console.error("[on-session-created] WEBHOOK_SECRET is NOT set — the function will REJECT every request until it is configured.");
}

// Constant-time comparison to avoid timing oracles on the shared secret.
function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length; // no early return: the length is not to be told either
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

// Comma-separated list of emails that bypass the 1-email-per-hour rate limit.
// Set via Supabase secret WHITELIST_EMAILS. Remove when testing is complete.
const WHITELIST_EMAILS = new Set(
  (Deno.env.get("WHITELIST_EMAILS") ?? "").split(",")
    .map((e) => e.trim().toLowerCase()).filter(Boolean)
);

// Suaipe palette — electric-blue → cyan as the brand axis, mint for success.
// `accent` / `accentDeep` form the brand gradient used wherever the legacy
// orange/orange-red pair lived (CTA bars, code box, step numbers, barcode).
const C = {
  bg:         "#0d1228",
  card:       "#151d47",
  cardAlt:    "#1a2550",
  cardHeader: "#101628",
  border:     "#2a3a68",
  fg:         "#f0f4ff",
  muted:      "#7a8fbb",
  accent:     "#3b82f6",
  accentDeep: "#1e40af",
  mint:       "#5eead4",
  cyan:       "#22d3ee",
  blue:       "#3b82f6",
  indigo:     "#6366f1",
} as const;

function matchColor(pct: number): string {
  if (pct >= 90) return C.mint;
  if (pct >= 80) return C.cyan;
  if (pct >= 65) return C.blue;
  return C.indigo;
}

function matchBadgeLabel(pct: number, labels: readonly [string, string, string, string]): string {
  return labels[pct >= 90 ? 0 : pct >= 80 ? 1 : pct >= 65 ? 2 : 3];
}

// ⚠ Synced copy — kept in lockstep with src/lib/validators.ts (Deno can't
// import from the Vite src/ tree). Unit tests live in
// src/__tests__/validators.test.ts and lock the expected behaviour.
function youtubeId(url: string): string | null {
  // Covers: youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID,
  // youtube.com/embed/ID, youtube-nocookie.com/embed/ID
  const m = url.match(/(?:v=|youtu\.be\/|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

// Format: SUP-XXXXXXXX## — 8 uppercase hex chars (4 random bytes, 2^32 space, so
// enumeration is impractical) + the 2-digit discount % for at-a-glance readability.
// Kept INLINE so this Edge Function is a single self-contained file (easy to deploy
// from the Supabase Dashboard). It is the tested reference in
// supabase/functions/_shared/discountCode.ts (src/__tests__/discountCode.test.ts) —
// keep the two in sync if you ever change the format.
function genDiscountCode(discountPct: number): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `SUP-${hex}${String(clampDiscountPercent(discountPct)).padStart(2, "0")}`;
}

// The discount is whatever the STORE configured for the product — never a number the browser
// sent: the row's discount_percent arrives from the public anon key, so anyone could ask for 90 %.
// Tested reference: supabase/functions/_shared/discountCode.ts (keep in lockstep).
const DEFAULT_DISCOUNT_PERCENT = 5;
const MAX_DISCOUNT_PERCENT = 99; // the code carries it in two digits
function clampDiscountPercent(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  if (!Number.isFinite(n)) return DEFAULT_DISCOUNT_PERCENT;
  return Math.min(MAX_DISCOUNT_PERCENT, Math.max(0, Math.round(n)));
}

// A value that is safe to write into a spreadsheet cell: a first name of `=IMPORTXML(...)` would
// otherwise run as a formula inside the CRM sheet. Tested reference: _shared/discountCode.ts.
function sheetsSafe(value: unknown, max = 500): string {
  const text = String(value ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

// The name goes into the subject and the greeting of a mail sent by the SHOP to an address that anyone holding the public key may
// choose. It is therefore a name and nothing else: no links, digits or symbols, and never long enough to be a message.
function personName(value: unknown): string {
  return String(value ?? "").normalize("NFC").replace(/https?:\/\/\S*|www\.\S*|\S+\.\w{2,}\/\S*/gi, " ").replace(/[^\p{L}\p{M}'’.\- ]+/gu, " ").replace(/\.(?=\S)/g, " ").trim().split(/\s+/).slice(0, 4).join(" ").slice(0, 40).trim();
}

// ⚠ Synced copy — kept in lockstep with src/lib/validators.ts. Tests in
// src/__tests__/validators.test.ts cover both code paths.
const STORE_ID_RE = /^[a-z0-9][a-z0-9-]{1,49}$/;
function isValidStoreId(id: unknown): boolean {
  return typeof id === "string" && STORE_ID_RE.test(id);
}

const BARCODE_RECTS = [
  [2,3,.55],[7,1,.80],[10,4,.50],[16,2,.70],[20,5,.55],[27,1,.85],[30,3,.50],
  [36,2,.70],[40,4,.55],[47,1,.85],[50,6,.50],[58,2,.70],[62,3,.55],[68,1,.85],
  [71,4,.50],[78,2,.70],[83,5,.55],[90,1,.85],[93,3,.50],[98,4,.70],[105,2,.55],
  [109,1,.85],[113,5,.50],[121,2,.70],[125,3,.55],[131,1,.85],[134,4,.50],
  [141,2,.70],[146,6,.55],[155,1,.85],[158,3,.50],[163,2,.70],[168,4,.55],
  [175,1,.85],[178,5,.50],[186,2,.70],[190,3,.55],[196,2,.80],
] as const;

function barcodesvg(color: string): string {
  const rects = BARCODE_RECTS.map(([x,w,o]) =>
    `<rect x="${x}" y="0" width="${w}" height="30" fill="${color}" opacity="${o}"/>`
  ).join("");
  return `<svg width="200" height="30" viewBox="0 0 200 30" xmlns="http://www.w3.org/2000/svg">${rects}</svg>`;
}

function escHtml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ⚠ Synced copy of toAbsoluteAssetUrl() from src/lib/validators.ts (Deno can't
// import from src/). Accepts absolute https URLs as-is, resolves root-relative
// "/products/x.png" against SITE_URL, rejects everything else. Defence-in-depth
// for any relative image stored in custom_products.image_url — the kiosk now
// also absolutises at claim time. Tests: src/__tests__/validators.test.ts.
function safeUrl(url: string): string {
  const u = String(url).trim();
  if (/^https:\/\//i.test(u)) return u;
  if (/^\/[^/]/.test(u)) return SITE_URL + u;
  return "";
}

function progressHtml(pct: number, color: string, muted: string, compatLabel = "COMPATIBILITÀ"): string {
  const filled = Math.round(pct / 10);
  const dots = '●'.repeat(filled) + '○'.repeat(10 - filled);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td style="text-align:center;padding:0;">
      <p style="margin:0;font-size:72px;font-weight:900;color:${color};line-height:1;font-family:Arial,Helvetica,sans-serif;mso-line-height-rule:exactly;">${pct}<span style="font-size:36px;font-weight:900;">%</span></p>
      <p style="margin:8px 0 6px;font-size:9px;font-weight:700;color:${muted};letter-spacing:0.28em;text-transform:uppercase;font-family:Arial,Helvetica,sans-serif;text-align:center;">${compatLabel}</p>
      <p style="margin:0;font-size:20px;letter-spacing:4px;color:${color};text-align:center;font-family:Arial,Helvetica,sans-serif;">${dots}</p>
  </td></tr></table>`;
}

interface EmailTpl {
  sender_name: string;
  subject_template: string;
  header_title: string;
  header_subtitle: string;
  footer_store_name: string;
}

type Lang = "it" | "en" | "pt" | "es" | "fr";

const EMAIL_I18N: Record<Lang, {
  htmlLang: string;
  preheader: (pct: number, code: string) => string;
  compatibility: string;
  productSection: string;
  codeSection: string;
  insertAtCheckout: string;
  specialDiscount: string;
  hrs24: string;
  inStore: string;
  oneUse: string;
  discountTicket: string;
  howToRedeem: string;
  step1Title: string; step1Sub: string;
  step2Title: string; step2Sub: string;
  step3Title: string; step3Sub: string;
  actionRequired: string;
  saveEmail: string; saveEmailSub: string;
  within24h: string; within24hSub: string;
  visitStore: string; visitStoreSub: string;
  faqSection: string;
  imagesNote: string;
  gdpr: string;
  receivedNote: string;
  codeExpiry: string;
  title: string;
  hello: string;
  yourProduct: string;
  /** the badge under the percentage: from 90, from 80, from 65, below */
  badges: readonly [string, string, string, string];
  checkedOn: string;
  videoTitle: string; videoSub: string; videoAlt: string;
  sentTo: string;
}> = {
  it: {
    htmlLang: "it",
    preheader: (pct, code) => `🎉 ${pct}% di compatibilità — Il tuo codice ${code} scade in 24 ore!`,
    compatibility: "COMPATIBILITÀ",
    productSection: "── IL TUO GADGET IDEALE ──",
    codeSection: "IL TUO CODICE SCONTO ESCLUSIVO",
    insertAtCheckout: "Inserisci al checkout",
    specialDiscount: "SCONTO SPECIALE",
    hrs24: "✓ 24 ore", inStore: "🏪 In negozio", oneUse: "1️⃣ Un uso",
    discountTicket: "Biglietto Sconto",
    howToRedeem: "COME RISCUOTERE LO SCONTO",
    step1Title: "Mostra l'email", step1Sub: "Al consulente in negozio",
    step2Title: "Scegli il prodotto", step2Sub: "Il tuo match o qualsiasi altro",
    step3Title: "Applica il codice", step3Sub: "Al checkout — sconto immediato",
    actionRequired: "AZIONE RICHIESTA",
    saveEmail: "Salva l'email", saveEmailSub: "Avrai il codice a portata di mano",
    within24h: "Entro 24 ore", within24hSub: "Il codice scade presto",
    visitStore: "Vieni in store", visitStoreSub: "Mostra al consulente",
    faqSection: "DOMANDE FREQUENTI",
    imagesNote: "Le immagini non si caricano? Clicca <strong style=\"color:#f0f4ff;\">&ldquo;Mostra immagini&rdquo;</strong> in cima all&rsquo;email per visualizzare il prodotto e il video del consulente.",
    gdpr: "Dati crittografati · Conformità GDPR",
    receivedNote: "Hai ricevuto questa email perché hai partecipato a Suaipe in negozio.",
    codeExpiry: "Il codice sconto è valido 24 ore dalla ricezione.",
    title: "Il tuo match Suaipe", hello: "Ciao", yourProduct: "Il tuo prodotto",
    badges: ["MATCH PERFETTO", "OTTIMO MATCH", "BUON MATCH", "MATCH TROVATO"],
    checkedOn: "Compatibilità verificata su 8 categorie",
    videoTitle: "Guarda la presentazione del consulente", videoSub: "30 secondi per scoprire tutto sul tuo prodotto", videoAlt: "Video del consulente",
    sentTo: "Inviato a",
  },
  en: {
    htmlLang: "en",
    preheader: (pct, code) => `🎉 ${pct}% compatibility — Your code ${code} expires in 24 hours!`,
    compatibility: "COMPATIBILITY",
    productSection: "── YOUR IDEAL GADGET ──",
    codeSection: "YOUR EXCLUSIVE DISCOUNT CODE",
    insertAtCheckout: "Use at checkout",
    specialDiscount: "SPECIAL DISCOUNT",
    hrs24: "✓ 24 hours", inStore: "🏪 In store", oneUse: "1️⃣ One use",
    discountTicket: "Discount Ticket",
    howToRedeem: "HOW TO REDEEM YOUR DISCOUNT",
    step1Title: "Show the email", step1Sub: "To the store consultant",
    step2Title: "Choose the product", step2Sub: "Your match or any other",
    step3Title: "Apply the code", step3Sub: "At checkout — instant discount",
    actionRequired: "ACTION REQUIRED",
    saveEmail: "Save the email", saveEmailSub: "Keep the code handy",
    within24h: "Within 24 hours", within24hSub: "The code expires soon",
    visitStore: "Visit the store", visitStoreSub: "Show to the consultant",
    faqSection: "FREQUENTLY ASKED QUESTIONS",
    imagesNote: "Images not loading? Click <strong style=\"color:#f0f4ff;\">&ldquo;Show images&rdquo;</strong> at the top of the email to display the product and consultant video.",
    gdpr: "Encrypted data · GDPR compliant",
    receivedNote: "You received this email because you participated in Suaipe in store.",
    codeExpiry: "The discount code is valid for 24 hours from receipt.",
    title: "Your Suaipe match", hello: "Hi", yourProduct: "Your product",
    badges: ["PERFECT MATCH", "GREAT MATCH", "GOOD MATCH", "MATCH FOUND"],
    checkedOn: "Compatibility checked across 8 categories",
    videoTitle: "Watch the consultant's presentation", videoSub: "30 seconds to discover everything about your product", videoAlt: "Consultant video",
    sentTo: "Sent to",
  },
  pt: {
    htmlLang: "pt",
    preheader: (pct, code) => `🎉 ${pct}% de compatibilidade — O seu código ${code} expira em 24 horas!`,
    compatibility: "COMPATIBILIDADE",
    productSection: "── O SEU GADGET IDEAL ──",
    codeSection: "O SEU CÓDIGO DE DESCONTO EXCLUSIVO",
    insertAtCheckout: "Use no checkout",
    specialDiscount: "DESCONTO ESPECIAL",
    hrs24: "✓ 24 horas", inStore: "🏪 Na loja", oneUse: "1️⃣ Um uso",
    discountTicket: "Bilhete de Desconto",
    howToRedeem: "COMO RESGATAR O DESCONTO",
    step1Title: "Mostre o email", step1Sub: "Ao consultor na loja",
    step2Title: "Escolha o produto", step2Sub: "O seu match ou qualquer outro",
    step3Title: "Aplique o código", step3Sub: "No checkout — desconto imediato",
    actionRequired: "AÇÃO NECESSÁRIA",
    saveEmail: "Guarde o email", saveEmailSub: "Terá o código sempre à mão",
    within24h: "Nas próximas 24 horas", within24hSub: "O código expira em breve",
    visitStore: "Visite a loja", visitStoreSub: "Mostre ao consultor",
    faqSection: "PERGUNTAS FREQUENTES",
    imagesNote: "Imagens não carregam? Clique em <strong style=\"color:#f0f4ff;\">&ldquo;Mostrar imagens&rdquo;</strong> no topo do email para visualizar o produto e o vídeo do consultor.",
    gdpr: "Dados encriptados · Conformidade GDPR",
    receivedNote: "Recebeu este email porque participou no Suaipe na loja.",
    codeExpiry: "O código de desconto é válido por 24 horas após a receção.",
    title: "O seu match Suaipe", hello: "Olá", yourProduct: "O seu produto",
    badges: ["MATCH PERFEITO", "ÓTIMO MATCH", "BOM MATCH", "MATCH ENCONTRADO"],
    checkedOn: "Compatibilidade verificada em 8 categorias",
    videoTitle: "Veja a apresentação do consultor", videoSub: "30 segundos para descobrir tudo sobre o seu produto", videoAlt: "Vídeo do consultor",
    sentTo: "Enviado para",
  },
  es: {
    htmlLang: "es",
    preheader: (pct, code) => `🎉 ${pct}% de compatibilidad — Tu código ${code} expira en 24 horas!`,
    compatibility: "COMPATIBILIDAD",
    productSection: "── TU GADGET IDEAL ──",
    codeSection: "TU CÓDIGO DE DESCUENTO EXCLUSIVO",
    insertAtCheckout: "Usa en el checkout",
    specialDiscount: "DESCUENTO ESPECIAL",
    hrs24: "✓ 24 horas", inStore: "🏪 En tienda", oneUse: "1️⃣ Un uso",
    discountTicket: "Vale Descuento",
    howToRedeem: "CÓMO CANJEAR TU DESCUENTO",
    step1Title: "Muestra el email", step1Sub: "Al consultor en tienda",
    step2Title: "Elige el producto", step2Sub: "Tu match o cualquier otro",
    step3Title: "Aplica el código", step3Sub: "Al pagar — descuento inmediato",
    actionRequired: "ACCIÓN REQUERIDA",
    saveEmail: "Guarda el email", saveEmailSub: "Tendrás el código a mano",
    within24h: "Dentro de 24 horas", within24hSub: "El código expira pronto",
    visitStore: "Visita la tienda", visitStoreSub: "Muéstraselo al consultor",
    faqSection: "PREGUNTAS FRECUENTES",
    imagesNote: "¿Las imágenes no cargan? Haz clic en <strong style=\"color:#f0f4ff;\">&ldquo;Mostrar imágenes&rdquo;</strong> en la parte superior del email.",
    gdpr: "Datos cifrados · Cumplimiento GDPR",
    receivedNote: "Recibiste este email porque participaste en Suaipe en tienda.",
    codeExpiry: "El código de descuento es válido 24 horas desde la recepción.",
    title: "Tu match Suaipe", hello: "Hola", yourProduct: "Tu producto",
    badges: ["MATCH PERFECTO", "GRAN MATCH", "BUEN MATCH", "MATCH ENCONTRADO"],
    checkedOn: "Compatibilidad verificada en 8 categorías",
    videoTitle: "Mira la presentación del consultor", videoSub: "30 segundos para descubrirlo todo sobre tu producto", videoAlt: "Vídeo del consultor",
    sentTo: "Enviado a",
  },
  fr: {
    htmlLang: "fr",
    preheader: (pct, code) => `🎉 ${pct}% de compatibilité — Votre code ${code} expire dans 24 heures !`,
    compatibility: "COMPATIBILITÉ",
    productSection: "── VOTRE GADGET IDÉAL ──",
    codeSection: "VOTRE CODE DE RÉDUCTION EXCLUSIF",
    insertAtCheckout: "À utiliser au paiement",
    specialDiscount: "RÉDUCTION SPÉCIALE",
    hrs24: "✓ 24 heures", inStore: "🏪 En boutique", oneUse: "1️⃣ Un usage",
    discountTicket: "Bon de Réduction",
    howToRedeem: "COMMENT UTILISER VOTRE RÉDUCTION",
    step1Title: "Montrez l'email", step1Sub: "Au conseiller en boutique",
    step2Title: "Choisissez le produit", step2Sub: "Votre match ou un autre",
    step3Title: "Appliquez le code", step3Sub: "Au paiement — réduction immédiate",
    actionRequired: "ACTION REQUISE",
    saveEmail: "Sauvegardez l'email", saveEmailSub: "Gardez le code à portée de main",
    within24h: "Dans les 24 heures", within24hSub: "Le code expire bientôt",
    visitStore: "Venez en boutique", visitStoreSub: "Montrez-le au conseiller",
    faqSection: "FOIRE AUX QUESTIONS",
    imagesNote: "Images non chargées ? Cliquez sur <strong style=\"color:#f0f4ff;\">&ldquo;Afficher les images&rdquo;</strong> en haut de l'email.",
    gdpr: "Données chiffrées · Conformité RGPD",
    receivedNote: "Vous avez reçu cet email car vous avez participé à Suaipe en boutique.",
    codeExpiry: "Le code de réduction est valable 24 heures après réception.",
    title: "Votre match Suaipe", hello: "Bonjour", yourProduct: "Votre produit",
    badges: ["MATCH PARFAIT", "EXCELLENT MATCH", "BON MATCH", "MATCH TROUVÉ"],
    checkedOn: "Compatibilité vérifiée sur 8 catégories",
    videoTitle: "Regardez la présentation du conseiller", videoSub: "30 secondes pour tout découvrir sur votre produit", videoAlt: "Vidéo du conseiller",
    sentTo: "Envoyé à",
  },
};

// What an e-mail says where the manager's template has no row or an empty field — the same texts as src/components/manager/EmailTemplateTab.tsx
const TEMPLATE_DEFAULTS: Record<Lang, EmailTpl & { customer: string }> = {
  it: { customer: "Cliente", sender_name: "Suaipe Shop", footer_store_name: "Suaipe", subject_template: "{{nome}}, il tuo match è {{pct}}% — Codice sconto valido 24h ⏰", header_title: "Abbiamo trovato il tuo match!", header_subtitle: "Il nostro algoritmo ha analizzato le tue risposte e ha selezionato il gadget perfetto per il tuo stile di vita." },
  en: { customer: "Hello", sender_name: "Suaipe Shop", footer_store_name: "Suaipe", subject_template: "{{nome}}, your match is {{pct}}% — Discount code valid 24h ⏰", header_title: "We found your match!", header_subtitle: "Our algorithm analysed your answers and selected the perfect gadget for your lifestyle." },
  fr: { customer: "Bonjour", sender_name: "Suaipe Shop", footer_store_name: "Suaipe", subject_template: "{{nome}}, votre match est de {{pct}}% — Code de réduction valable 24h ⏰", header_title: "Nous avons trouvé votre match !", header_subtitle: "Notre algorithme a analysé vos réponses et a sélectionné le gadget parfait pour votre style de vie." },
  es: { customer: "Hola", sender_name: "Suaipe Shop", footer_store_name: "Suaipe", subject_template: "{{nome}}, tu match es {{pct}}% — Código de descuento válido 24h ⏰", header_title: "¡Encontramos tu match!", header_subtitle: "Nuestro algoritmo analizó tus respuestas y seleccionó el gadget perfecto para tu estilo de vida." },
  pt: { customer: "Olá", sender_name: "Suaipe Shop", footer_store_name: "Suaipe", subject_template: "{{nome}}, o seu match é {{pct}}% — Código de desconto válido 24h ⏰", header_title: "Encontrámos o seu match!", header_subtitle: "O nosso algoritmo analisou as suas respostas e selecionou o gadget perfeito para o seu estilo de vida." },
};

function buildEmail(record: Record<string, unknown>, code: string, faq: Array<{ q: string; a: string }>, tpl?: EmailTpl): string {
  const lang = (String(record.language ?? "it") as Lang);
  const i18n = EMAIL_I18N[lang] ?? EMAIL_I18N.it;
  // header_title / header_subtitle are editable rich-text fields from /manager
  // and intentionally contain inline HTML (<strong>, <em>, <span style>). They are
  // interpolated raw — do NOT wrap in escHtml. Authoring is gated by PIN auth and
  // email clients sandbox <script>/event handlers, so the XSS surface is minimal.
  const headerTitle    = tpl?.header_title    ?? "Abbiamo trovato il tuo match!";
  const headerSubtitle = tpl?.header_subtitle ?? "Il nostro algoritmo ha analizzato le tue risposte e ha selezionato il <strong style=\"color:#f0f4ff;\">gadget perfetto per il tuo stile di vita</strong>.";
  const footerName     = tpl?.footer_store_name ?? "Suaipe";
  const nome         = escHtml(String(record.nome    ?? "").trim());
  const cognome      = escHtml(String(record.cognome ?? "").trim());
  const pct          = Number(record.match_percent ?? 0);
  const productName  = escHtml(String(record.product_name  || i18n.yourProduct));
  const productPrice = escHtml(String(record.product_price ?? ""));
  // Keep raw URLs for YouTube ID extraction, then HTML-escape for use in attributes.
  const productImageRaw = safeUrl(String(record.product_image ?? ""));
  const productVideoRaw = safeUrl(String(record.product_video ?? ""));
  const productImage = escHtml(productImageRaw);
  const productVideo = escHtml(productVideoRaw);
  const ringColor      = matchColor(pct);
  const badgeLabel     = matchBadgeLabel(pct, i18n.badges);
  const fullName       = [nome, cognome].filter(Boolean).join(" ");
  const recipientEmail = escHtml(String(record.email ?? ""));
  const vidId          = productVideoRaw ? youtubeId(productVideoRaw) : null;
  const thumbUrl       = vidId ? `https://img.youtube.com/vi/${vidId}/maxresdefault.jpg` : null;

  return `<!DOCTYPE html>
<html lang="${i18n.htmlLang}" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <meta name="color-scheme" content="dark"/>
  <title>${i18n.title}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700;800&display=swap');
    body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
    table,td{mso-table-lspace:0pt;mso-table-rspace:0pt}
    img{-ms-interpolation-mode:bicubic;border:0;outline:none;text-decoration:none;display:block}
    body{margin:0!important;padding:0!important;background-color:${C.bg}}
    a{color:${C.accent};text-decoration:none}
    @media only screen and (max-width:620px){
      .wrapper{width:100%!important;border-radius:0!important}
      .step-col{display:block!important;width:100%!important;text-align:center!important;
                padding:12px 20px!important;border-right:none!important;border-bottom:1px solid #2a3a68!important}
      .step-col:last-child{border-bottom:none!important}
      .hide-mobile{display:none!important;max-height:0!important;overflow:hidden!important}
      .product-name-td{display:block!important;width:100%!important}
      .product-badge-td{display:block!important;width:100%!important;text-align:center!important;padding:8px 0 0!important}
      h1{font-size:22px!important}
      .code{font-size:24px!important;letter-spacing:0!important}
      .code-td{padding-left:4px!important;padding-right:4px!important}
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:${C.bg};font-family:'Space Grotesk',Arial,Helvetica,sans-serif;">

<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;color:${C.bg};line-height:1px;">
  ${i18n.preheader(pct, code)}
  &nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
</div>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${C.bg};">
<tr><td align="center" style="padding:28px 12px 52px;">
<table class="wrapper" role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"
       style="max-width:600px;width:100%;border-radius:20px;border:1px solid ${C.border};box-shadow:0 32px 80px rgba(0,0,0,0.7);">

  <tr><td height="4" style="background:${C.accent};background:linear-gradient(90deg,${C.accent},${C.accentDeep},${C.accent});font-size:0;line-height:0;border-radius:20px 20px 0 0;">&nbsp;</td></tr>

  <tr>
    <td style="background:${C.cardHeader};padding:36px 40px 32px;text-align:center;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
        <tr><td style="background:${C.accent};background:linear-gradient(135deg,${C.accent},${C.accentDeep});border-radius:10px;padding:7px 22px;">
          <span style="font-size:13px;font-weight:800;letter-spacing:0.22em;text-transform:uppercase;color:#fff;">SUAIPE</span>
        </td></tr>
      </table>
      <h1 style="margin:22px 0 8px;font-size:30px;font-weight:800;color:${C.fg};line-height:1.15;letter-spacing:-0.01em;">
        ${nome ? `${i18n.hello} <span style="color:${C.accent};">${nome}</span>,<br/>${headerTitle}` : headerTitle}
      </h1>
      <p style="margin:0;font-size:15px;color:${C.muted};line-height:1.6;">${headerSubtitle}</p>
    </td>
  </tr>

  <tr>
    <td style="background:${C.card};padding:40px 40px 36px;text-align:center;border-top:1px solid ${C.border};">
      ${progressHtml(pct, ringColor, C.muted, i18n.compatibility)}
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:18px auto 0;">
        <tr><td style="background:${ringColor}22;border:1.5px solid ${ringColor}66;border-radius:999px;padding:7px 22px;">
          <span style="font-size:12px;font-weight:700;color:${ringColor};letter-spacing:0.12em;">${badgeLabel}</span>
        </td></tr>
      </table>
      <p style="margin:14px 0 0;font-size:13px;color:${C.muted};line-height:1.5;">${i18n.checkedOn}</p>
    </td>
  </tr>

  <tr>
    <td style="background:${C.card};padding:0;border-top:1px solid ${C.border};">
      <p style="margin:0;padding:22px 32px 14px;font-size:10px;font-weight:700;letter-spacing:0.28em;text-transform:uppercase;color:${C.muted};text-align:center;">${i18n.productSection}</p>
      ${productImage
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
             <tr><td style="padding:0 24px;">
               <img src="${productImage}" alt="${productName}" width="552"
                    style="width:100%;height:230px;object-fit:contain;object-position:center;background:#ffffff;border-radius:14px;border:1px solid ${C.border};display:block;"/>
             </td></tr>
           </table>`
        : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
             <tr><td style="padding:0 24px;">
               <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                 <tr><td style="background:${C.cardHeader};height:160px;text-align:center;vertical-align:middle;border-radius:14px;border:1px solid ${C.border};">
                   <span style="font-size:64px;line-height:1;">📦</span>
                 </td></tr>
               </table>
             </td></tr>
           </table>`}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td style="padding:20px 32px 28px;">
          <h2 style="margin:0 0 6px;font-size:22px;font-weight:800;color:${C.fg};line-height:1.2;letter-spacing:-0.01em;">${productName}</h2>
          ${productPrice ? `<p style="margin:0;font-size:26px;font-weight:700;color:${C.accent};line-height:1;">${productPrice}</p>` : ""}
        </td></tr>
      </table>
    </td>
  </tr>

  <tr>
    <td style="background:${C.card};padding:28px 24px 32px;border-top:1px solid ${C.border};">
      <p style="margin:0 0 16px;font-size:10px;font-weight:700;letter-spacing:0.28em;text-transform:uppercase;color:${C.muted};text-align:center;">${i18n.codeSection}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
             style="border-radius:16px;border:2px solid ${C.accent};box-shadow:0 8px 48px rgba(59,130,246,0.35);">
        <tr>
          <td style="background:${C.accent};background:linear-gradient(90deg,${C.accent},${C.accentDeep},${C.accent});padding:11px 24px;border-radius:14px 14px 0 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="font-size:12px;font-weight:800;color:#fff;letter-spacing:0.14em;">${i18n.specialDiscount}</td>
                <td align="right" style="font-size:9px;font-weight:700;color:rgba(255,255,255,0.8);letter-spacing:0.1em;">${escHtml(footerName)}</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td class="code-td" style="background:${C.cardHeader};padding:30px 12px 26px;text-align:center;">
            <p style="margin:0 0 10px;font-size:10px;font-weight:700;color:${C.accent};letter-spacing:0.24em;text-transform:uppercase;">${i18n.insertAtCheckout}</p>
            <p class="code" style="margin:0 0 18px;font-size:28px;font-weight:900;color:${C.fg};font-family:'Courier New',Courier,monospace;letter-spacing:0.06em;line-height:1;white-space:nowrap;">${code}</p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
              <tr>
                <td style="background:${C.accent};border-radius:999px;padding:5px 10px;white-space:nowrap;">
                  <span style="font-size:10px;font-weight:700;color:#fff;display:inline-block;white-space:nowrap;">${i18n.hrs24}</span>
                </td>
                <td width="6">&nbsp;</td>
                <td style="background:${C.cardAlt};border:1px solid ${C.border};border-radius:999px;padding:5px 10px;white-space:nowrap;">
                  <span style="font-size:10px;font-weight:600;color:${C.fg};display:inline-block;white-space:nowrap;">${i18n.inStore}</span>
                </td>
                <td width="6">&nbsp;</td>
                <td style="background:${C.cardAlt};border:1px solid ${C.border};border-radius:999px;padding:5px 10px;white-space:nowrap;">
                  <span style="font-size:10px;font-weight:600;color:${C.fg};display:inline-block;white-space:nowrap;">${i18n.oneUse}</span>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="background:${C.cardHeader};padding:0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr><td style="border-top:2px dashed ${C.border};height:0;">&nbsp;</td></tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="background:${C.cardHeader};padding:12px 28px 14px;text-align:center;border-radius:0 0 14px 14px;">
            ${barcodesvg(C.accent)}
            <p style="margin:5px 0 0;font-size:8px;color:${C.muted};letter-spacing:0.12em;text-transform:uppercase;">${i18n.discountTicket}</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <tr>
    <td style="background:${C.cardAlt};padding:28px 24px;border-top:1px solid ${C.border};">
      <p style="margin:0 0 20px;font-size:10px;font-weight:700;letter-spacing:0.28em;text-transform:uppercase;color:${C.muted};text-align:center;">${i18n.howToRedeem}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="44" valign="middle" style="width:44px;padding:0;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="44" height="44" align="center" valign="middle" style="width:44px;height:44px;min-width:44px;border-radius:22px;background:linear-gradient(135deg,${C.accent},${C.accentDeep});text-align:center;vertical-align:middle;font-size:16px;font-weight:800;color:#fff;overflow:hidden;line-height:44px;mso-line-height-rule:exactly;">1</td>
          </tr></table>
        </td>
        <td width="14" style="padding:0;">&nbsp;</td>
        <td valign="middle" style="padding:0;">
          <p style="margin:0 0 3px;font-size:13px;font-weight:700;color:${C.fg};line-height:1.3;">${i18n.step1Title}</p>
          <p style="margin:0;font-size:11px;color:${C.muted};line-height:1.5;">${i18n.step1Sub}</p>
        </td>
      </tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0;"><tr><td style="border-top:1px solid ${C.border};height:0;font-size:0;line-height:0;">&nbsp;</td></tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="44" valign="middle" style="width:44px;padding:0;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="44" height="44" align="center" valign="middle" style="width:44px;height:44px;min-width:44px;border-radius:22px;background:linear-gradient(135deg,${C.accent},${C.accentDeep});text-align:center;vertical-align:middle;font-size:16px;font-weight:800;color:#fff;overflow:hidden;line-height:44px;mso-line-height-rule:exactly;">2</td>
          </tr></table>
        </td>
        <td width="14" style="padding:0;">&nbsp;</td>
        <td valign="middle" style="padding:0;">
          <p style="margin:0 0 3px;font-size:13px;font-weight:700;color:${C.fg};line-height:1.3;">${i18n.step2Title}</p>
          <p style="margin:0;font-size:11px;color:${C.muted};line-height:1.5;">${i18n.step2Sub}</p>
        </td>
      </tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0;"><tr><td style="border-top:1px solid ${C.border};height:0;font-size:0;line-height:0;">&nbsp;</td></tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="44" valign="middle" style="width:44px;padding:0;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="44" height="44" align="center" valign="middle" style="width:44px;height:44px;min-width:44px;border-radius:22px;background:linear-gradient(135deg,${C.accent},${C.accentDeep});text-align:center;vertical-align:middle;font-size:16px;font-weight:800;color:#fff;overflow:hidden;line-height:44px;mso-line-height-rule:exactly;">3</td>
          </tr></table>
        </td>
        <td width="14" style="padding:0;">&nbsp;</td>
        <td valign="middle" style="padding:0;">
          <p style="margin:0 0 3px;font-size:13px;font-weight:700;color:${C.fg};line-height:1.3;">${i18n.step3Title}</p>
          <p style="margin:0;font-size:11px;color:${C.muted};line-height:1.5;">${i18n.step3Sub}</p>
        </td>
      </tr></table>
    </td>
  </tr>

  ${productVideo ? `
  <tr>
    <td style="background:${C.card};padding:24px;border-top:1px solid ${C.border};">
      <a href="${productVideo}" target="_blank" style="display:block;text-decoration:none;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${C.border};border-radius:14px;">
          ${thumbUrl ? `<tr><td style="padding:0;">
            <img src="${thumbUrl}" alt="${i18n.videoAlt}" width="552"
                 style="width:100%;height:200px;object-fit:cover;object-position:center;display:block;border-radius:14px 14px 0 0;"/>
          </td></tr>` : ""}
          <tr>
            <td style="background:${C.cardHeader};padding:20px;text-align:center;border-radius:${thumbUrl ? "0 0 14px 14px" : "14px"};">
              <table role="presentation" width="52" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
                <tr><td width="52" height="52" align="center" valign="middle" style="width:52px;height:52px;min-width:52px;border-radius:26px;background:${C.accent};text-align:center;vertical-align:middle;font-size:22px;color:#fff;overflow:hidden;line-height:52px;mso-line-height-rule:exactly;padding-left:4px;">&#9658;</td></tr>
              </table>
              <p style="margin:10px 0 3px;font-size:14px;font-weight:700;color:${C.fg};">${i18n.videoTitle}</p>
              <p style="margin:0;font-size:11px;color:${C.muted};">${i18n.videoSub}</p>
            </td>
          </tr>
        </table>
      </a>
    </td>
  </tr>` : ""}

  ${faq.length > 0 ? `
  <tr>
    <td style="background:${C.cardAlt};padding:28px 24px;border-top:1px solid ${C.border};">
      <p style="margin:0 0 20px;font-size:10px;font-weight:700;letter-spacing:0.28em;text-transform:uppercase;color:${C.muted};text-align:center;">${i18n.faqSection}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        ${faq.map((item, i) => `
        <tr><td style="padding:${i > 0 ? "14px" : "0"} 0 0;">
          ${i > 0 ? `<div style="border-top:1px solid ${C.border};margin-bottom:14px;"></div>` : ""}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="4" style="background:${C.accent};border-radius:4px;padding:0;font-size:0;line-height:0;">&nbsp;</td>
            <td style="padding:4px 0 4px 14px;">
              <p style="margin:0 0 6px;font-size:14px;font-weight:700;color:${C.fg};line-height:1.4;">${item.q}</p>
              <p style="margin:0;font-size:13px;color:${C.muted};line-height:1.65;">${item.a}</p>
            </td>
          </tr></table>
        </td></tr>`).join("")}
      </table>
    </td>
  </tr>` : ""}

  <tr>
    <td style="background:${C.cardAlt};padding:26px 24px;border-top:1px solid ${C.border};">
      <p style="margin:0 0 18px;font-size:11px;font-weight:700;letter-spacing:0.24em;text-transform:uppercase;color:${C.accent};text-align:center;">${i18n.actionRequired}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="44" valign="middle" style="width:44px;padding:0;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="44" height="44" align="center" valign="middle" style="width:44px;height:44px;min-width:44px;border-radius:22px;background:linear-gradient(135deg,${C.accent},${C.accentDeep});text-align:center;vertical-align:middle;font-size:20px;font-weight:800;color:#fff;overflow:hidden;line-height:44px;mso-line-height-rule:exactly;">&#8595;</td>
          </tr></table>
        </td>
        <td width="14" style="padding:0;">&nbsp;</td>
        <td valign="middle" style="padding:0;">
          <p style="margin:0 0 3px;font-size:12px;font-weight:700;color:${C.fg};line-height:1.3;">${i18n.saveEmail}</p>
          <p style="margin:0;font-size:10px;color:${C.muted};line-height:1.5;">${i18n.saveEmailSub}</p>
        </td>
      </tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0;"><tr><td style="border-top:1px solid ${C.border};height:0;font-size:0;line-height:0;">&nbsp;</td></tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="44" valign="middle" style="width:44px;padding:0;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="44" height="44" align="center" valign="middle" style="width:44px;height:44px;min-width:44px;border-radius:22px;background:linear-gradient(135deg,${C.accent},${C.accentDeep});text-align:center;vertical-align:middle;font-size:11px;font-weight:800;color:#fff;overflow:hidden;line-height:44px;mso-line-height-rule:exactly;">24h</td>
          </tr></table>
        </td>
        <td width="14" style="padding:0;">&nbsp;</td>
        <td valign="middle" style="padding:0;">
          <p style="margin:0 0 3px;font-size:12px;font-weight:700;color:${C.fg};line-height:1.3;">${i18n.within24h}</p>
          <p style="margin:0;font-size:10px;color:${C.muted};line-height:1.5;">${i18n.within24hSub}</p>
        </td>
      </tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0;"><tr><td style="border-top:1px solid ${C.border};height:0;font-size:0;line-height:0;">&nbsp;</td></tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="44" valign="middle" style="width:44px;padding:0;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="44" height="44" align="center" valign="middle" style="width:44px;height:44px;min-width:44px;border-radius:22px;background:linear-gradient(135deg,${C.accent},${C.accentDeep});text-align:center;vertical-align:middle;font-size:20px;font-weight:800;color:#fff;overflow:hidden;line-height:44px;mso-line-height-rule:exactly;">&#8594;</td>
          </tr></table>
        </td>
        <td width="14" style="padding:0;">&nbsp;</td>
        <td valign="middle" style="padding:0;">
          <p style="margin:0 0 3px;font-size:12px;font-weight:700;color:${C.fg};line-height:1.3;">${i18n.visitStore}</p>
          <p style="margin:0;font-size:10px;color:${C.muted};line-height:1.5;">${i18n.visitStoreSub}</p>
        </td>
      </tr></table>
    </td>
  </tr>

  <tr>
    <td style="background:${C.card};padding:14px 28px;text-align:center;border-top:1px solid ${C.border};">
      <p style="margin:0;font-size:11px;color:${C.muted};">${i18n.imagesNote}</p>
    </td>
  </tr>

  <tr>
    <td style="background:${C.cardHeader};padding:24px 32px 28px;text-align:center;border-top:1px solid ${C.border};border-radius:0 0 20px 20px;">
      <p style="margin:0 0 4px;font-size:15px;font-weight:800;color:${C.fg};letter-spacing:0.1em;">${escHtml(footerName)}</p>
      <p style="margin:0 0 12px;font-size:11px;color:${C.muted};">Powered by Suaipe</p>
      ${fullName ? `<p style="margin:0 0 10px;font-size:12px;color:${C.muted};">${i18n.sentTo} <strong style="color:${C.fg};">${fullName}</strong>${recipientEmail ? ` · <span style="word-break:break-all;">${recipientEmail}</span>` : ""}</p>` : ""}
      <div style="border-top:1px solid ${C.border};margin:12px auto;max-width:200px;"></div>
      <p style="margin:0;font-size:10px;color:${C.muted};line-height:1.8;">
        ${i18n.gdpr}<br/>
        ${i18n.receivedNote}<br/>
        <span style="color:${C.accent};">${i18n.codeExpiry}</span>
      </p>
    </td>
  </tr>

</table>
</td></tr>
</table>
</body>
</html>`.trim();
}

interface ProductFacts { name: string; price: string; image: string; video: string; discountPct: number }

// What the store sells and at what discount, read from the catalogue — the kiosk shows the same
// numbers (per-store override first, then the global product).
async function readProductFacts(supabase: ReturnType<typeof createClient>, record: Record<string, unknown>): Promise<ProductFacts | null> {
  const productId = String(record.matched_product_id ?? "").trim();
  if (!productId) return null;
  const { data: cp, error: cpErr } = await supabase
    .from("custom_products")
    .select("name, price, image_url, video_url")
    .eq("id", productId)
    .maybeSingle();
  if (cpErr) throw new Error(`custom_products: ${cpErr.message}`); // "could not read" is not "does not exist"
  if (!cp) return null;
  let ps: Record<string, unknown> | null = null;
  if (record.store_id) {
    const { data, error } = await supabase
      .from("product_settings")
      .select("price_override, image_url, video_url, discount_percent")
      .eq("product_id", productId)
      .eq("store_id", String(record.store_id))
      .maybeSingle();
    if (error) throw new Error(`product_settings: ${error.message}`); // never the default discount by accident
    ps = data as Record<string, unknown> | null;
  }
  return {
    name:  String(cp.name ?? "").trim(),
    price: String(ps?.price_override || cp.price || "").trim(),
    image: String(ps?.image_url || cp.image_url || "").trim(),
    video: String(ps?.video_url || cp.video_url || "").trim(),
    discountPct: clampDiscountPercent(ps?.discount_percent),
  };
}

/** A read that fails once is tried again: the webhook does not come back, so giving up leaves the customer without an e-mail. */
async function loadProductFacts(supabase: ReturnType<typeof createClient>, record: Record<string, unknown>): Promise<ProductFacts | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await readProductFacts(supabase, record);
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((done) => setTimeout(done, attempt * 300));
    }
  }
}

serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";

  // Fail-closed CORS: only echo Access-Control-Allow-Origin when the request
  // origin matches the configured allowlist (or wildcard). Server-to-server
  // callers (Supabase DB webhook, no Origin header) are unaffected.
  let allowOrigin: string | null = null;
  if (ALLOWED_ORIGIN === "*") allowOrigin = "*";
  else if (ALLOWED_ORIGIN && origin === ALLOWED_ORIGIN) allowOrigin = origin;

  if (req.method === "OPTIONS") {
    const corsHeaders: Record<string, string> = {
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info, x-webhook-secret",
    };
    if (allowOrigin) corsHeaders["Access-Control-Allow-Origin"] = allowOrigin;
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  // Silent CORS rejection for unexpected origins (and for any browser caller
  // when ALLOWED_ORIGIN is unset).
  if (ALLOWED_ORIGIN === "*") {
    // wildcard — allow everything
  } else if (ALLOWED_ORIGIN) {
    if (origin && origin !== ALLOWED_ORIGIN) {
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
  } else if (origin) {
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }

  // Webhook secret check — MANDATORY. Runs before parsing the body so
  // unauthenticated callers can't even trigger JSON parsing. If the secret is
  // not configured the function fails CLOSED (rejects everything) rather than
  // open. Configure the matching header "x-webhook-secret: <value>" in
  // Supabase Dashboard → Database → Webhooks.
  {
    const provided = req.headers.get("x-webhook-secret") ?? "";
    if (!WEBHOOK_SECRET || !safeEqual(provided, WEBHOOK_SECRET)) {
      // Silent 200 to avoid leaking whether the URL is a real webhook target.
      console.error("[on-session-created] rejected — missing or invalid webhook secret");
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return new Response("bad json", { status: 400 });
  }

  if (payload.type !== "INSERT") {
    return new Response(JSON.stringify({ skipped: true }), { status: 200 });
  }

  const record = payload.record as Record<string, unknown>;
  if (!record?.email) {
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }

  // Silently ignore sessions with a malformed store_id — they were not created by our app.
  if (record.store_id && !isValidStoreId(record.store_id)) {
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  // Everything the e-mail says about the product — and the discount in the code — comes from the
  // DATABASE, not from the row. The row is written by a public (anon-key) client: a forged
  // product_name / product_video / discount_percent would otherwise be e-mailed, from our
  // sender, to any address the caller likes. An unknown product gets no e-mail at all.
  let facts: ProductFacts | null;
  try {
    facts = await loadProductFacts(supabase, record);
  } catch (err) {
    console.error("[on-session-created] catalogue not readable — nothing sent. session:", record.id, String(err));
    return new Response(JSON.stringify({ ok: false, error: "catalogue unavailable" }), { status: 500 });
  }
  if (!facts) {
    console.warn("[on-session-created] unknown product — no e-mail sent. session:", record.id);
    return new Response(JSON.stringify({ ok: true, skipped: "unknown product" }), { status: 200 });
  }
  record.product_name  = facts.name;
  record.product_price = facts.price;
  record.product_image = facts.image;
  record.product_video = facts.video;
  const discountPct = facts.discountPct;

  // Customer PII (nome / cognome / email) is stored in plaintext because the
  // manager dashboard must search and display it; it is protected by row-level
  // security (no anon read; managers/consulenti scoped by store), Supabase's
  // at-rest storage encryption, and a retention purge. See ADR 003.

  // One lead, one e-mail, one code. The database decides, under a lock, whether THIS call may send: not if the
  // e-mail already went out, if another delivery of the same event is sending it now, if the address got one in the
  // last hour, or if the code would already have expired. It stores the code (or hands back the one the lead already
  // has) before anything is sent, so a customer never holds a code that staff cannot find.
  // Migration 20261224000001_one_email_per_lead.sql must be applied before this function is deployed.
  const emailNorm = String(record.email).trim().toLowerCase();
  const { data: reservation, error: reserveErr } = await supabase.rpc("begin_session_email", {
    p_session_id: record.id,
    p_code:       genDiscountCode(discountPct),
    p_discount:   discountPct,
    p_skip_limit: WHITELIST_EMAILS.has(emailNorm),
  });
  if (reserveErr || !reservation) {
    console.error("[on-session-created] could not reserve the e-mail — nothing sent. session:", record.id, reserveErr?.message);
    return new Response(JSON.stringify({ ok: false, error: "reservation failed" }), { status: 500 });
  }
  if (!reservation.send) {
    console.log("[on-session-created] not sent:", reservation.reason, "session:", record.id);
    return new Response(JSON.stringify({ ok: true, skipped: reservation.reason }), { status: 200 });
  }
  const code = String(reservation.code);

  // Fetch product-specific FAQ: check product_settings first, then custom_products as fallback.
  const faq: Array<{ q: string; a: string }> = [];
  if (record.matched_product_id) {
    // product_settings has one row PER STORE; without the store filter maybeSingle() fails as soon
    // as two stores configure the same product and the store's own FAQ would silently never be used.
    const { data: ps } = record.store_id
      ? await supabase
          .from("product_settings")
          .select("faq_q1,faq_a1,faq_q2,faq_a2,faq_q3,faq_a3")
          .eq("product_id", record.matched_product_id)
          .eq("store_id", String(record.store_id))
          .maybeSingle()
      : { data: null };
    if (ps) {
      for (const n of [1, 2, 3] as const) {
        const q = String((ps as Record<string, unknown>)[`faq_q${n}`] ?? "").trim();
        const a = String((ps as Record<string, unknown>)[`faq_a${n}`] ?? "").trim();
        if (q && a) faq.push({ q: escHtml(q), a: escHtml(a) });
      }
    }
    // Fallback: custom products store FAQ as a JSONB array
    if (faq.length === 0) {
      const { data: cp } = await supabase
        .from("custom_products")
        .select("faq")
        .eq("id", String(record.matched_product_id))
        .maybeSingle();
      if (cp?.faq) {
        for (const item of (cp.faq as { q: string; a: string }[])) {
          if (item.q?.trim() && item.a?.trim())
            faq.push({ q: escHtml(item.q.trim()), a: escHtml(item.a.trim()) });
        }
      }
    }
  }

  // Product image fallback — if the session snapshot carries no usable image
  // (an older kiosk build stored null for a root-relative asset, or the column
  // was never written), recover it from the catalog so the email still shows
  // the product instead of the 📦 placeholder. Per-store override first, then
  // the global custom_products row. safeUrl() (in buildEmail) absolutises any
  // root-relative path against SITE_URL.
  if (!safeUrl(String(record.product_image ?? "")) && record.matched_product_id) {
    let img = "";
    if (record.store_id) {
      const { data: psImg } = await supabase
        .from("product_settings")
        .select("image_url")
        .eq("product_id", record.matched_product_id)
        .eq("store_id", record.store_id)
        .maybeSingle();
      img = String(psImg?.image_url ?? "").trim();
    }
    if (!img) {
      const { data: cpImg } = await supabase
        .from("custom_products")
        .select("image_url")
        .eq("id", String(record.matched_product_id))
        .maybeSingle();
      img = String(cpImg?.image_url ?? "").trim();
    }
    if (img) record.product_image = img;
  }

  // Load the editable email template row for this session's language.
  // Each supported language has its own row in email_template (keyed by language column).
  const sessionLang = (String(record.language ?? "it")) as Lang;
  const { data: tplRow } = await supabase
    .from("email_template")
    .select("sender_name, subject_template, header_title, header_subtitle, footer_store_name")
    .eq("language", sessionLang)
    .maybeSingle();
  const fallback = TEMPLATE_DEFAULTS[sessionLang] ?? TEMPLATE_DEFAULTS.it;
  const nome     = personName(record.nome);
  const cognome  = personName(record.cognome);
  const pct      = Number(record.match_percent ?? 0);
  const typed    = { nome: record.nome, cognome: record.cognome };
  record.nome    = nome; // (the e-mail's copy; the lead and the sheet keep what was typed)
  record.cognome = cognome;
  const fill = (text: string, name: string) => text.replace(/\{\{nome\}\}/g, () => name).replace(/\{\{pct\}\}/g, String(pct));
  // an emptied field counts as "not set": the e-mail provider refuses a mail without a subject or a sender
  const field = (key: keyof EmailTpl) => String(tplRow?.[key] ?? "").trim() || fallback[key];
  const tpl: EmailTpl = {
    sender_name:       field("sender_name").slice(0, 70),
    subject_template:  field("subject_template"),
    header_title:      fill(field("header_title"), escHtml(nome || fallback.customer)),
    header_subtitle:   fill(field("header_subtitle"), escHtml(nome || fallback.customer)),
    footer_store_name: field("footer_store_name"),
  };
  const subject  = fill(tpl.subject_template, nome || fallback.customer);
  const html     = buildEmail(record, code, faq, tpl);

  const brevoRes = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": BREVO_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      sender: { name: tpl.sender_name, email: EMAIL_SENDER },
      // Customers should not reply directly. Point Reply-To at a noreply mailbox
      // so the "Reply" button in email clients doesn't send anything to a real inbox.
      replyTo: { name: `${tpl.sender_name.slice(0, 58)} (no-reply)`, email: EMAIL_REPLY_TO },
      to: [{ email: record.email, name: [nome, cognome].filter(Boolean).join(" ").slice(0, 70).trim() || undefined }], // (Brevo: at most 70 characters)
      subject,
      htmlContent: html,
    }),
  });

  if (!brevoRes.ok) {
    // It was refused, so nothing went out: give the reservation back and a new delivery may try at once. (When
    // nobody answers, fetch throws and the reservation stays: the e-mail may have left. It expires after 5 minutes.)
    await supabase.from("quiz_sessions").update({ email_reserved_at: null }).eq("id", record.id);
    // the provider's code only: its message may repeat the customer's address, which belongs neither in a log nor in the answer
    const refusal = await brevoRes.json().catch(() => ({})) as { code?: unknown };
    console.error("[on-session-created] Brevo refused:", brevoRes.status, String(refusal.code ?? "").slice(0, 60), "session:", record.id);
    return new Response(JSON.stringify({ ok: false }), { status: 500 });
  }

  // Mark email as sent only after Brevo confirms delivery.
  const markSent = () => supabase.from("quiz_sessions").update({ email_sent: true }).eq("id", record.id);
  const { error: markErr } = await markSent();
  if (markErr && (await markSent()).error) {
    console.error("[on-session-created] e-mail sent but not recorded. session:", record.id, markErr.message);
  }

  const brevoData = await brevoRes.json().catch(() => ({})) as { messageId?: string };
  // Log messageId only — never raw email (Supabase Edge logs are operational, not for PII).
  console.log("[on-session-created] email sent:", brevoData.messageId, "session:", record.id);

  // Server-side Google Sheets relay — fire-and-forget, never blocks email delivery.
  if (SHEETS_WEBHOOK) {
    const sheetsPayload = {
      data:     new Date().toLocaleString("it-IT", { timeZone: SHEETS_TIMEZONE }),
      nome:     sheetsSafe(typed.nome),
      cognome:  sheetsSafe(typed.cognome),
      email:    sheetsSafe(record.email),
      prodotto: sheetsSafe(record.product_name),
      match:    `${Number(record.match_percent ?? 0)}%`,
      store_id: sheetsSafe(record.store_id),
    };
    const relay = fetch(SHEETS_WEBHOOK, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(sheetsPayload),
    }).then((res) => { if (!res.ok) console.error("[on-session-created] sheets relay refused:", res.status, "session:", record.id); })
      .catch((err) => console.error("[on-session-created] sheets relay failed:", String(err), "session:", record.id));
    // the platform may stop the function as soon as it has answered: ask it to wait for the copy
    (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(relay);
  }

  return new Response(JSON.stringify({ ok: true, code, emailId: brevoData.messageId }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});

import { useLang } from "@/i18n/LanguageContext";
import type { Lang } from "@/i18n/translations";

// Plain-language GDPR privacy notice shown to the customer before they hand
// over their name and email. Rendered both in a modal on the welcome screen
// and as the standalone /privacy page.
//
// ⚠ This is an accurate, good-faith notice — but it must be reviewed and
// approved by the legal adviser / DPO of the company that OPERATES the kiosk
// before commercial rollout, and the contact address and retention period
// confirmed.
//
// GDPR Art. 12(1) requires the notice to be in "clear and plain language"
// the data subject understands — so every kiosk language has its own copy.

// Who the customer is told is responsible for their data. The notice must name the company that operates
// the kiosk, so both values are set per deployment at build time (see .env.example); the defaults are
// the product's own.
const CONTROLLER = (import.meta.env.VITE_PRIVACY_CONTROLLER as string | undefined)?.trim() || "Suaipe";
const CONTACT_EMAIL = (import.meta.env.VITE_PRIVACY_EMAIL as string | undefined)?.trim() || "privacy@suaipe.app";

interface Section { h: string; p: string; /** the paragraph that names the processors: deployment-dependent recipients are added to it */ recipients?: true; }
interface NoticeContent { title: string; intro: string; sections: Section[]; }

const CONTENT: Record<Lang, NoticeContent> = {
  it: {
    title: "Informativa sulla privacy",
    intro:
      `${CONTROLLER} tratta i tuoi dati personali nel rispetto del Regolamento (UE) 2016/679 (GDPR). Questa informativa spiega quali dati raccogliamo tramite il quiz in negozio e come li usiamo.`,
    sections: [
      { h: "Titolare del trattamento", p: `${CONTROLLER} è il titolare del trattamento dei dati raccolti tramite questo chiosco.` },
      { h: "Dati raccolti", p: "Nome, cognome e indirizzo email; le tue risposte al quiz, usate solo per calcolare il prodotto consigliato; il prodotto e la percentuale di affinità, il negozio, la lingua, la data del consenso, il codice sconto e se è stato usato." },
      { h: "Finalità", p: "Inviarti via email il prodotto consigliato, il relativo codice sconto e le informazioni associate. I dati non vengono usati per altre finalità di marketing senza un ulteriore consenso." },
      { h: "Base giuridica", p: "Il trattamento si basa sul tuo consenso esplicito, prestato spuntando l'apposita casella prima di iniziare." },
      { h: "Conservazione", p: "I dati vengono conservati per il tempo necessario alla finalità indicata. Puoi richiederne la cancellazione in qualsiasi momento. Se manca la connessione, i dati restano solo su questo dispositivo finché possono essere inviati, al massimo 7 giorni." },
      { h: "Responsabili esterni", recipients: true, p: "I dati sono ospitati su Supabase (infrastruttura) e l'email è inviata tramite Brevo (invio email transazionali), che agiscono come responsabili del trattamento." },
      { h: "I tuoi diritti", p: `Puoi richiedere l'accesso, la rettifica, la cancellazione dei tuoi dati e revocare il consenso in qualsiasi momento scrivendo a ${CONTACT_EMAIL}. Hai inoltre il diritto di presentare reclamo all'autorità di controllo del tuo Paese.` },
    ],
  },
  en: {
    title: "Privacy Notice",
    intro:
      `${CONTROLLER} processes your personal data in compliance with Regulation (EU) 2016/679 (GDPR). This notice explains what data we collect through the in-store quiz and how we use it.`,
    sections: [
      { h: "Data controller", p: `${CONTROLLER} is the controller of the data collected through this kiosk.` },
      { h: "Data we collect", p: "First name, last name and email address; your quiz answers, used solely to compute the recommended product; the product and its match percentage, the store, the language, the date of your consent, the discount code and whether it was used." },
      { h: "Purpose", p: "To email you the recommended product, its discount code and the related information. The data is not used for other marketing purposes without further consent." },
      { h: "Legal basis", p: "Processing is based on your explicit consent, given by ticking the box before you start." },
      { h: "Retention", p: "Data is kept only as long as needed for the stated purpose. You may request deletion at any time. If there is no connection, the data stays on this device only until it can be sent, for at most 7 days." },
      { h: "Processors", recipients: true, p: "Data is hosted on Supabase (infrastructure) and email is sent via Brevo (transactional email); both act as data processors." },
      { h: "Your rights", p: `You may request access, rectification or deletion of your data, and withdraw consent at any time, by writing to ${CONTACT_EMAIL}. You also have the right to lodge a complaint with your country's supervisory authority.` },
    ],
  },
  pt: {
    title: "Política de Privacidade",
    intro:
      `${CONTROLLER} trata os seus dados pessoais em conformidade com o Regulamento (UE) 2016/679 (RGPD). Esta política explica quais os dados que recolhemos através do quiz na loja e como os utilizamos.`,
    sections: [
      { h: "Responsável pelo tratamento", p: `O responsável pelo tratamento dos dados recolhidos através deste quiosque é ${CONTROLLER}.` },
      { h: "Dados recolhidos", p: "Nome, sobrenome e endereço de email; as suas respostas ao quiz, usadas apenas para calcular o produto recomendado; o produto e a percentagem de afinidade, a loja, a língua, a data do consentimento, o código de desconto e se foi usado." },
      { h: "Finalidade", p: "Enviar-lhe por email o produto recomendado, o respetivo código de desconto e as informações associadas. Os dados não são usados para outras finalidades de marketing sem um consentimento adicional." },
      { h: "Base jurídica", p: "O tratamento baseia-se no seu consentimento explícito, dado ao marcar a caixa antes de começar." },
      { h: "Conservação", p: "Os dados são conservados pelo tempo necessário à finalidade indicada. Pode solicitar a sua eliminação a qualquer momento. Sem ligação à internet, os dados ficam apenas neste dispositivo até poderem ser enviados, no máximo 7 dias." },
      { h: "Subcontratantes", recipients: true, p: "Os dados são alojados na Supabase (infraestrutura) e o email é enviado através da Brevo (email transacional); ambas atuam como subcontratantes." },
      { h: "Os seus direitos", p: `Pode solicitar o acesso, retificação ou eliminação dos seus dados, e retirar o consentimento a qualquer momento, escrevendo para ${CONTACT_EMAIL}. Tem também o direito de apresentar reclamação à autoridade de controlo do seu país.` },
    ],
  },
  es: {
    title: "Política de Privacidad",
    intro:
      `${CONTROLLER} trata sus datos personales de conformidad con el Reglamento (UE) 2016/679 (RGPD). Este aviso explica qué datos recopilamos a través del cuestionario en tienda y cómo los usamos.`,
    sections: [
      { h: "Responsable del tratamiento", p: `${CONTROLLER} es el responsable del tratamiento de los datos recopilados a través de este quiosco.` },
      { h: "Datos recopilados", p: "Nombre, apellido y dirección de correo electrónico; sus respuestas al cuestionario, utilizadas únicamente para calcular el producto recomendado; el producto y el porcentaje de afinidad, la tienda, el idioma, la fecha del consentimiento, el código de descuento y si se ha usado." },
      { h: "Finalidad", p: "Enviarle por email el producto recomendado, el código de descuento correspondiente y la información asociada. Los datos no se utilizan para otras finalidades de marketing sin un consentimiento adicional." },
      { h: "Base jurídica", p: "El tratamiento se basa en su consentimiento explícito, otorgado al marcar la casilla antes de comenzar." },
      { h: "Conservación", p: "Los datos se conservan durante el tiempo necesario para la finalidad indicada. Puede solicitar su eliminación en cualquier momento. Si no hay conexión, los datos permanecen solo en este dispositivo hasta que puedan enviarse, como máximo 7 días." },
      { h: "Encargados del tratamiento", recipients: true, p: "Los datos están alojados en Supabase (infraestructura) y el email se envía a través de Brevo (email transaccional); ambas actúan como encargadas del tratamiento." },
      { h: "Sus derechos", p: `Puede solicitar el acceso, la rectificación o la eliminación de sus datos, y retirar el consentimiento en cualquier momento, escribiendo a ${CONTACT_EMAIL}. También tiene derecho a presentar una reclamación ante la autoridad de control de su país.` },
    ],
  },
  fr: {
    title: "Politique de confidentialité",
    intro:
      `${CONTROLLER} traite vos données personnelles conformément au Règlement (UE) 2016/679 (RGPD). Cette notice explique quelles données nous collectons via le quiz en magasin et comment nous les utilisons.`,
    sections: [
      { h: "Responsable du traitement", p: `${CONTROLLER} est le responsable du traitement des données collectées via ce kiosque.` },
      { h: "Données collectées", p: "Prénom, nom et adresse email ; vos réponses au quiz, utilisées uniquement pour calculer le produit recommandé ; le produit et le pourcentage d'affinité, le magasin, la langue, la date du consentement, le code de réduction et s'il a été utilisé." },
      { h: "Finalité", p: "Vous envoyer par email le produit recommandé, le code de réduction correspondant et les informations associées. Les données ne sont pas utilisées à d'autres fins marketing sans un consentement supplémentaire." },
      { h: "Base juridique", p: "Le traitement repose sur votre consentement explicite, donné en cochant la case avant de commencer." },
      { h: "Conservation", p: "Les données sont conservées pendant le temps nécessaire à la finalité indiquée. Vous pouvez en demander la suppression à tout moment. En l'absence de connexion, les données restent uniquement sur cet appareil jusqu'à leur envoi, 7 jours au maximum." },
      { h: "Sous-traitants", recipients: true, p: "Les données sont hébergées sur Supabase (infrastructure) et l'email est envoyé via Brevo (email transactionnel) ; ils agissent en tant que sous-traitants." },
      { h: "Vos droits", p: `Vous pouvez demander l'accès, la rectification ou la suppression de vos données, et retirer votre consentement à tout moment, en écrivant à ${CONTACT_EMAIL}. Vous avez également le droit d'introduire une réclamation auprès de l'autorité de contrôle de votre pays.` },
    ],
  },
};

// Recipients that depend on how a deployment is configured. The customer must be told about every one of them:
//  - Sentry is named when this build reports errors to it (VITE_SENTRY_DSN is set);
//  - the Google Sheets customer list is named unless the deployment has no such relay (VITE_PRIVACY_SHEETS=false);
//    the relay is server-side (an Edge Function secret) — keep the two in step, see docs/deployment.md.
const SHEETS_ON = (import.meta.env.VITE_PRIVACY_SHEETS as string | undefined)?.trim().toLowerCase() !== "false";
const SENTRY_ON = !!(import.meta.env.VITE_SENTRY_DSN as string | undefined)?.trim();

const RECIPIENTS: Record<Lang, { sheets: string; sentry: string }> = {
  it: {
    sheets: " Una copia del tuo record (data, nome, email, prodotto consigliato, percentuale di affinità e negozio) è conservata anche in un elenco clienti su Google Sheets.",
    sentry: " Gli errori tecnici dell'app sono segnalati a Sentry (monitoraggio degli errori); le segnalazioni sono concepite per non contenere i tuoi dati personali.",
  },
  en: {
    sheets: " A copy of your record (date, name, email, recommended product, match percentage and store) is also kept in a customer list on Google Sheets.",
    sentry: " Technical errors of the app are reported to Sentry (error monitoring); the reports are designed not to contain your personal data.",
  },
  pt: {
    sheets: " Uma cópia do seu registo (data, nome, email, produto recomendado, percentagem de afinidade e loja) é também conservada numa lista de clientes no Google Sheets.",
    sentry: " Os erros técnicos da aplicação são comunicados à Sentry (monitorização de erros); os relatórios foram concebidos para não conter os seus dados pessoais.",
  },
  es: {
    sheets: " Una copia de su registro (fecha, nombre, email, producto recomendado, porcentaje de afinidad y tienda) también se conserva en una lista de clientes en Google Sheets.",
    sentry: " Los errores técnicos de la aplicación se comunican a Sentry (monitorización de errores); los informes están diseñados para no contener sus datos personales.",
  },
  fr: {
    sheets: " Une copie de votre fiche (date, nom, email, produit recommandé, pourcentage d'affinité et magasin) est également conservée dans une liste de clients sur Google Sheets.",
    sentry: " Les erreurs techniques de l'application sont signalées à Sentry (suivi des erreurs) ; les rapports sont conçus pour ne pas contenir vos données personnelles.",
  },
};

const recipientsText = (lang: Lang) =>
  (SHEETS_ON ? RECIPIENTS[lang].sheets : "") + (SENTRY_ON ? RECIPIENTS[lang].sentry : "");

export const PrivacyNotice = () => {
  const { lang } = useLang();
  const c = CONTENT[lang] ?? CONTENT.en;

  return (
    <div className="space-y-4 text-left">
      <h1 id="privacy-title" className="text-lg font-bold text-foreground">{c.title}</h1>
      <p className="text-sm leading-relaxed text-muted-foreground">{c.intro}</p>
      <div className="space-y-3">
        {c.sections.map((s) => (
          <div key={s.h}>
            <h2 className="text-sm font-semibold text-foreground">{s.h}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{s.recipients ? s.p + recipientsText(lang in CONTENT ? lang : "en") : s.p}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

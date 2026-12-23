/**
 * "Did you mean …@gmail.com?" — a mistyped address is a lead nobody will ever reach: the customer waits for a code that
 * went nowhere, and the shop counts a contact it does not have. Only ever a suggestion: the customer decides.
 */

/** Mail providers customers of the kiosk's five languages really use. An address at one of them is never questioned. */
const PROVIDERS = [
  "gmail.com", "googlemail.com", "icloud.com", "me.com", "mac.com",
  "outlook.com", "outlook.it", "outlook.es", "outlook.fr", "outlook.pt", "outlook.ie", "outlook.com.br",
  "hotmail.com", "hotmail.it", "hotmail.es", "hotmail.fr", "hotmail.co.uk", "hotmail.com.br", "live.com", "live.it", "live.fr", "live.ie", "live.com.pt", "msn.com",
  "yahoo.com", "yahoo.it", "yahoo.es", "yahoo.fr", "yahoo.ie", "yahoo.co.uk", "yahoo.com.br", "ymail.com",
  "libero.it", "virgilio.it", "alice.it", "tin.it", "tiscali.it", "fastwebnet.it", "email.it", "inwind.it", "iol.it", "pec.it",
  "sapo.pt", "mail.pt", "uol.com.br", "bol.com.br", "terra.com.br", "globo.com", "ig.com.br",
  "orange.fr", "free.fr", "wanadoo.fr", "laposte.net", "sfr.fr", "neuf.fr", "bbox.fr", "telefonica.net", "eircom.net",
  "proton.me", "protonmail.com", "gmx.com", "gmx.net", "gmx.de", "web.de", "mail.com", "aol.com", "fastmail.com", "hey.com",
];
const KNOWN = new Set(PROVIDERS);

/** Not top-level domains: what thumbs make of ".com". */
const BROKEN_COM = /\.(con|cmo|ocm|comm|coom|vom|xom|cpm|cim|cm)$/;

/** Edit distance where swapping two neighbours ("gmial") counts as one slip. */
function slips(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

function correctedDomain(domain: string): string | null {
  if (KNOWN.has(domain)) return null;
  if (/^gmail(\..*)?$/.test(domain)) return "gmail.com"; // there is no gmail.it: the domain has one ending
  if (KNOWN.has(`${domain}.com`)) return `${domain}.com`; // "marco@icloud"

  const fixed = domain.replace(BROKEN_COM, ".com");
  if (KNOWN.has(fixed)) return fixed;

  // One slip, or two in a long name that at least starts right: "gnail.com", "hotmial.con". A short unknown domain is
  // somebody's own ("tim.it" is not a misspelt "tin.it").
  let best: string | null = null;
  let fewest = 3;
  for (const provider of PROVIDERS) {
    if (provider.length < 8) continue;
    const n = slips(fixed, provider);
    if (n < fewest && (n === 1 || (provider.length >= 9 && fixed[0] === provider[0]))) { best = provider; fewest = n; }
  }
  return best ?? (fixed !== domain ? fixed : null);
}

/** A likelier spelling of this address, or null when there is nothing to say. */
export function suggestEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  const domain = correctedDomain(email.slice(at + 1));
  return domain ? `${email.slice(0, at)}@${domain}` : null;
}

const COMPLETIONS: Record<string, string[]> = {
  it: ["gmail.com", "icloud.com", "libero.it", "hotmail.it"],
  en: ["gmail.com", "icloud.com", "outlook.com", "hotmail.com"],
  pt: ["gmail.com", "hotmail.com", "outlook.com", "icloud.com"],
  es: ["gmail.com", "hotmail.com", "outlook.es", "icloud.com"],
  fr: ["gmail.com", "orange.fr", "hotmail.fr", "icloud.com"],
};

/** Endings to offer while the address is being typed: after "marco" all of them, after "marco@h" the ones in h. */
export function domainCompletions(value: string, lang: string): string[] {
  const m = /^([^\s@]{2,})(?:@([^\s@]*))?$/.exec(value.trim().toLowerCase());
  if (!m) return [];
  const typed = m[2] ?? "";
  return (COMPLETIONS[lang] ?? COMPLETIONS.en).filter((d) => d.startsWith(typed) && d !== typed);
}

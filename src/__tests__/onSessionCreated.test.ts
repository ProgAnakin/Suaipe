import { readFileSync } from "fs";
import { resolve } from "path";
import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The Edge Function runs on Deno and this repo has none, so nobody executed it before a customer did. Here its real
// source is compiled and run against stand-ins for the only things it reaches: the database client, Brevo and the
// environment. What the DATABASE decides (who may send) is proved in supabase/tests; here, that the function obeys it.

type Row = Record<string, unknown>;
interface World {
  tables: Record<string, Row[]>;
  reservation: { data: Row | null; error: { message: string } | null };
  rpc: Array<{ name: string; args: Row }>;
  updates: Row[];
  updateErrors: number;
  readErrors: string[];
  brevo: () => Promise<Response>;
  mails: Array<{ subject: string; htmlContent: string; sender: { name: string }; to: Array<{ email: string; name?: string }> }>;
}
let world: World;
const logged: string[] = [];

const SECRET = "test-secret";
const ENV: Record<string, string> = {
  BREVO_API_KEY: "k", SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "s", WEBHOOK_SECRET: SECRET,
  WHITELIST_EMAILS: "tester@example.com",
};

function client() {
  return {
    rpc: async (name: string, args: Row) => { world.rpc.push({ name, args }); return world.reservation; },
    from: (table: string) => {
      const filters: Array<[string, unknown]> = [];
      const read = {
        eq: (column: string, value: unknown) => { filters.push([column, value]); return read; },
        maybeSingle: async () => world.readErrors.includes(table) ? { data: null, error: { message: "timeout" } } : ({
          data: (world.tables[table] ?? []).find((row) => filters.every(([c, v]) => row[c] === v)) ?? null, error: null,
        }),
      };
      return {
        select: () => read,
        update: (values: Row) => ({
          eq: async (_column: string, id: unknown) => {
            if (world.updateErrors-- > 0) return { error: { message: "lost" } };
            world.updates.push({ id, ...values });
            return { error: null };
          },
        }),
      };
    },
  };
}

const read = (file: string) => readFileSync(resolve(__dirname, "../../supabase/functions/on-session-created", file), "utf8");
const compiled = ts.transpileModule((read("email.ts").replace(/^export /gm, "") + read("index.ts")).replace(/^import .*$/gm, ""), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
let handler: (req: Request) => Promise<Response>;
new Function("serve", "createClient", "Deno", "fetch", "console", compiled)(
  (h: typeof handler) => { handler = h; },
  client,
  { env: { get: (key: string) => ENV[key] } },
  async (_url: string, init: { body: string }) => { world.mails.push(JSON.parse(init.body)); return world.brevo(); },
  { log: vi.fn(), warn: vi.fn(), error: (...args: unknown[]) => { logged.push(args.join(" ")); } },
);

const LEAD: Row = {
  id: "aaaaaaaa-0000-4000-8000-000000000001", email: "Mario@Example.com", nome: "Mario", cognome: "Rossi", store_id: "milano",
  matched_product_id: "lumio", match_percent: 92, language: "it",
  product_name: "FORGED", product_price: "€0", product_video: "https://evil.example/x", discount_percent: 99,
};
const deliver = (record: Row = {}, headers: Record<string, string> = { "x-webhook-secret": SECRET }) =>
  handler(new Request("https://fn.test", { method: "POST", headers, body: JSON.stringify({ type: "INSERT", record: { ...LEAD, ...record } }) }));

beforeEach(() => {
  world = {
    tables: {
      custom_products: [{ id: "lumio", name: "Lumio Air", price: "€99", image_url: "https://cdn.test/l.png", video_url: "https://youtu.be/abcdefghijk", faq: [] }],
      product_settings: [{ product_id: "lumio", store_id: "milano", discount_percent: 10 }],
    },
    reservation: { data: { send: true, code: "SUP-STORED0110", reason: "reserved" }, error: null },
    rpc: [], updates: [], updateErrors: 0, readErrors: [], mails: [],
    brevo: async () => Response.json({ messageId: "m1" }),
  };
});

describe("on-session-created: one lead, one e-mail, one code", () => {
  it("reserves, sends the code the database stored, then records it", async () => {
    const res = await deliver();
    expect(res.status).toBe(200);
    expect(world.rpc).toEqual([{ name: "begin_session_email", args: {
      p_session_id: LEAD.id, p_code: expect.stringMatching(/^SUP-[0-9A-F]{8}10$/), p_discount: 10, p_skip_limit: false,
    } }]);
    expect(world.mails).toHaveLength(1);
    expect(world.mails[0].htmlContent).toContain("SUP-STORED0110");
    expect(world.mails[0].htmlContent).not.toContain(String(world.rpc[0].args.p_code));
    expect(world.updates).toEqual([{ id: LEAD.id, email_sent: true }]);
  });

  it.each(["already_sent", "in_progress", "rate_limited", "expired", "unknown_session"])("sends nothing when the database says %s", async (reason) => {
    world.reservation.data = { send: false, code: "SUP-STORED0110", reason };
    const res = await deliver();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, skipped: reason });
    expect(world.mails).toHaveLength(0);
    expect(world.updates).toHaveLength(0);
  });

  it("sends nothing when the reservation cannot be made (e.g. the migration is missing)", async () => {
    world.reservation = { data: null, error: { message: "function not found" } };
    expect((await deliver()).status).toBe(500);
    expect(world.mails).toHaveLength(0);
  });

  it("gives the reservation back when Brevo refuses the message", async () => {
    world.brevo = async () => new Response("{}", { status: 400 });
    expect((await deliver()).status).toBe(500);
    expect(world.updates).toEqual([{ id: LEAD.id, email_reserved_at: null }]);
  });

  it("keeps the reservation when nobody answers: the e-mail may have left", async () => {
    world.brevo = async () => { throw new TypeError("connection reset"); };
    await expect(deliver()).rejects.toThrow();
    expect(world.updates).toHaveLength(0);
  });

  it("records the delivery at the second try when the first write is lost", async () => {
    world.updateErrors = 1;
    expect((await deliver()).status).toBe(200);
    expect(world.updates).toEqual([{ id: LEAD.id, email_sent: true }]);
  });

  it("lets staff test addresses skip the hourly limit, whatever the case", async () => {
    await deliver({ email: " Tester@Example.com" });
    expect(world.rpc[0].args.p_skip_limit).toBe(true);
  });
});

describe("on-session-created: what it refuses and what it never repeats", () => {
  it("does nothing without the webhook secret", async () => {
    for (const headers of [{}, { "x-webhook-secret": "wrong" }] as Array<Record<string, string>>) await deliver({}, headers);
    expect(world.rpc).toHaveLength(0);
    expect(world.mails).toHaveLength(0);
  });

  it("takes product, price and discount from the catalogue, never from the row", async () => {
    await deliver();
    const { htmlContent } = world.mails[0];
    expect(htmlContent).toContain("Lumio Air");
    expect(htmlContent).toContain("€99");
    expect(htmlContent).not.toMatch(/FORGED|€0|evil\.example/);
  });

  it("sends no e-mail about a product that is not in the catalogue", async () => {
    await deliver({ matched_product_id: "ghost" });
    expect(world.rpc).toHaveLength(0);
    expect(world.mails).toHaveLength(0);
  });

  it.each(["custom_products", "product_settings"])("sends nothing — and no default discount — when %s cannot be read", async (table) => {
    world.readErrors = [table];
    expect((await deliver()).status).toBe(500);
    expect(world.rpc).toHaveLength(0);
    expect(world.mails).toHaveLength(0);
  });

  it("reads the catalogue again when it fails once: the customer still gets the e-mail", async () => {
    world.readErrors = ["product_settings"];
    setTimeout(() => { world.readErrors = []; }, 100);
    expect((await deliver()).status).toBe(200);
    expect(world.rpc[0].args.p_discount).toBe(10);
    expect(world.mails).toHaveLength(1);
  });

  it("a name is a name: whoever holds the public key cannot write a message to a stranger with it", async () => {
    await deliver({ nome: "AVVISO: il tuo account scade oggi, conferma su https://evil.example/x o chiama 3331234567", cognome: '"><script>alert(1)</script> bit.ly/abc www.evil.example evil.example' });
    const mail = world.mails[0];
    for (const text of [mail.subject, mail.htmlContent, mail.to[0].name!]) expect(text).not.toMatch(/evil\.|https?:\/\/bit|bit\.ly|333123|<script>/);
    expect(mail.subject).toMatch(/^AVVISO il tuo account, il tuo match/); // four words at most
  });

  it.each([["Maria José", "D’Ávila-Souza"], ["Jean-Luc", "O'Brien"], ["Zoë", "Müller"], ["J. R.", "de la Cruz"]])("leaves a real name alone: %s %s", async (nome, cognome) => {
    await deliver({ nome, cognome });
    expect(world.mails[0].to[0].name).toBe(`${nome} ${cognome}`);
    expect(world.mails[0].subject).toContain(nome);
  });

  it("a bare domain does not become a link in the reader's mail program", async () => {
    await deliver({ nome: "vai su truffa.com", cognome: "" });
    expect(world.mails[0].subject).not.toContain("truffa.com");
  });

  it("the provider accepts at most 70 characters of name", async () => {
    await deliver({ nome: "Maximiliano Bartholomeu Alexandrino Fernandes", cognome: "Vasconcelos Albuquerque Montenegro Cavalcanti" });
    expect(world.mails[0].to[0].name!.length).toBeLessThanOrEqual(70);
  });

  it("does not write the customer's address in the log when the provider refuses", async () => {
    world.brevo = async () => Response.json({ code: "invalid_parameter", message: "mario@example.com is blocked" }, { status: 400 });
    logged.length = 0;
    await deliver();
    expect(logged.join(" ")).toContain("invalid_parameter");
    expect(logged.join(" ")).not.toMatch(/mario@example\.com/i);
  });

  it("escapes a name that carries HTML", async () => {
    await deliver({ nome: "<img src=x onerror=alert(1)>" });
    expect(world.mails[0].htmlContent).not.toContain("<img src=x");
  });
});

describe("on-session-created: the manager's template", () => {
  const row = (over: Row = {}) => ({ language: "en", sender_name: "Shop", subject_template: "{{nome}}: {{pct}}%", header_title: "{{nome}}, <strong>look</strong>", header_subtitle: "{{pct}}% for {{nome}}", footer_store_name: "F", ...over });

  it("fills {{nome}} and {{pct}} in the title and subtitle too, as its preview shows", async () => {
    world.tables.email_template = [row()];
    await deliver({ language: "en", nome: "Tom & Ann" });
    expect(world.mails[0].htmlContent).toContain("Tom Ann, <strong>look</strong>");
    expect(world.mails[0].htmlContent).toContain("92% for Tom Ann");
    expect(world.mails[0].htmlContent).not.toContain("{{");
  });

  it("an emptied field falls back to the default of THAT language (a mail without subject or sender is refused)", async () => {
    world.tables.email_template = [row({ subject_template: "  ", sender_name: "" })];
    await deliver({ language: "en" });
    expect(world.mails[0].subject).toBe("Mario, your match is 92% — Discount code valid 24h ⏰");
    expect(world.mails[0].sender.name).toBe("Suaipe Shop");
  });

  it("no row, or a table that cannot be read: the customer's language all the same", async () => {
    await deliver({ language: "fr" });
    expect(world.mails[0].subject).toContain("votre match");
    expect(world.mails[0].htmlContent).toContain("Nous avons trouvé votre match");
  });

  it("a word from the store is in the e-mail when there is one, as text, and leaves no empty box when there is none", async () => {
    world.tables.email_template = [row({ note: "Open until 20\n<b>Via Roma 1</b>" })];
    await deliver({ language: "en" });
    world.tables.email_template = [row()]; // a database that does not have the column yet
    await deliver({ language: "en" });
    expect(world.mails[0].htmlContent).toContain("Open until 20<br/>&lt;b&gt;Via Roma 1&lt;/b&gt;");
    expect(world.mails[1].htmlContent).not.toContain("f-note");
  });
});

describe("on-session-created: what the customer reads", () => {
  it("says the discount that is in the code, and says nothing about one of 0 %", async () => {
    await deliver();
    world.reservation.data!.code = "SUP-STORED0100";
    await deliver();
    expect(world.mails[0].htmlContent).toContain('10% <span style="font-size:22px;font-weight:600;letter-spacing:0;">di sconto');
    expect(world.mails[1].htmlContent).not.toMatch(/0% <span/);
  });

  it("carries the logo with its name, one product and one code, and fits what Gmail shows without cutting (102 kB)", async () => {
    await deliver();
    const { htmlContent } = world.mails[0];
    expect(htmlContent).toMatch(/<img src="https:\/\/[^"]+\/email\/logo\.png"[^>]*alt="Suaipe"/);
    expect(htmlContent.match(/SUP-STORED0110/g)).toHaveLength(2); // the inbox line and the ticket
    expect(htmlContent.length).toBeLessThan(60_000);
  });
});

describe("on-session-created: the customer's language, all of it", () => {
  // Manager → Email holds the subject, title and subtitle of each language; everything else is in the function.
  const template = (language: string) => ({ language, sender_name: "S", subject_template: "s", header_title: "T", header_subtitle: "ST", footer_store_name: "F" });
  const ITALIAN = /\b(Ciao|Il tuo|Inviato|verificata|categorie|Guarda la|secondi per|consulente|PERFETTO|OTTIMO|BUON|TROVATO|sconto|negozio)\b/i;

  it("has Italian to look for (the check below would notice it)", async () => {
    world.tables.email_template = [template("it")];
    await deliver();
    expect(world.mails[0].htmlContent).toMatch(ITALIAN);
  });

  it.each([["en", "Hi", "Sent to"], ["pt", "Olá", "Enviado para"], ["es", "Hola", "Enviado a"], ["fr", "Bonjour", "Envoyé à"]])(
    "%s: no Italian is left, at any percentage", async (language, hello, sentTo) => {
      world.tables.email_template = [template(language)];
      for (const match_percent of [95, 85, 70, 50]) await deliver({ language, match_percent });
      expect(world.mails).toHaveLength(4);
      for (const { htmlContent } of world.mails) {
        expect(htmlContent.match(ITALIAN)?.[0]).toBeUndefined();
        expect(htmlContent).toContain(`>${hello} Mario,`);
        expect(htmlContent).toContain(sentTo);
        // the footer leads to the privacy notice in the customer's language; nothing claims what the app does not do (encryption, a barcode a till could read)
        expect(htmlContent).toMatch(/\/privacy\?lang=(it|en|pt|es|fr)"/);
        expect(htmlContent).not.toMatch(/crittografati|encrypted|encriptados|cifrados|chiffrées|<svg[^>]*>\s*<rect/i);
        expect(htmlContent).not.toContain("undefined");
      }
    });

  it("the discount is for the product of the match, in every language: nothing promises it on another one", async () => {
    const said = { it: "solo su questo prodotto", en: "for this product only", pt: "só para este produto", es: "solo para este producto", fr: "que pour ce produit" };
    world.tables.email_template = Object.keys(said).map(template);
    for (const language of Object.keys(said)) await deliver({ language });
    world.mails.forEach((mail, i) => {
      expect(mail.htmlContent).toContain(Object.values(said)[i]);
      expect(mail.htmlContent).not.toMatch(/qualsiasi altro|any other|qualquer outro|cualquier otro|ou un autre/i);
    });
    expect(world.mails).toHaveLength(5);
  });
});

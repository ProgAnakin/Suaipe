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
  brevo: () => Promise<Response>;
  mails: Array<{ subject: string; htmlContent: string; to: Array<{ email: string }> }>;
}
let world: World;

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
        maybeSingle: async () => ({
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

const source = readFileSync(resolve(__dirname, "../../supabase/functions/on-session-created/index.ts"), "utf8");
const compiled = ts.transpileModule(source.replace(/^import .*$/gm, ""), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
let handler: (req: Request) => Promise<Response>;
new Function("serve", "createClient", "Deno", "fetch", "console", compiled)(
  (h: typeof handler) => { handler = h; },
  client,
  { env: { get: (key: string) => ENV[key] } },
  async (_url: string, init: { body: string }) => { world.mails.push(JSON.parse(init.body)); return world.brevo(); },
  { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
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
    rpc: [], updates: [], updateErrors: 0, mails: [],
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

  it("escapes a name that carries HTML", async () => {
    await deliver({ nome: "<img src=x onerror=alert(1)>" });
    expect(world.mails[0].htmlContent).not.toContain("<img src=x");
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
        expect(htmlContent).toContain(`${hello} <span`);
        expect(htmlContent).toContain(sentTo);
        expect(htmlContent).not.toContain("undefined");
      }
    });
});

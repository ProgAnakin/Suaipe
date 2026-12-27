import { readFileSync } from "fs";
import { resolve } from "path";
import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Runs the real source of the Edge Function against stand-ins (see onSessionCreated.test.ts): who may write in the CRM sheet.

type Handler = (req: Request) => Promise<Response>;
const source = readFileSync(resolve(__dirname, "../../supabase/functions/relay-to-sheets/index.ts"), "utf8");
const compiled = ts.transpileModule(source.replace(/^import .*$/gm, ""), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;

const ROLES: Record<string, string> = { boss: "manager", local: "consulente_responsabile", trainee: "consulente" };
let written: Array<Record<string, string>>;

function start(env: Record<string, string> = {}) {
  let handler!: Handler;
  const all: Record<string, string> = { GOOGLE_SHEETS_WEBHOOK_URL: "https://sheet.test", SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "s", ...env };
  const client = () => ({
    auth: { getUser: async (token: string) => token in ROLES || token === "nobody" ? { data: { user: { id: token } }, error: null } : { data: { user: null }, error: { message: "bad jwt" } } },
    from: () => {
      let user = "", roles: string[] = [];
      const q = {
        select: () => q, eq: (_: string, id: string) => { user = id; return q; }, in: (_: string, list: string[]) => { roles = list; return q; }, limit: () => q,
        maybeSingle: async () => ({ data: roles.includes(ROLES[user]) ? { role: ROLES[user] } : null, error: null }),
      };
      return q;
    },
  });
  new Function("serve", "createClient", "Deno", "fetch", "console", compiled)(
    (h: Handler) => { handler = h; }, client, { env: { get: (k: string) => all[k] } },
    async (_: string, init: { body: string }) => { written.push(JSON.parse(init.body)); return new Response("ok"); }, { error: vi.fn() },
  );
  return (token: string, body: BodyInit = JSON.stringify({ nome: "Ana", email: "ana@example.com" }), headers: Record<string, string> = {}) =>
    handler(new Request("https://fn.test", { method: "POST", headers: { authorization: `Bearer ${token}`, ...headers }, body, duplex: "half" } as RequestInit));
}

beforeEach(() => { written = []; });

describe("relay-to-sheets", () => {
  it.each(["boss", "local"])("%s may write", async (who) => {
    expect((await start()(who)).status).toBe(200);
    expect(written).toEqual([{ nome: "Ana", email: "ana@example.com" }]);
  });

  it.each(["trainee", "nobody", "forged", ""])("'%s' writes nothing, and is not told why", async (who) => {
    const res = await start()(who);
    expect(await res.json()).toEqual({ ok: true });
    expect(written).toHaveLength(0);
  });

  it("refuses a body over 16 KB, whether it says so or not", async () => {
    const big = JSON.stringify({ nome: "x".repeat(20_000) });
    expect((await start()("boss", big, { "content-length": String(big.length) })).status).toBe(413);
    const chunks = new ReadableStream({ start(c) { for (let i = 0; i < 20; i++) c.enqueue(new TextEncoder().encode("x".repeat(1_000))); c.close(); } });
    expect((await start()("boss", chunks)).status).toBe(413);
    expect(written).toHaveLength(0);
  });

  it("keeps a formula as text, and only the known columns", async () => {
    await start()("boss", JSON.stringify({ nome: "=IMPORTXML(1)", evil: "x", match: 90 }));
    expect(written).toEqual([{ nome: "'=IMPORTXML(1)" }]);
  });

  it("no ALLOWED_ORIGIN: no browser is let in", async () => {
    expect((await start()("boss")).headers.get("access-control-allow-origin")).toBeNull();
    expect((await start({ ALLOWED_ORIGIN: "https://kiosk.test" })("boss")).headers.get("access-control-allow-origin")).toBe("https://kiosk.test");
  });
});

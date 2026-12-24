import { readFileSync } from "fs";
import { resolve } from "path";
import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Runs the real source of the Edge Function against stand-ins (see onSessionCreated.test.ts). How the DATABASE counts is
// proved in supabase/tests; here, that the function reports every attempt to it and obeys the answer.

type Args = Record<string, unknown>;
type Answer = { data: unknown; error: { code?: string; message: string } | null };
const source = readFileSync(resolve(__dirname, "../../supabase/functions/verify-pin/index.ts"), "utf8");
const compiled = ts.transpileModule(source.replace(/^import .*$/gm, ""), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;

const ORIGIN = "https://kiosk.test";
let rpc: ReturnType<typeof vi.fn<(name: string, args: Args) => Promise<Answer>>>;

/** A fresh instance: what a cold start leaves of the function's memory. */
function start(env: Record<string, string> = {}) {
  let handler!: (req: Request) => Promise<Response>;
  const all: Record<string, string> = { STAFF_PIN: "482159", SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "s", ALLOWED_ORIGIN: ORIGIN, ...env };
  new Function("serve", "createClient", "Deno", "console", compiled)(
    (h: typeof handler) => { handler = h; }, () => ({ rpc }), { env: { get: (k: string) => all[k] } }, { warn: vi.fn(), error: vi.fn() },
  );
  return async (pin: string, { body = {}, headers = {} }: { body?: Args; headers?: Record<string, string> } = {}) => {
    const res = await handler(new Request("https://fn.test", {
      method: "POST", headers: { "cf-connecting-ip": "203.0.113.7", ...headers }, body: JSON.stringify({ pin_input: pin, client_id: "ipad", ...body }),
    }));
    return res.json() as Promise<{ valid: boolean; locked_seconds: number }>;
  };
}
const counted = async (_: string, args: Args) => ({ data: { valid: args.p_secret_valid, locked_seconds: 0 }, error: null });

beforeEach(() => { rpc = vi.fn(counted); });

describe("verify-pin with the STAFF_PIN secret", () => {
  it("reports right and wrong attempts to the database, never the PIN itself", async () => {
    const guess = start();
    expect(await guess("482159")).toEqual({ valid: true, locked_seconds: 0 });
    expect(await guess("000000")).toEqual({ valid: false, locked_seconds: 0 });
    expect(rpc.mock.calls.map(([name, a]) => [name, a.p_secret_valid, a.p_client_id, a.p_ip_address])).toEqual([
      ["record_staff_pin_attempt", true, "ipad", "203.0.113.7"], ["record_staff_pin_attempt", false, "ipad", "203.0.113.7"],
    ]);
    expect(JSON.stringify(rpc.mock.calls)).not.toMatch(/482159|000000/);
  });

  it("a cold start does not reopen a lockout: the database's answer wins over the right PIN", async () => {
    rpc.mockResolvedValue({ data: { valid: false, locked_seconds: 87 }, error: null });
    expect(await start()("482159")).toEqual({ valid: false, locked_seconds: 87 });
  });

  it("an attempt that could not be counted is refused, even with the right PIN", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "57014", message: "timeout" } });
    expect(await start()("482159")).toEqual({ valid: false, locked_seconds: 0 });
  });

  it("before the migration it works as it did, counting in memory: five wrong PINs lock the address", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "not found" } });
    const guess = start();
    expect((await guess("482159")).valid).toBe(true);
    for (let i = 0; i < 5; i++) expect(await guess("000000")).toEqual({ valid: false, locked_seconds: 0 });
    const locked = await guess("482159");
    expect(locked.valid).toBe(false);
    expect(locked.locked_seconds).toBeGreaterThan(0);
  });

  it("names the address the platform saw, and strips what the database cannot store", async () => {
    const guess = start();
    await guess("1", { body: { client_id: "a\0b\ud800c", user_agent: "iPad 😀\0" }, headers: { "x-forwarded-for": "1.2.3.4" } });
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_client_id: "abc", p_user_agent: "iPad 😀", p_ip_address: "203.0.113.7" });
  });

  it("a page of another site gets nothing, and nothing is counted for it", async () => {
    expect(await start()("482159", { headers: { origin: "https://evil.test" } })).toEqual({ valid: false, locked_seconds: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("verify-pin without the secret", () => {
  it("leaves both the comparison and the count to the database", async () => {
    rpc.mockResolvedValue({ data: { valid: true, locked_seconds: 0 }, error: null });
    expect(await start({ STAFF_PIN: "" })("4821")).toEqual({ valid: true, locked_seconds: 0 });
    expect(rpc).toHaveBeenCalledWith("verify_staff_pin", { pin_input: "4821", client_id: "ipad", user_agent: "", ip_address: "203.0.113.7" });
  });
});

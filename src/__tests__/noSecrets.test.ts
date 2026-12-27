import { execFileSync } from "child_process";
import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";

// No private key may be committed: what is pushed to a repository stays in its history. Runs on every tracked text file, in CI too.

const PATTERNS: Record<string, RegExp> = {
  "Supabase secret key": /sb_secret_[A-Za-z0-9_-]{20,}/g,
  "Supabase access token": /\bsbp_[a-f0-9]{40}\b/g,
  "Brevo API key": /\bxkeysib-[a-f0-9]{64}/g,
  "Google Apps Script endpoint": /script\.google\.com\/macros\/s\/AKfy[\w-]{30,}/g,
  "Google API key": /\bAIza[\w-]{35}\b/g,
  "AWS key": /\bAKIA[0-9A-Z]{16}\b/g,
  "GitHub token": /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{60,})/g,
  "Stripe key": /\b[sr]k_live_[A-Za-z0-9]{20,}/g,
  "Sentry token": /\bsntry[su]_[\w+/=-]{40,}/g,
  "private key": /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----\s*[A-Za-z0-9+/]{40}/g,
  "database URL with a password": /postgres(?:ql)?:\/\/\w+:(?!postgres@|password@|\[|<|\$)[^@\s"'`]{8,}@(?!127\.0\.0\.1|localhost)/g,
};

/** A Supabase JWT whose role is not the public one. */
const privateJwts = (text: string) => (text.match(/\beyJ[\w-]{10,}\.eyJ[\w-]{20,}\.[\w-]{40,}/g) ?? [])
  .filter((jwt) => /"role":\s*"service_role"/.test(Buffer.from(jwt.split(".")[1], "base64url").toString()));

const find = (text: string) => [
  ...Object.entries(PATTERNS).filter(([, re]) => { re.lastIndex = 0; return re.test(text); }).map(([name]) => name),
  ...(privateJwts(text).length ? ["service-role key"] : []),
];

describe("no private key is committed", () => {
  it("the patterns recognise what they are for", () => {
    const jwt = ["eyJhbGciOiJIUzI1NiJ9", Buffer.from(JSON.stringify({ iss: "supabase", role: "service_role" })).toString("base64url"), "x".repeat(43)].join(".");
    expect(find(`KEY=${jwt}`)).toEqual(["service-role key"]);
    expect(find("sb_" + "secret_" + "a1".repeat(12))).toEqual(["Supabase secret key"]);
    expect(find("xkeysib" + "-" + "ab".repeat(32))).toEqual(["Brevo API key"]);
  });

  it("in any tracked file", () => {
    const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0")
      .filter((f) => f && !/\.(png|jpe?g|webp|gif|ico|icns|mp[34]|wav|woff2?|glb|blend|pdf|zip)$/i.test(f));
    const hits = files.flatMap((f) => {
      try { return find(readFileSync(f, "utf8")).map((what) => `${f}: ${what}`); } catch { return []; } // deleted but not yet committed
    });
    expect(files.length).toBeGreaterThan(200);
    expect(hits).toEqual([]);
  });
});

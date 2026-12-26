// The production build behind the production security headers, with the in-memory backend on the SAME origin: a simulator's
// Safari cannot be intercepted the way Playwright intercepts a browser, so here the requests really travel.
import { createServer, type Server, type ServerResponse } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import type { Request as PwRequest, Route } from "@playwright/test";
import { MockBackend } from "../support/mock-backend";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json",
};

const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> };
/** What the stores get, minus the two rules that send plain http to https: this server has no certificate. */
const HEADERS = Object.fromEntries(vercel.headers[0].headers
  .filter((h) => h.key !== "Strict-Transport-Security")
  .map((h) => [h.key, h.value.replace("upgrade-insecure-requests;", "")]));

/** Runs before the app: keeps every error the page raises where the driver can read it. */
const PROBE = `(() => {
  const errors = (window.__errors = []);
  addEventListener("error", (e) => { if (e.message) errors.push("error: " + e.message); });
  addEventListener("unhandledrejection", (e) => errors.push("rejection: " + (e.reason && e.reason.message || e.reason)));
  addEventListener("securitypolicyviolation", (e) => errors.push("csp: " + e.violatedDirective + " " + e.blockedURI));
  // a simulated finger is lifted at 0,0 wherever it was (a flaw of safaridriver, not of iPadOS): put it back where it last was
  let last = null;
  addEventListener("pointermove", (e) => { last = e; }, true);
  addEventListener("pointerdown", (e) => { last = e; }, true);
  addEventListener("pointerup", (e) => {
    if (!e.isTrusted || e.clientX || e.clientY || !last) return;
    e.stopImmediatePropagation();
    e.target.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true, composed: true, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: true, clientX: last.clientX, clientY: last.clientY, screenX: last.screenX, screenY: last.screenY }));
  }, true);
})();`;

export interface Kiosk { url: string; backend: MockBackend; /** how many requests have arrived */ hits: () => number; /** the shop's internet: false = every connection is dropped */ online: (on: boolean) => void; close: () => void }

export async function serve(dist: string, port: number, backend: MockBackend): Promise<Kiosk> {
  let on = true, hits = 0;
  const index = () => readFileSync(join(dist, "index.html"), "utf8").replace("<head>", '<head><script src="/__probe.js"></script>');
  const send = (res: ServerResponse, status: number, type: string, body: string | Buffer) => { res.writeHead(status, { ...HEADERS, "Content-Type": type }); res.end(body); };

  const server: Server = createServer((req, res) => {
    hits++;
    if (!on) return void req.socket.destroy();
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    if (/^\/(rest|auth|functions|storage|realtime)\/v1/.test(url.pathname)) {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => chunks.push(c)).on("end", () => {
        const request = { url: () => url.href, method: () => req.method ?? "GET", postData: () => Buffer.concat(chunks).toString() || null, headers: () => req.headers as Record<string, string> };
        const route = {
          fulfill: async (r: { status: number; headers: Record<string, string>; body: string }) => { res.writeHead(r.status, r.headers); res.end(r.status === 204 ? undefined : r.body); },
          abort: async () => { req.socket.destroy(); },
        };
        void backend.handle(route as unknown as Route, request as unknown as PwRequest);
      });
      return;
    }
    if (url.pathname === "/__probe.js") return send(res, 200, TYPES[".js"], PROBE);
    if (url.pathname === "/__blank") return send(res, 200, TYPES[".html"], "<!doctype html><title>blank</title>");
    const file = join(dist, normalize(decodeURIComponent(url.pathname)));
    if (file.startsWith(dist) && url.pathname !== "/" && url.pathname !== "/index.html" && existsSync(file) && statSync(file).isFile()) return send(res, 200, TYPES[extname(file)] ?? "application/octet-stream", readFileSync(file));
    send(res, 200, TYPES[".html"], index());
  });
  await new Promise<void>((ready) => server.listen(port, "127.0.0.1", ready));
  return { url: `http://127.0.0.1:${port}`, backend, hits: () => hits, online: (v) => { on = v; if (!v) server.closeAllConnections(); }, close: () => { server.closeAllConnections(); server.close(); } };
}

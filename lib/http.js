// Small helpers shared by every API route.
import { createHash } from "node:crypto";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// One line of JSON for each failure on our side, so the log can be searched by route or by the ID the visitor's response
// carried (x-vercel-id). Never the query, the body or who was asking: addresses can hold a key, and bodies hold messages.
export function logError(req, e, status = 500) {
  const h = (req && req.headers) || {}, path = String((req && req.url) || "").split("?")[0], on = req && req.query && (req.query.on || req.query.kind || req.query.op);
  console.error(JSON.stringify({ level: "error", status, method: (req && req.method) || "", path, on: typeof on === "string" ? on.slice(0, 20) : "", request: String(h["x-vercel-id"] || ""), error: (e && e.message) || String(e), code: (e && e.code) || "", stack: (e && e.stack) || "" }));
}

// Wraps a route: checks the method, turns thrown HttpErrors into JSON errors,
// and never caches responses.
export function route(methods, fn) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      if (!methods.includes(req.method)) throw new HttpError(405, "That request method isn't supported here.");
      const out = await fn(req, res);
      res.status(200).json(out ?? { ok: true });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status >= 500) logError(req, e, status);
      res.status(status).json({
        error: status === 500 ? "Something went wrong on the server. Try again in a moment." : e.message,
      });
    }
  };
}

// Runs a handler that sends a photo, with the same care for errors as route(): a failure is logged, never cached, and never
// says more than that it happened.
export const photoRoute = (fn) => async (req, res) => {
  try { return await fn(req, res); } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status >= 500) logError(req, e, status);
    res.statusCode = status;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end("Something went wrong.");
  }
};

export function readBody(req) {
  let b;
  try {
    b = req.body;
  } catch {
    throw new HttpError(400, "The request body isn't valid JSON.");
  }
  if (typeof b === "string") {
    try {
      b = JSON.parse(b);
    } catch {
      throw new HttpError(400, "The request body isn't valid JSON.");
    }
  }
  return b && typeof b === "object" && !Array.isArray(b) ? b : {};
}

// The connection a request came over. An IPv6 connection hands each device its own changing address, so only the part they
// share (the first four groups) is used.
export function clientIp(req) {
  const h = (req && req.headers) || {};
  const ip = String(h["x-forwarded-for"] || h["x-real-ip"] || "").split(",")[0].trim() || (req && req.socket && req.socket.remoteAddress) || "unknown";
  if (!ip.includes(":")) return ip;
  if (/^::ffff:[\d.]+$/i.test(ip)) return ip.slice(7);
  const [a, b = ""] = ip.toLowerCase().split("::"), left = a ? a.split(":") : [], right = b ? b.split(":") : [];
  const all = ip.includes("::") ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left;
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":") + "::";
}

export const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Where the site says it lives (canonical links, sitemap, JSON-LD, links in trip planner answers): SITE_URL, else the
// production domain Vercel provides, else the host the request came to.
export function siteBase(req) {
  const set = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL : "");
  if (set) return set.replace(/\/+$/, "");
  const host = String((req.headers && (req.headers["x-forwarded-host"] || req.headers.host)) || "angler-club.vercel.app").split(",")[0].trim().replace(/[^A-Za-z0-9.:-]/g, "");
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  return (local ? "http://" : "https://") + host;
}

// A stable key for an anonymous caller, for rate limits: a hash of the address (and browser), never the address itself.
export function clientKey(req) {
  const h = (req && req.headers) || {};
  return createHash("sha256").update(clientIp(req) + "|" + String(h["user-agent"] || "").slice(0, 80)).digest("hex").slice(0, 20);
}

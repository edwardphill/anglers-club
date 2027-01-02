// The one email the site sends: a note to the site's owner when someone signs up. It goes through Resend (resend.com), and
// only when RESEND_API_KEY is set, so a copy of the site without one sends nothing. It never holds up or fails a sign-in:
// the wait is short, every error is swallowed, and a day's notes are capped so a flood of made-up names can't fill an inbox.
//
//   RESEND_API_KEY   the key from Resend
//   SIGNUP_EMAIL_TO  who gets the note (default: the first address in ADMIN_EMAILS)
//   MAIL_FROM        who it is from (default: Resend's test sender, which only delivers to the Resend account's own address)
import { adminEmails, limit } from "./auth.js";
import { siteBase } from "./http.js";

const WAIT_MS = 4000, A_DAY = 40;
const line = (v, max) => String(v || "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);   // a typed name can't start a new line or header

// Builds the note. `how`: "google", "name" or "added-google" (someone with a name who has now signed in with Google).
export function signupNote({ name, email, how }, base) {
  const who = line(name, 60) || "No name", at = line(email, 120);
  const subject = how === "added-google" ? `${who} added Google sign-in on TVAngler` : `New signup on TVAngler: ${who}`;
  const text = [
    how === "added-google" ? `${who} already had a name on the site and has now signed in with Google.` : `${who} just signed up ${how === "google" ? "with Google" : "with a name only"}.`,
    at ? `Email: ${at}` : "No email: names-only signups don't give one.",
    "", `Everyone who has signed up: ${base}/admin#ad-people`,
  ].join("\n");
  return { subject, text };
}

// Sends it. Resolves to true when Resend took it, false otherwise; never rejects.
export async function tellOwner(person, { req, send = fetch } = {}) {
  try {
    const key = process.env.RESEND_API_KEY, to = process.env.SIGNUP_EMAIL_TO || adminEmails()[0];
    if (!key || !to || process.env.VERCEL_ENV === "preview") return false;
    if (person.email && adminEmails().includes(String(person.email).toLowerCase())) return false;   // the owner's own sign-in
    await limit("mail:signup", A_DAY, 24 * 3600e3);
    const r = await send("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(WAIT_MS),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM || "TVAngler <onboarding@resend.dev>", to: [to], ...signupNote(person, siteBase(req)) }),
    });
    if (!r.ok) console.error("signup note refused", r.status);
    return r.ok;
  } catch (e) {
    if (!(e && e.status === 429)) console.error("signup note failed", e && e.name);
    return false;
  }
}

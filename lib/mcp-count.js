// How much the MCP server at /mcp is used, for the admin page: one total for each day, kind of caller and tool. Callers say who
// they are in their own words, so this goes by the name each gives. Nothing else about a caller or a question is kept, and
// a made-up name can't add a row: every caller is put under one of the names below.
import { q, ensureSchema } from "./db.js";
import { limit, keyed } from "./auth.js";
import { clientIp } from "./http.js";
import { dayOf } from "./visits.js";

const PER_HOUR = 2000;   // requests counted from one connection (an assistant company sends all its people from a few)
export const CHECKER = "Directories and checkers", UNSAID = "Didn't say";
// The first that fits. An assistant's own fetcher can carry a link to its maker, which otherwise marks a directory.
const WHO = [
  [/^claude-?code/i, "Claude Code"], [/claude-user|^claude-ai\b|^claude\b(?!bot)/i, "Claude"], [/chatgpt|openai-mcp/i, "ChatGPT"],
  [/\+?https?:\/\/|bot\b|prob(e|er)\b|crawl|spider|scan|check|monitor|audit|index|registry|director(y|ies)|glama|smithery|inspector|verif|survey|collector/i, CHECKER],
  [/codex/i, "Codex"], [/cursor/i, "Cursor"], [/visual[ -]studio[ -]code|vscode|copilot/i, "VS Code or Copilot"], [/gemini|antigravity/i, "Gemini"], [/mistral/i, "Mistral"], [/perplexity/i, "Perplexity"],
  [/windsurf|zed\b|cline|roo-code|kilo-code|goose|librechat|lobehub|opencode|raycast|jetbrains|n8n|continue-cli|cherry studio|crush|amp-mcp|dust-mcp|jan-/i, "Another AI app"],
];
const named = (s) => { const w = s && WHO.find(([re]) => re.test(s)); return w ? w[1] : ""; };
// What the caller calls itself in the message wins over the program it is built with, unless that program is a checker's.
export function whoCalls(ua, client) {
  const a = named(String(ua || "").slice(0, 300)), b = named(typeof client === "string" ? client.slice(0, 100) : "");
  return a === CHECKER ? a : b || a || UNSAID;
}

// Adds one request. Never throws and never holds an answer up for long: an assistant's answer matters more than the count.
export async function countCall(req, client, tool) {
  if (process.env.VERCEL_ENV === "preview") return;   // test copies share the live database
  const add = async () => {
    await ensureSchema();
    await limit("mcp:" + keyed("mcp:" + clientIp(req)).slice(0, 32), PER_HOUR, 3600e3);
    await q("insert into mcp_calls (day, who, tool, n) values ($1, $2, $3, 1) on conflict (day, who, tool) do update set n = mcp_calls.n + 1", [dayOf(Date.now()), whoCalls((req.headers || {})["user-agent"], client), tool]);
  };
  let t;
  await Promise.race([add().catch((e) => { if (!(e && e.status === 429)) console.error("MCP count: " + (e && e.message)); }), new Promise((r) => { t = setTimeout(r, 1500); })]);
  clearTimeout(t);
}

// For the admin page. `days` are the days shown, oldest first. Tools are counted when used; the rest is looking around (reading the list of tools).
export async function mcpUse(days, titles) {
  const [first] = await q("select min(day) as day from mcp_calls"), since = (first && first.day) || null, week = days[days.length - 7], today = days[days.length - 1];
  const rows = await q("select day, who, tool, n from mcp_calls where day >= $1", [days[0]]);
  const bot = (r) => r.who === CHECKER || r.who === UNSAID, sum = (list) => ({ today: list.filter((r) => r.day === today).reduce((t, r) => t + r.n, 0), week: list.filter((r) => r.day >= week).reduce((t, r) => t + r.n, 0), month: list.reduce((t, r) => t + r.n, 0) });
  const by = (list, key, name) => [...new Set(list.map((r) => r[key]))].map((k) => ({ name: name(k), ...sum(list.filter((r) => r[key] === k)) })).sort((a, b) => b.month - a.month);
  const used = rows.filter((r) => r.tool);
  return {
    since, used: sum(used), byAssistants: sum(used.filter((r) => !bot(r))),
    days: days.map((day) => { const on = rows.filter((r) => r.day === day), n = (list) => list.reduce((t, r) => t + r.n, 0); return { day, assistants: since && day >= since ? n(on.filter((r) => !bot(r))) : null, others: since && day >= since ? n(on.filter(bot)) : null }; }),
    tools: by(used, "tool", (t) => titles[t] || t), callers: by(rows, "who", (w) => w).map((c) => ({ ...c, tools: sum(used.filter((r) => r.who === c.name)) })),
  };
}

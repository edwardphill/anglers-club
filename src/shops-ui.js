// Fly shops and guides in the page: the "From the shops" and "Guides" cards in the Fly Picker's results, and one panel with
// Messages, Shops, Guides, My shop and the guide's own page. Inlined by scripts/build.mjs after the club script, so it can use the
// page's own helpers (api, esc, S, toast, ensureIdentity, myName, todayStr, DATA).
(function () {
  "use strict";
  const SH = { tab: "messages", thread: null, threads: [], msgs: [], shops: null, guides: null, myGuide: null, mine: null, compose: null, draft: null, err: "", note: "", busy: false, unread: 0, last: null };
  let dlgEl = null, poll = null, badgeTimer = null, btn = null, cache = {};

  const sget = (op, q) => api("shops?" + new URLSearchParams({ op, ...(q || {}) }).toString());
  const spost = (op, body) => api("shops", { method: "POST", body: { op, ...body } }).then((out) => { if (op !== "thread_read") flyTrack("shop_action", { action: op }); return out; });
  const signedIn = () => !!(S.auth && S.auth.token);
  const riverName = (k) => (typeof DATA !== "undefined" && DATA.rivers && DATA.rivers[k] ? DATA.rivers[k].name : k);
  const rivers = () => (typeof DATA !== "undefined" && DATA.rivers ? Object.entries(DATA.rivers).map(([k, r]) => [k, r.name]) : []);
  const ageText = (d) => (d <= 0 ? "today" : d === 1 ? "yesterday" : d + " days ago");
  const where = (s) => [s.city, s.state].filter(Boolean).join(", ");
  const TRIPS = { wade: "Wade trips", float: "Float trips", beginner: "Beginner lessons", family: "Kids and families", multiday: "Multi-day trips" };
  const igUrl = (h) => "https://www.instagram.com/" + encodeURIComponent(h) + "/";
  const igLinks = (hs) => (hs || []).map((h) => `<a href="${esc(igUrl(h))}" target="_blank" rel="noopener nofollow">@${esc(h)}</a>`).join(", ");
  const fliesText = (fl) => (fl || []).map((f) => f.name + (f.size ? " " + f.size : "")).join(", ");

  const css = `
.sx-btn{text-decoration:none;font:500 .85rem/1 var(--caps);letter-spacing:0;background:var(--paper);border:1px solid var(--hair);border-radius:8px;color:var(--ink);padding:9px 12px;cursor:pointer;display:inline-flex;gap:8px;align-items:center;flex:none}
.sx-btn:hover{border-color:var(--green);color:var(--green)}
.sx-dot{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--oxblood);color:#fff;font:600 .68rem/1 var(--body);letter-spacing:0}
.sx-tabs{display:flex;gap:18px;border-bottom:1px solid var(--hair);padding:0 22px;flex:none}
.sx-tab{background:none;border:0;border-bottom:2px solid transparent;padding:12px 0 9px;font:500 .88rem/1 var(--caps);letter-spacing:0;color:var(--muted);cursor:pointer}
.sx-tab[aria-selected="true"]{color:var(--ink);border-bottom-color:var(--ink)}
.sx-row{display:grid;grid-template-columns:1fr auto;gap:4px 12px;align-items:baseline;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--hair);padding:12px 0;cursor:pointer;color:var(--ink)}
.sx-row:hover{background:var(--green-wash)}
.sx-row .t{font:600 1rem/1.25 var(--serif)}
.sx-row .s{grid-column:1;color:var(--muted);font-size:.95rem}
.sx-row .w{grid-column:2;grid-row:1;color:var(--muted);font-size:.85rem}
.sx-bubbles{display:grid;gap:10px;align-content:start}
.sx-b{max-width:86%;padding:9px 13px;border:1px solid var(--hair);background:var(--paper);white-space:pre-wrap;overflow-wrap:anywhere}
.sx-b.me{justify-self:end;background:var(--green);color:var(--green-ink);border-color:var(--green)}
.sx-b small{display:block;opacity:.7;font-size:.78rem;margin-top:3px}
.sx-ph{max-width:100%;max-height:260px;object-fit:contain;border:1px solid var(--hair);background:var(--ground)}
.sx-inc label{display:flex;gap:8px;align-items:center;text-transform:none;letter-spacing:0;font-weight:500;color:var(--ink)}
.sx-card{border:1px solid var(--hair);padding:14px 16px;display:grid;gap:10px;background:var(--paper)}
.sx-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.sx-rivers{display:flex;flex-wrap:wrap;gap:6px 14px}
.sx-rivers label{display:inline-flex;gap:6px;align-items:center;font-size:.98rem}
.sx-ok{color:var(--green)}
@media (max-width:520px){.sx-grid{grid-template-columns:1fr}}`;

  function dlg() {
    if (dlgEl) return dlgEl;
    document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
    dlgEl = document.createElement("dialog");
    dlgEl.className = "sheet"; dlgEl.id = "shop-dlg"; dlgEl.setAttribute("aria-label", "Shops and messages");
    dlgEl.innerHTML = `<div class="sh" id="shop-body"></div>`;
    document.body.append(dlgEl);
    dlgEl.addEventListener("click", onClick);
    dlgEl.addEventListener("submit", onSubmit);
    dlgEl.addEventListener("close", () => { clearInterval(poll); poll = null; refreshUnread(); });
    return dlgEl;
  }
  const body = () => document.getElementById("shop-body");

  // ---------- opening ----------
  async function open(tab, opts) {
    opts = opts || {};
    SH.err = ""; SH.note = "";
    if (opts.compose || tab === "messages" || tab === "mine" || tab === "gprofile") {
      const ok = await ensureIdentity(tab === "mine" ? "Sign in to manage your shop. Use the Google address the shop's invite was sent to." : tab === "gprofile" ? "Add your name to start your guide page. You'll sign in with Google to publish it." : "Add your name to message a shop or guide. It's saved on this device.");
      if (!ok) return;
    }
    SH.tab = tab; SH.thread = null; SH.compose = opts.compose || null; SH.draft = null;
    const d = dlg();
    if (!d.open) { try { d.showModal(); } catch (e) { d.setAttribute("open", ""); } }
    paint();
    await load();
  }

  async function load() {
    try {
      if (signedIn()) {
        const [t, m, g] = await Promise.all([sget("threads"), sget("mine"), sget("myguide")]);
        SH.threads = t.threads; SH.mine = m; SH.myGuide = g;
        SH.unread = t.threads.filter((x) => x.unread).length; setBadge();
      }
      const toGuide = SH.compose && SH.compose.kind === "guide";
      if (SH.tab === "shops" || SH.tab === "gprofile" || (SH.compose && !toGuide)) SH.shops = (await sget("shops")).shops;
      if (SH.tab === "guides" || toGuide) SH.guides = (await sget("guides")).guides;
    } catch (e) { SH.err = e.message; }
    paint();
  }

  // ---------- painting ----------
  function top() {
    const hasShop = SH.mine && (SH.mine.shops.length || SH.mine.admin || (SH.mine.claims || []).length);
    const tab = (k, label, extra) => `<button class="sx-tab" type="button" role="tab" data-sx="tab" data-tab="${k}" aria-selected="${SH.tab === k}">${label}${extra || ""}</button>`;
    const hasGuide = SH.myGuide && SH.myGuide.guide;
    return `<div class="sh-top"><span class="lab">Messages</span><button class="icon-btn" type="button" data-sx="close" aria-label="Close">×</button></div>
      <div class="sx-tabs" role="tablist">${tab("messages", "Messages", SH.unread ? ` <span class="sx-dot">${SH.unread}</span>` : "")}${hasShop ? tab("mine", "My shop") : ""}${tab("gprofile", hasGuide ? "My guide page" : "I'm a guide")}</div>`;
  }

  function paint() {
    const el = body(); if (!el) return;
    const keep = el.querySelector(".sh-scroll"), y = keep ? keep.scrollTop : 0;
    let inner = "";
    if (SH.compose) inner = composeView();
    else if (SH.thread) inner = threadView();
    else if (SH.tab === "messages") inner = messagesView();
    else if (SH.tab === "shops") inner = shopsView();
    else if (SH.tab === "guides") inner = guidesView();
    else if (SH.tab === "gprofile") inner = guideFormView();
    else inner = mineView();
    el.innerHTML = top() + `<div class="sh-scroll">${SH.err ? `<p class="err" role="alert">${esc(SH.err)}</p>` : ""}${SH.note ? `<p class="sx-ok" role="status">${esc(SH.note)}</p>` : ""}${inner}</div>`;
    const sc = el.querySelector(".sh-scroll"); if (sc) sc.scrollTop = SH.thread ? sc.scrollHeight : y;
    const gb = el.querySelector("#gd-g"); if (gb && typeof renderGoogleButton === "function") renderGoogleButton(gb);
  }

  function messagesView() {
    if (!signedIn()) return `<p class="muted">Add your name to message a shop or guide.</p>`;
    if (!SH.threads.length) return `<p class="muted">No conversations yet. Ask a shop about its river report from the <button class="linkish" type="button" data-sx="tab" data-tab="shops">Shops</button> tab or the Fly Picker, or message a guide from the <button class="linkish" type="button" data-sx="tab" data-tab="guides">Guides</button> tab.</p>`;
    return `<div>${SH.threads.map((t) => `<button class="sx-row" type="button" data-sx="thread" data-id="${esc(t.id)}">
      <span class="t">${esc(t.side === "shop" ? t.from + " → " + t.shop.name : t.shop.name)}${t.unread ? ` <span class="sx-dot" aria-label="unread">•</span>` : ""}</span>
      <span class="w">${esc(ago(t.last))}</span><span class="s">${esc(t.subject)}${t.kind === "guide" ? " · guide" : ""}${t.status === "closed" ? " · closed" : ""}</span></button>`).join("")}</div>`;
  }

  function threadView() {
    const t = SH.thread;
    const msgs = SH.msgs.map((m) => {
      const mine = t.side === "shop" ? m.fromShop : !m.fromShop;
      const who = mine ? "You" : m.fromShop ? t.shop.name : t.from;
      return `<div class="sx-b${mine ? " me" : ""}">${esc(m.body)}<small>${esc(who)} · ${esc(ago(m.at))}</small></div>`;
    }).join("");
    return `<div class="tool-row"><button class="btn ghost small" type="button" data-sx="back">← All messages</button>
        ${t.side === "shop" ? `<button class="btn ghost small" type="button" data-sx="status" data-to="${t.status === "closed" ? "replied" : "closed"}">${t.status === "closed" ? "Reopen" : "Close conversation"}</button>` : ""}</div>
      <div><h2 style="font-size:1.4rem">${esc(t.subject)}</h2><p class="muted">${esc(t.side === "shop" ? "From " + t.from : t.shop.name)}</p></div>
      <div class="sx-bubbles" aria-live="polite">${msgs}</div>
      ${t.status === "closed" ? `<p class="muted">This conversation is closed.</p>` : `<form class="f" id="sx-reply" autocomplete="off"><label>Reply<textarea id="sx-reply-text" rows="3" maxlength="2000" required></textarea></label>
        <div class="form-acts"><button class="btn primary" type="submit">Send</button></div></form>`}`;
  }

  function composeView() {
    const c = SH.compose, s = c.shop;
    return `<div class="tool-row"><button class="btn ghost small" type="button" data-sx="back">← Back</button></div>
      <div><h2 style="font-size:1.4rem">Message ${esc(s ? s.name : c.kind === "guide" ? "the guide" : "the shop")}</h2>
        <p class="muted">${c.report ? esc(c.report.title) + " · " : ""}Replies come back here. Nobody's email or phone number is shared.</p></div>
      <form class="f" id="sx-new" autocomplete="off"><label>Your message<textarea id="sx-new-text" rows="5" maxlength="2000" required placeholder="${c.report ? "e.g. Is the " + esc((c.report.hatches || [])[0] || "evening hatch") + " still going?" : c.kind === "guide" ? "e.g. Are you open this Saturday for two people on the float?" : "What would you like to ask?"}"></textarea></label>
        <div class="form-acts"><button class="btn primary" type="submit">Send</button></div></form>`;
  }

  function shopsView() {
    if (!SH.shops) return `<p class="muted">Loading shops…</p>`;
    if (!SH.shops.length) return `<p class="muted">No shops are listed yet.</p>`;
    return `<p class="hint">Fly shops post a photo of their river report each week. Message one to ask what's working.</p>
      <div>${SH.shops.map((s) => `<div class="sx-card" style="margin-bottom:10px"><div><h3 style="font-size:1.2rem"><a href="/shops/${esc(s.slug)}">${esc(s.name)}</a></h3>
        <p class="muted">${esc(where(s))}${s.lastReport ? " · report " + esc(fmtD(s.lastReport, { month: "short", day: "numeric" })) : ""}</p></div>
        ${s.about ? `<p>${esc(s.about)}</p>` : ""}
        ${s.rivers.length ? `<p class="muted">Covers ${esc(s.rivers.map(riverName).join(", "))}</p>` : ""}
        <div class="tool-row"><button class="btn primary small" type="button" data-sx="msg-shop" data-slug="${esc(s.slug)}">Message</button></div></div>`).join("")}</div>`;
  }

  // ---------- Guides ----------
  function guideCard(g, withMsg) {
    const rv = (g.rivers || []).map(riverName), places = [...rv, g.waters].filter(Boolean).join(", ");
    const shopsTxt = (g.shops || []).map((x) => x.listed ? `<a href="/shops/${esc(x.slug)}">${esc(x.name)}</a>` : esc(x.name)).join(", ");
    const tr = (g.trips || []).map((k) => TRIPS[k]).filter(Boolean).join(", ");
    return `<div class="sx-card" style="margin-bottom:10px"><div><h3 style="font-size:1.2rem"><a href="/guides/${esc(g.slug)}">${esc(g.name)}</a></h3>
      <p class="muted">${esc(where(g))}${g.instagrams.length ? (where(g) ? " · " : "") + igLinks(g.instagrams) : ""}</p></div>
      <p>${esc(g.about)}</p>
      ${places ? `<p class="muted">Guides on ${esc(places)}${tr ? " · " + esc(tr) : ""}</p>` : tr ? `<p class="muted">${esc(tr)}</p>` : ""}
      ${shopsTxt ? `<p class="muted">Works with ${shopsTxt}</p>` : ""}
      ${g.years || g.credentials ? `<p class="muted">${esc([g.years ? g.years + " years guiding" : "", g.credentials].filter(Boolean).join(" · "))} (self-reported)</p>` : ""}
      ${withMsg ? `<div class="tool-row"><button class="btn primary small" type="button" data-sx="msg-guide" data-slug="${esc(g.slug)}">Message</button></div>` : ""}</div>`;
  }

  function guidesView() {
    if (!SH.guides) return `<p class="muted">Loading guides…</p>`;
    const mine = SH.myGuide && SH.myGuide.guide;
    const intro = `<p class="hint">Guides list themselves here: where they guide, their Instagram, and the shops they work with. Message one to ask about a trip. They aren't verified by Tennessee Valley Angler, so check the Instagram and ask the shop.</p>`;
    const cta = mine ? "" : `<div class="tool-row"><button class="btn ghost small" type="button" data-sx="tab" data-tab="gprofile">I'm a guide: add my page</button></div>`;
    if (!SH.guides.length) return intro + `<p class="muted">No guides are listed yet.</p>` + cta;
    return intro + `<div>${SH.guides.map((g) => guideCard(g, !(mine && mine.id === g.id))).join("")}</div>` + cta;
  }

  const csvIg = (v) => String(v || "").split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
  function guideFormView() {
    const m = SH.myGuide;
    if (!m) return `<p class="muted">Loading…</p>`;
    if (!m.google) {
      return `<p class="hint">Guide pages need a Google sign-in. Your name stays the same.</p>
        <div id="gd-g" class="g-btn"></div>${S.gcid ? "" : `<p class="muted">Google sign-in isn't set up on this site yet.</p>`}`;
    }
    const g = m.guide || { name: "", city: "", state: "", website: "", instagrams: [], about: "", rivers: [], waters: "", trips: [], years: null, credentials: "", phone: "", shops: [], status: "active" };
    const listed = new Set((g.shops || []).filter((x) => x.listed).map((x) => x.slug));
    const other = (g.shops || []).filter((x) => !x.listed).map((x) => [x.name, x.instagram ? "@" + x.instagram : ""].filter(Boolean).join(" | ")).join("\n");
    const status = g.status === "paused" ? `<p class="hint">Your page is paused: it's off the site and nobody can start a message.</p>` : g.status === "hidden" ? `<p class="err">The site admin has hidden your page.</p>` : "";
    let html = status;
    html += `<form class="f" data-sx-form="guide_save" autocomplete="off">
      <h2 style="font-size:1.4rem">${m.guide ? "Your guide page" : "Add yourself as a guide"}</h2>
      ${m.guide ? `<p class="muted"><a href="/guides/${esc(g.slug)}">Public page</a></p>` : `<p class="hint">You get a page on the Guides list that search engines can read, and anglers can message you here. Your email isn't shown, and a phone number only if you add one.</p>`}
      <label>Name or outfit<input name="name" maxlength="80" value="${esc(g.name)}" required></label>
      <div class="sx-grid"><label>City<input name="city" maxlength="60" value="${esc(g.city)}"></label><label>State<input name="state" maxlength="2" value="${esc(g.state)}" placeholder="TN"></label></div>
      <label>About your trips<span class="sub">A sentence or two: what you run, who it's for, what's included.</span><textarea name="about" rows="4" maxlength="700" required>${esc(g.about)}</textarea></label>
      <div class="lab-like"><span class="sub">Rivers you guide</span>${riverChecks(g.rivers)}</div>
      <label>Other waters<span class="sub">Anything not listed above.</span><input name="waters" maxlength="160" value="${esc(g.waters)}"></label>
      <div class="lab-like"><span class="sub">Trips</span><div class="sx-rivers">${Object.entries(TRIPS).map(([k, n]) => `<label><input type="checkbox" name="trips" value="${esc(k)}"${(g.trips || []).includes(k) ? " checked" : ""}> ${esc(n)}</label>`).join("")}</div></div>
      <label>Phone<span class="sub">Optional. Shown on your page.</span><input name="phone" type="tel" maxlength="40" value="${esc(g.phone)}"></label>
      <div class="sx-grid"><label>Website<input name="website" maxlength="200" value="${esc(g.website)}" placeholder="https://"></label>
        <label>Instagram<span class="sub">Up to three, separated by commas. A profile link works.</span><input name="instagrams" value="${esc((g.instagrams || []).map((h) => "@" + h).join(", "))}"></label></div>
      <div class="sx-grid"><label>Years guiding<input name="years" inputmode="numeric" maxlength="2" value="${g.years == null ? "" : esc(g.years)}"></label>
        <label>License or credentials<span class="sub">Shown as self-reported.</span><input name="credentials" maxlength="140" value="${esc(g.credentials)}" placeholder="e.g. TN licensed, insured"></label></div>
      <div class="lab-like"><span class="sub">Shops you work with</span>${(SH.shops || []).length ? `<div class="sx-rivers">${SH.shops.map((x) => `<label><input type="checkbox" name="shop_slug" value="${esc(x.slug)}"${listed.has(x.slug) ? " checked" : ""}> ${esc(x.name)}</label>`).join("")}</div>` : `<p class="muted">No shops are listed here yet.</p>`}</div>
      <label>Other shops<span class="sub">One per line: name | Instagram (optional). Shown as not on Tennessee Valley Angler.</span><textarea name="other_shops" rows="3">${esc(other)}</textarea></label>
      <div class="form-acts"><button class="btn primary" type="submit">${m.guide ? "Save changes" : "Publish my page"}</button></div></form>`;
    if (m.guide) {
      html += `<div class="tool-row">${g.status === "hidden" ? "" : `<button class="btn ghost small" type="button" data-sx="gstatus" data-to="${g.status === "paused" ? "active" : "paused"}">${g.status === "paused" ? "Show my page again" : "Pause my page"}</button>`}
        <button class="btn ghost small" type="button" data-sx="gdelete">Delete my page</button></div>`;
    }
    if (m.admin && m.all) {
      html += `<section class="sx-card"><h2 style="font-size:1.2rem">All guides (admin)</h2>${m.all.map((x) => `<div class="sx-row" style="cursor:default"><span class="t">${esc(x.name)}</span><span class="w">${esc(x.status)}</span>
        <span class="s">${esc(where(x))} · <button class="linkish" type="button" data-sx="ghide" data-guide="${esc(x.id)}" data-to="${x.status === "hidden" ? "active" : "hidden"}">${x.status === "hidden" ? "Show" : "Hide"}</button></span></div>`).join("") || `<p class="muted">None yet.</p>`}</section>`;
    }
    return html;
  }

  // ---------- My shop ----------
  const riverOptions = (sel) => `<option value="">Choose a river</option>` + rivers().map(([k, n]) => `<option value="${esc(k)}"${k === sel ? " selected" : ""}>${esc(n)}</option>`).join("");

  function mineView() {
    const m = SH.mine;
    if (!m) return `<p class="muted">Loading…</p>`;
    let html = "";
    if (m.invites.length) html += `<p class="hint">Invite waiting for ${esc(m.invites.map((i) => i.name).join(", "))}. Sign in with the Google address it was sent to.</p>`;
    html += (m.claims || []).map((c) => `<p class="hint">${c.status === "declined" ? `Your request for ${esc(c.listing)} wasn't approved. If that's a mistake, email <a href="mailto:edward@tvangler.com">edward@tvangler.com</a>.` : `You asked for ${esc(c.listing)}. It's waiting to be approved.`}</p>`).join("");
    if (!m.shops.length && !m.admin) return html + `<p class="muted">You don't run a shop here yet. Find it on the <a href="/shops">shops page</a> and tap "Is this your shop?". If the shop invited you, sign in with the Google address it used.</p>`;
    if (SH.draft) return html + draftView();
    if (m.admin && m.waiting && m.waiting.length) html += claimsBlock(m.waiting);
    html += m.shops.map(shopBlock).join("");
    if (m.admin) html += adminBlock();
    return html;
  }

  // Who is asking for which shop or guide. Only the site admin is sent this.
  const claimsBlock = (rows) => `<section class="sx-card"><h2 style="font-size:1.35rem">Asking for a listing</h2>
    <p class="hint">Call the number on the shop's own website before you approve. Approving lets them edit the page and answer its messages.</p>
    ${rows.map((c) => `<div style="border-top:1px solid var(--hair);padding-top:12px"><h3 style="font-size:1.1rem">${c.page ? `<a href="/shops/${esc(c.page)}">${esc(c.listing)}</a>` : esc(c.listing)}</h3>
      <p>${esc(c.name)}, ${esc(c.role)}<br><a href="tel:+1${esc(c.phone.replace(/\D/g, ""))}">${esc(c.phone)}</a><br><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></p>
      <p class="muted">${c.kind === "guide" ? "Guide" : "Shop"} · asked ${esc(ago(c.at))}</p>
      <div class="tool-row"><button class="btn primary small" type="button" data-sx="claim" data-op="claim_approve" data-id="${esc(c.id)}" data-who="${esc(c.name)}" data-what="${esc(c.listing)}">Approve</button>
        <button class="btn ghost small" type="button" data-sx="claim" data-op="claim_decline" data-id="${esc(c.id)}" data-who="${esc(c.name)}" data-what="${esc(c.listing)}">Decline</button></div></div>`).join("")}</section>`;

  // A weekly whiteboard: nudge when the newest report is more than a week old.
  const stale = (s) => { const r = s.reports[0]; return !r ? "No report posted yet. " : r.age > 7 ? `Your last report is ${r.age} days old. ` : ""; };

  function shopBlock(s) {
    const owner = s.role === "owner" || s.role === "admin";
    const reports = s.reports.map((r) => `<div class="sx-row" style="cursor:default"><span class="t">${esc(r.title)}</span><span class="w">${esc(fmtD(r.reportedOn, { month: "short", day: "numeric" }))}</span>
        <span class="s">${esc(r.riverName)} · ${r.live ? "live in results" : "archived"} · <button class="linkish" type="button" data-sx="edit-report" data-shop="${esc(s.id)}" data-id="${esc(r.id)}">Edit</button> · <button class="linkish" type="button" data-sx="rm-report" data-id="${esc(r.id)}">Remove</button></span></div>`).join("");
    return `<section class="sx-card"><div><h2 style="font-size:1.35rem">${esc(s.name)}</h2>
        <p class="muted">${esc(where(s))} · ${s.role === "admin" ? "listed by you, not claimed yet" : esc(s.role)}${s.status === "hidden" ? " · hidden from the site" : ""} · <a href="/shops/${esc(s.slug)}">public page</a></p></div>
      <div class="tool-row"><label class="btn primary small" style="cursor:pointer">Photograph this week's whiteboard<input type="file" accept="image/*" hidden data-sx="photo" data-shop="${esc(s.id)}"></label></div>
      <p class="hint">${stale(s)}Tennessee Valley Angler writes a report for each river on the board. You check the text before it goes live.${SH.mine.drafting ? "" : " Drafting is off here, so you'll type it in."}</p>
      ${reports ? `<div>${reports}</div>` : `<p class="muted">No reports yet.</p>`}
      ${owner ? `<details><summary>Shop details and people</summary>${detailsForm(s)}</details>` : ""}
      ${SH.mine.admin ? `<div class="tool-row"><button class="btn ghost small" type="button" data-sx="hide" data-shop="${esc(s.id)}" data-to="${s.status === "hidden" ? "active" : "hidden"}">${s.status === "hidden" ? "Show on the site" : "Hide from the site"}</button></div>` : ""}
    </section>`;
  }

  const riverChecks = (sel) => `<div class="sx-rivers">${rivers().map(([k, n]) => `<label><input type="checkbox" name="rivers" value="${esc(k)}"${(sel || []).includes(k) ? " checked" : ""}> ${esc(n)}</label>`).join("")}</div>`;

  function detailsForm(s) {
    return `<form class="f" data-sx-form="shop_update" data-shop="${esc(s.id)}" autocomplete="off">
      <label>Name<input name="name" maxlength="80" value="${esc(s.name)}" required></label>
      <div class="sx-grid"><label>City<input name="city" maxlength="60" value="${esc(s.city)}"></label><label>State<input name="state" maxlength="2" value="${esc(s.state)}"></label></div>
      <div class="sx-grid"><label>Street address<input name="address" maxlength="120" value="${esc(s.address)}"></label><label>Phone<span class="sub">Shown on your page.</span><input name="phone" type="tel" maxlength="40" value="${esc(s.phone)}"></label></div>
      <label>About<textarea name="about" rows="3" maxlength="400">${esc(s.about)}</textarea></label>
      <div class="sx-grid"><label>Website<input name="website" maxlength="200" value="${esc(s.website)}" placeholder="https://"></label><label>Instagram<input name="instagram" maxlength="31" value="${esc(s.instagram)}"></label></div>
      <div class="lab-like"><span class="sub">Rivers you report on</span>${riverChecks(s.rivers)}</div>
      <div class="form-acts"><button class="btn primary small" type="submit">Save details</button></div></form>
      <form class="f" data-sx-form="invite" data-shop="${esc(s.id)}" autocomplete="off"><label>Invite someone from the shop<span class="sub">They sign in with this Google address to join.</span><input name="email" type="email" maxlength="120" required></label>
      <div class="form-acts"><button class="btn ghost small" type="submit">Send invite</button></div></form>`;
  }

  function adminBlock() {
    return `<section class="sx-card"><h2 style="font-size:1.35rem">List a shop</h2>
      <p class="hint">The owner claims it by signing in with Google using the email below. Until then you can post for them. The town and state put it on the map.</p>
      <form class="f" data-sx-form="shop_create" autocomplete="off">
      <label>Shop name<input name="name" maxlength="80" required></label>
      <div class="sx-grid"><label>City<input name="city" maxlength="60"></label><label>State<input name="state" maxlength="2" placeholder="TN"></label></div>
      <div class="sx-grid"><label>Latitude<input name="lat" inputmode="decimal"></label><label>Longitude<input name="lon" inputmode="decimal"></label></div>
      <div class="sx-grid"><label>Website<input name="website" maxlength="200" placeholder="https://"></label><label>Instagram<input name="instagram" maxlength="31"></label></div>
      <label>About<textarea name="about" rows="2" maxlength="400"></textarea></label>
      <div class="lab-like"><span class="sub">Rivers they report on</span>${riverChecks([])}</div>
      <label>Owner's Google email<input name="owner_email" type="email" maxlength="120"></label>
      <div class="form-acts"><button class="btn primary small" type="submit">List the shop</button></div></form></section>`;
  }

  function itemCard(f, i, d) {
    const multi = d.items.length > 1 && !d.id;
    const flies = (f.flies || []).map((x) => [x.name, x.size || "", x.note || ""].join(" | ")).join("\n");
    return `<section class="sx-card" data-i="${i}">
      ${multi ? `<div class="sx-inc"><label><input type="checkbox" name="include"${f.skip ? "" : " checked"}> Publish this report</label></div>` : ""}
      <div class="sx-grid"><label>River<select name="river">${riverOptions(f.river)}</select></label>
        <label>Report date<input name="reported_on" type="date" value="${esc(f.reported_on || todayStr())}"></label></div>
      <label>Headline<input name="title" maxlength="120" value="${esc(f.title)}"></label>
      <label>Summary<span class="sub">What the report says, in a few sentences. This is the text people and search engines read.</span><textarea name="summary" rows="4" maxlength="1200">${esc(f.summary)}</textarea></label>
      <details><summary>Flow, hatches, flies and the text from the board</summary>
        <div class="sx-grid"><label>Flow<input name="flow" maxlength="60" value="${esc(f.flow)}" placeholder="e.g. 850 cfs"></label><label>Clarity<input name="clarity" maxlength="60" value="${esc(f.clarity)}" placeholder="e.g. clear"></label></div>
        <div class="sx-grid"><label>Water temp (°F)<input name="temp_f" inputmode="numeric" value="${f.temp_f == null ? "" : esc(f.temp_f)}"></label><label>Hatches<span class="sub">Comma separated</span><input name="hatches" value="${esc((f.hatches || []).join(", "))}"></label></div>
        <label>Flies working<span class="sub">One per line: name | size | note</span><textarea name="flies" rows="4">${esc(flies)}</textarea></label>
        <label>Where and how<textarea name="tactics" rows="2" maxlength="400">${esc(f.tactics)}</textarea></label>
        <label>Text from the board<span class="sub">Shown on the public page, as written. Remove anything private.</span><textarea name="transcript" rows="6" maxlength="3000">${esc(f.transcript)}</textarea></label>
      </details></section>`;
  }

  function draftView() {
    const d = SH.draft, n = d.items.length;
    return `<div class="tool-row"><button class="btn ghost small" type="button" data-sx="cancel-draft">← Cancel</button></div>
      <h2 style="font-size:1.4rem">${d.id ? "Edit the report" : n > 1 ? `Check the ${n} reports` : "Check the report"}</h2>
      ${d.error ? `<p class="hint">${esc(d.error)}</p>` : `<p class="hint">Tennessee Valley Angler read the photo and wrote ${n > 1 ? "a report for each river on it" : "this report"}. Fix anything that's off, then publish. Nothing goes live until you do.</p>`}
      ${d.photo ? `<img class="sx-ph" src="${esc(d.photo)}" alt="${esc(d.alt || "Report photo")}">` : ""}
      <form class="f" data-sx-form="report_save" autocomplete="off">
        ${d.photo ? `<label>The photo, in words<span class="sub">A photo can't be read by search engines or AI tools, so this goes with it as its text description.</span><textarea name="photo_alt" rows="2" maxlength="300">${esc(d.alt || "")}</textarea></label>` : ""}
        ${d.items.map((f, i) => itemCard(f, i, d)).join("")}
        <div class="form-acts"><button class="btn primary" type="submit">${d.id ? "Save changes" : n > 1 ? "Publish the reports" : "Publish report"}</button></div></form>`;
  }

  // ---------- photo to JPEG ----------
  async function toJpeg(file) {
    let bmp = null;
    try { bmp = await createImageBitmap(file); } catch (e) { /* fall back */ }
    if (!bmp) {
      bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    }
    const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight;
    const k = Math.min(1, 1600 / Math.max(w0, h0));
    const c = document.createElement("canvas"); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.82, 0.7, 0.58]) {
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", q));
      const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
      if (b64.length < 2300000) return { b64, url: "data:image/jpeg;base64," + b64 };
    }
    throw new Error("That photo is too large. Try a smaller one.");
  }

  // ---------- actions ----------
  async function onPhoto(input) {
    const file = input.files && input.files[0]; if (!file) return;
    const shop = input.dataset.shop;
    SH.err = ""; SH.note = "Reading the photo. This takes a few seconds…"; paint();
    try {
      const img = await toJpeg(file);
      const out = await spost("report_photo", { shop, image: img.b64 });
      const why = { drafting_off: "Drafting is off, so fill the report in by hand.", not_a_report: "That doesn't look like a fishing report. Fill it in by hand, or try another photo.", upstream_error: "Tennessee Valley Angler couldn't read it just now. Fill it in by hand.", rate_limited: "Tennessee Valley Angler is busy. Fill it in by hand.", no_draft: "Tennessee Valley Angler couldn't read it. Fill it in by hand." }[out.draftError] || "";
      SH.draft = { shop, photoId: out.photoId, photo: img.url, alt: out.description || "", items: out.drafts && out.drafts.length ? out.drafts : [{}], error: why };
      SH.note = "";
    } catch (e) { SH.err = e.message; SH.note = ""; }
    paint();
  }

  const lines = (s) => String(s || "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [name, size, note] = l.split("|").map((x) => (x || "").trim()); return { name, size, note }; });
  const csv = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);

  // One report card back into the draft's shape (the same keys the API takes), plus whether to skip it.
  function readItem(sec) {
    const v = (n) => { const e = sec.querySelector(`[name=${n}]`); return e ? e.value : ""; };
    const inc = sec.querySelector("[name=include]");
    return { skip: inc ? !inc.checked : false, river: v("river"), reported_on: v("reported_on"), title: v("title"), summary: v("summary"), flow: v("flow"), clarity: v("clarity"),
      temp_f: v("temp_f") === "" ? null : Number(v("temp_f")), hatches: csv(v("hatches")), flies: lines(v("flies")), tactics: v("tactics"), transcript: v("transcript") };
  }

  const httpsUrl = (v) => { const u = String(v || "").trim(); return u && !/^https?:\/\//i.test(u) ? "https://" + u : u; };
  async function onSubmit(e) {
    const form = e.target.closest("form"); if (!form) return;
    e.preventDefault();
    const fd = new FormData(form), kind = form.dataset.sxForm;
    const btn2 = form.querySelector("[type=submit]"); if (btn2) btn2.disabled = true;
    SH.err = ""; SH.note = "";
    try {
      if (form.id === "sx-reply") {
        await spost("thread_send", { id: SH.thread.id, body: fd.get("sx-reply-text") || form.querySelector("textarea").value });
        await openThread(SH.thread.id); return;
      }
      if (form.id === "sx-new") {
        const to = SH.compose.kind === "guide" ? { guide: SH.compose.slug } : { shop: SH.compose.slug, report: SH.compose.report ? SH.compose.report.id : "" };
        const out = await spost("thread_start", { ...to, message: form.querySelector("textarea").value });
        SH.compose = null; SH.tab = "messages"; await load(); await openThread(out.id); return;
      }
      if (kind === "shop_create" || kind === "shop_update") {
        const body = Object.fromEntries([...fd.entries()].filter(([k]) => k !== "rivers"));
        body.website = httpsUrl(body.website); body.rivers = fd.getAll("rivers"); if (form.dataset.shop) body.shop = form.dataset.shop;
        if (body.lat === "") delete body.lat; if (body.lon === "") delete body.lon;
        await spost(kind, body);
        SH.note = kind === "shop_create" ? "Shop listed." : "Saved."; await load(); return;
      }
      if (kind === "guide_save") {
        const other = String(fd.get("other_shops") || "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [name, instagram] = l.split("|").map((x) => (x || "").trim()); return { name, ...(instagram ? { instagram } : {}) }; });
        const body = { name: fd.get("name"), city: fd.get("city"), state: fd.get("state"), about: fd.get("about"), rivers: fd.getAll("rivers"), waters: fd.get("waters"), trips: fd.getAll("trips"), phone: fd.get("phone"),
          website: httpsUrl(fd.get("website")), instagrams: csvIg(fd.get("instagrams")), years: fd.get("years"), credentials: fd.get("credentials"),
          shops: [...fd.getAll("shop_slug").map((slug) => ({ slug })), ...other] };
        await spost("guide_save", body);
        SH.note = SH.myGuide && SH.myGuide.guide ? "Saved." : "Published. Your page is on the Guides list."; SH.guides = null; await load(); const sc = body().querySelector(".sh-scroll"); if (sc) sc.scrollTop = 0; return;
      }
      if (kind === "invite") { await spost("invite", { shop: form.dataset.shop, email: fd.get("email") }); SH.note = "Invite saved. They'll see the shop when they sign in with that address."; form.reset(); paint(); return; }
      if (kind === "report_save") {
        const d = SH.draft, alt = d.photo ? String(fd.get("photo_alt") || "") : undefined;
        const items = [...form.querySelectorAll("[data-i]")].map(readItem);
        d.alt = alt || ""; d.items = items;
        const todo = items.filter((x) => !x.skip);
        if (!todo.length) { SH.err = "Tick at least one report to publish."; paint(); return; }
        const done = new Set(); let failed = "";
        for (let i = 0; i < items.length; i++) {
          if (items[i].skip) continue;
          const { skip, ...f } = items[i];
          try {
            await spost("report_save", { shop: d.shop, ...f, ...(d.id ? { id: d.id } : d.photoId ? { photo_id: d.photoId } : {}), ...(alt !== undefined ? { photo_alt: alt } : {}) });
            done.add(i);
          } catch (x) { failed = (items.length > 1 ? (items[i].river && (riverName(items[i].river) + ": ")) || "" : "") + x.message; break; }
        }
        if (done.size) cache = {};
        if (failed) { d.items = items.filter((_, i) => !done.has(i)); SH.err = failed; paint(); return; }
        SH.last = d.photoId ? { shop: d.shop, photoId: d.photoId, photo: d.photo } : null;
        SH.draft = null;
        SH.note = d.id ? "Saved." : `Published ${done.size === 1 ? "the report" : done.size + " reports"} as text. ${done.size === 1 ? "It's" : "They're"} live in the Fly Picker's results, on the river pages and on your shop's page.`;
        await load(); return;
      }
    } catch (x) {   // keep what was typed, and say what's wrong next to the button
      if (btn2) btn2.disabled = false;
      let p = form.querySelector(".form-acts ~ .err"); if (!p) { p = document.createElement("p"); p.className = "err"; p.setAttribute("role", "alert"); form.append(p); }
      p.textContent = x.message; p.scrollIntoView({ block: "nearest" });
    }
  }

  async function openThread(id) {
    const out = await sget("thread", { id });
    SH.thread = out.thread; SH.msgs = out.messages; SH.compose = null; SH.err = "";
    paint();
    spost("thread_read", { id }).then(refreshUnread).catch(() => {});
    clearInterval(poll);
    poll = setInterval(async () => {
      if (document.hidden || !SH.thread) return;
      try { const o = await sget("thread", { id: SH.thread.id }); if (o.messages.length !== SH.msgs.length) { SH.msgs = o.messages; SH.thread = o.thread; paint(); spost("thread_read", { id }).catch(() => {}); } } catch (e) { /* next time */ }
    }, 15000);
  }

  async function onClick(e) {
    const t = e.target.closest("[data-sx]"); if (!t) return;
    const a = t.dataset.sx;
    if (a === "photo") return; // handled by change
    try {
      if (a === "close") { dlgEl.close(); }
      else if (a === "tab") {
        SH.tab = t.dataset.tab; SH.thread = null; SH.compose = null; SH.draft = null; SH.err = ""; SH.note = "";
        if (SH.tab === "gprofile" && !(await ensureIdentity("Add your name to start your guide page. You'll sign in with Google to publish it."))) return;
        paint(); if ((SH.tab === "shops" && !SH.shops) || (SH.tab === "guides" && !SH.guides) || SH.tab === "gprofile") load();
      }
      else if (a === "back") { SH.thread = null; SH.compose = null; clearInterval(poll); paint(); load(); }
      else if (a === "thread") await openThread(t.dataset.id);
      else if (a === "status") { await spost("thread_status", { id: SH.thread.id, status: t.dataset.to }); await openThread(SH.thread.id); }
      else if (a === "msg-shop") { const s = (SH.shops || []).find((x) => x.slug === t.dataset.slug); if (await ensureIdentity("Add your name to message a shop. It's saved on this device.")) { SH.compose = { slug: t.dataset.slug, shop: s, report: null }; paint(); } }
      else if (a === "msg-guide") { const g = (SH.guides || []).find((x) => x.slug === t.dataset.slug); if (await ensureIdentity("Add your name to message a guide. It's saved on this device.")) { SH.compose = { kind: "guide", slug: t.dataset.slug, shop: g, report: null }; paint(); } }
      else if (a === "gstatus") { await spost("guide_status", { status: t.dataset.to }); SH.guides = null; SH.note = t.dataset.to === "paused" ? "Paused." : "Your page is back on the site."; await load(); }
      else if (a === "ghide") { await spost("guide_status", { guide: t.dataset.guide, status: t.dataset.to }); SH.guides = null; await load(); }
      else if (a === "gdelete") { if (confirm("Delete your guide page and its messages? This can't be undone.")) { await spost("guide_delete", {}); SH.guides = null; SH.note = "Deleted."; await load(); } }
      else if (a === "claim") {
        const yes = t.dataset.op === "claim_approve";
        if (confirm(yes ? `Let ${t.dataset.who} run ${t.dataset.what}?` : `Decline ${t.dataset.who}'s request for ${t.dataset.what}? Their name and phone number are deleted.`)) {
          t.disabled = true; try { await spost(t.dataset.op, { id: t.dataset.id }); } finally { t.disabled = false; }
          SH.err = ""; SH.note = yes ? `Approved. The site can't email yet, so tell ${t.dataset.who} to sign in at tvangler.com/my-shop.` : "Declined."; await load();
        }
      }
      else if (a === "cancel-draft") { SH.draft = null; paint(); }
      else if (a === "edit-report") {
        const s = SH.mine.shops.find((x) => x.id === t.dataset.shop), r = s && s.reports.find((x) => x.id === t.dataset.id);
        if (r) { SH.draft = { shop: s.id, id: r.id, photo: r.photo, alt: r.photoAlt || "", items: [{ river: r.river, reported_on: r.reportedOn, title: r.title, summary: r.summary, flow: r.flow, clarity: r.clarity, temp_f: r.tempF, hatches: r.hatches, flies: r.flies, tactics: r.tactics, transcript: r.transcript }] }; paint(); }
      }
      else if (a === "rm-report") { if (confirm("Remove this report from the site?")) { await spost("report_remove", { id: t.dataset.id }); cache = {}; SH.note = "Removed."; await load(); } }
      else if (a === "hide") { await spost("shop_status", { shop: t.dataset.shop, status: t.dataset.to }); cache = {}; await load(); }
    } catch (x) { SH.err = x.message; paint(); }
  }
  document.addEventListener("change", (e) => { const i = e.target.closest && e.target.closest("[data-sx=photo]"); if (i && dlgEl && dlgEl.contains(i)) { onPhoto(i); i.value = ""; } });

  // ---------- unread badge ----------
  function setBadge() {
    if (!btn) return;
    // Only there while a message is waiting. The menu has the link to the shops and guides map.
    btn.innerHTML = `Messages <span class="sx-dot" aria-label="${SH.unread} unread">${SH.unread}</span>`; btn.hidden = !SH.unread || !btn._show;
  }
  async function refreshUnread() {
    if (!signedIn()) { SH.unread = 0; setBadge(); return; }
    try { SH.unread = (await sget("unread")).unread; } catch (e) { return; }
    setBadge();
  }
  function sync(view) {
    const show = view === "tools" || (view === "club" && typeof kinds === "function" && kinds() !== "hunt");   // also in the tools open to everyone
    if (!btn) {
      btn = document.createElement("a");
      btn.className = "sx-btn"; btn.href = "/shops"; btn.id = "shop-btn"; btn.hidden = true;
      btn.addEventListener("click", (e) => { if (SH.unread) { e.preventDefault(); open("messages"); } });
      document.querySelector(".club-acts").prepend(btn);
      document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
    }
    btn._show = show; setBadge();
    if (show && !badgeTimer) { refreshUnread(); badgeTimer = setInterval(() => { if (!document.hidden) refreshUnread(); }, 60000); }
    if (!show && badgeTimer) { clearInterval(badgeTimer); badgeTimer = null; }
  }

  // ---------- the card in the Fly Picker's results ----------
  const cardCss = `
#shop-reports{display:grid;gap:14px}
#shop-reports h2{margin:0}
.shr{display:grid;grid-template-columns:120px 1fr;gap:14px;padding-top:14px;border-top:1px solid var(--line,#ddd)}
.shr:first-of-type{border-top:0;padding-top:0}
.shr-ph{display:block;background:#F4F5F1}
.shr-ph img{display:block;width:120px;height:120px;object-fit:cover}
.shr h3{margin:0;font-size:1.08rem}
.shr p{margin:4px 0}
.shr-meta{color:var(--muted,#555);font-size:.92rem}
.shr a{color:inherit}
.shr-btn{font:inherit;background:none;border:1px solid currentColor;padding:6px 12px;cursor:pointer;margin-top:6px}
@media (max-width:520px){.shr{grid-template-columns:84px 1fr}.shr-ph img{width:84px;height:84px}}`;

  function attachFlyPicker(root, fp) {
    if (!root || root.getElementById("shop-reports")) return;
    const notes = root.getElementById("notes"), river = root.getElementById("river");
    if (!notes || !river) return;
    root.appendChild(Object.assign(document.createElement("style"), { textContent: cardCss }));
    const card = document.createElement("section");
    card.className = "card"; card.id = "shop-reports"; card.hidden = true;
    (root.getElementById("pick") || notes).after(card);   // right under the What to fish card
    let seq = 0;
    async function refresh() {
      const key = river.value, my = ++seq;
      if (!key) { card.hidden = true; return; }
      let rows = cache[key] && Date.now() - cache[key].at < 60000 ? cache[key].rows : null;
      if (!rows) {
        try { rows = (await sget("reports", { river: key })).reports; cache[key] = { at: Date.now(), rows }; } catch (e) { rows = []; }
      }
      if (my !== seq) return;
      if (!rows.length) { card.hidden = true; return; }
      card.hidden = false;
      card.innerHTML = `<h2>From the shops</h2>` + rows.slice(0, 3).map((r) => `<article class="shr">
        ${r.photo ? `<a class="shr-ph" href="${esc(r.photo)}" target="_blank" rel="noopener"><img src="${esc(r.photo)}" alt="${esc(r.shop.name + " river report, " + r.reportedOn)}"></a>` : "<span></span>"}
        <div><p class="shr-meta"><a href="/shops/${esc(r.shop.slug)}">${esc(r.shop.name)}</a>${r.shop.city ? " · " + esc(r.shop.city) : ""} · ${esc(ageText(r.age))}</p>
          <h3>${esc(r.title)}</h3><p>${esc(r.summary)}</p>
          <p class="shr-meta">${esc([r.flow, r.clarity, r.tempF != null ? r.tempF + "°F" : ""].filter(Boolean).join(" · "))}</p>
          ${r.flies.length ? `<p><strong>Working:</strong> ${esc(fliesText(r.flies))}</p>` : ""}
          <button class="shr-btn" type="button" data-shr="${esc(r.shop.slug)}|${esc(r.id)}">Message the shop</button></div></article>`).join("")
        + `<p class="foot">Written by the shops. These don't change the Fly Picker's picks. <a href="/rivers/${esc(key.replace(/_/g, "-"))}">This river's page</a></p>`;
    }
    card.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-shr]"); if (!b) return;
      const [slug, id] = b.dataset.shr.split("|");
      flyTrack("form_open", { form: "shop_message" });
      const rows = (cache[river.value] || {}).rows || [], r = rows.find((x) => x.id === id);
      if (!(await ensureIdentity("Add your name to message a shop. It's saved on this device."))) return;
      SH.tab = "shops"; SH.thread = null; SH.draft = null; SH.err = ""; SH.note = "";
      SH.compose = { slug, shop: r ? { name: r.shop.name } : null, report: r ? { id: r.id, title: r.title, hatches: r.hatches } : null };
      const d = dlg(); if (!d.open) { try { d.showModal(); } catch (x) { d.setAttribute("open", ""); } }
      paint();
    });
    root.addEventListener("change", (e) => { if (e.target && e.target.id === "river") refresh(); });
    if (fp && typeof fp.set === "function") { const orig = fp.set; fp.set = function (o) { const out = orig.call(this, o); refresh(); return out; }; }
    refresh();
  }

  window.NacShops = { open, sync, attachFlyPicker, refresh: () => { if (dlgEl && dlgEl.open) load(); else refreshUnread(); } };
})();

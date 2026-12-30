// The live chat (lib/chat.js): a tab in the corner that shows while two or more people are on the site (public/live.js says how many),
// or when a message is waiting. It opens a panel with one room for everyone and one-to-one messages. Everything people type goes in as text.
(function () {
  "use strict";
  if (/^\/(river-watch|admin)(\/|$)/.test(location.pathname)) return;   // a partner's page and the admin page go without
  var POLL = 4000, SLOW = 20000, SEEN = "tv-chat-seen", WHY = "A name is all you need to chat. Sign in with Google and your messages are saved.";
  var tab, panel, list, bar, form, input, err, online, n = 0, open = false, room = "", names = {}, data = null, timer = 0, turn = 0, drawn = "", picked = "", active = 0, waiting = { unread: 0, reports: 0, fresh: false }, note = "", blocked = null, shown = false, began = {};
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function btn(text, cls, fn) { var b = el("button", text, cls); b.type = "button"; b.onclick = fn; return b; }
  function token() { try { var a = JSON.parse(localStorage.getItem("nac-auth") || "null"); return (a && a.token) || ""; } catch (e) { return ""; } }
  function seen(v) { try { if (v) localStorage.setItem(SEEN, String(v)); return Number(localStorage.getItem(SEEN)) || 0; } catch (e) { return v || 0; } }
  function call(query, body) {
    var h = {}, t = token(); if (t) h.Authorization = "Bearer " + t; if (body) h["Content-Type"] = "application/json";
    return fetch("/api/chat" + (query || ""), { method: body ? "POST" : "GET", headers: h, body: body ? JSON.stringify(body) : undefined }).catch(function () { throw new Error("The connection dropped. Try again."); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || "Something went wrong. Try again."); e.status = r.status; throw e; } return j; });
    });
  }
  // A name will do; `google` asks someone who has only a name to sign in, so that what they write is kept.
  function sign(google) {
    google = google === true; var why = google ? "Sign in with Google and your messages are saved to your account." : WHY;
    return (window.flySign ? window.flySign(why, google) : window.FlyAuth ? window.FlyAuth.ask(why, google) : Promise.resolve(false)).then(function (ok) { if (ok) { if (data) data.canTalk = true; drawn = ""; load(); } return ok; });
  }
  function track(name, p) { if (window.flyTrack) window.flyTrack(name, p); }

  var CSS = ".tvc-tab,.tvc,.tvc *{box-sizing:border-box}.tvc-tab,.tvc{font-family:Inter,ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#0C1A14;letter-spacing:0;text-transform:none}" +
    ".tvc-tab{position:fixed;right:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 16px);z-index:60;display:flex;align-items:center;gap:9px;min-height:46px;padding:0 18px;border:0;border-radius:8px;background:#0F3D2E;color:#fff;font-size:15px;font-weight:600;line-height:1;cursor:pointer;box-shadow:0 4px 16px rgba(12,26,20,.28)}.tvc-tab:hover{background:#1D5C63}.tvc-tab[hidden],.tvc[hidden]{display:none}" +
    ".tvc-tab i{width:9px;height:9px;border-radius:50%;background:#EBC07A}.tvc-tab b{background:#A8321F;border-radius:10px;padding:4px 8px;font-size:13px}" +
    ".tvc{position:fixed;right:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 16px);z-index:61;width:360px;height:min(540px,calc(100vh - 32px));display:flex;flex-direction:column;background:#F6F8F6;border-radius:12px;overflow:hidden;box-shadow:0 10px 40px rgba(12,26,20,.35);font-size:15px;line-height:1.4}" +
    ".tvc button{font-family:inherit;cursor:pointer}.tvc button:focus-visible,.tvc-tab:focus-visible,.tvc textarea:focus-visible{outline:3px solid #DB7B32;outline-offset:1px}" +
    ".tvc-h{display:flex;align-items:center;gap:10px;background:#0F3D2E;color:#fff;padding:4px 4px 4px 16px;border-bottom:4px solid #DB7B32}.tvc-h h2{margin:0;font-size:17px;font-weight:700;color:#fff;font-family:inherit;line-height:1.2;letter-spacing:0}.tvc-h span{flex:1;color:#EBC07A;font-size:14px}.tvc-h button{width:44px;height:44px;border:0;background:none;color:#fff;font-size:24px;line-height:1}" +
    ".tvc-b{display:flex;gap:6px;overflow-x:auto;padding:8px 12px;background:#fff;border-bottom:1px solid #DCE4DF;flex:none}.tvc-b button{flex:none;min-height:36px;padding:0 12px;border:1px solid #B9C7BF;border-radius:6px;background:#fff;color:#0C1A14;font-size:14px;font-weight:500}.tvc-b button[aria-pressed=true]{background:#1D5C63;border-color:#1D5C63;color:#fff}.tvc-b button b{color:#A8321F;margin-left:6px}.tvc-b button[aria-pressed=true] b{color:#fff}" +
    ".tvc-b button.p{display:flex;align-items:center;gap:7px;padding-left:5px}.tvc-av{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;object-fit:cover;background:#EBC07A;color:#0A2A20;font-size:13px;font-weight:700}" +
    ".tvc-l{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}.tvc-l p{margin:0}.tvc-q{color:#55655C;font-size:14px}.tvc-l>.tvc-q:first-child{margin-bottom:auto}" +
    ".tvc-m{max-width:86%;align-self:flex-start}.tvc-m.mine{align-self:flex-end}.tvc-m .who{border:0;background:none;padding:4px 0;min-height:28px;font-size:13px;font-weight:600;color:#1D5C63;text-decoration:underline;text-underline-offset:3px}.tvc-m span.who{color:#55655C;text-decoration:none;display:inline-block}.tvc-m time{color:#55655C;font-size:12px;margin-left:7px}" +
    ".tvc-m p{background:#fff;border:1px solid #DCE4DF;border-radius:3px 10px 10px 10px;padding:8px 11px;overflow-wrap:anywhere;width:fit-content}.tvc-m.mine p{background:#1D5C63;border-color:#1D5C63;color:#fff;border-radius:10px 3px 10px 10px;margin-left:auto}.tvc-m.mine div:first-child{text-align:right}" +
    ".tvc-a{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.tvc-a button{min-height:36px;padding:0 11px;border:1px solid #B9C7BF;border-radius:6px;background:#fff;color:#0C1A14;font-size:13px;font-weight:500}" +
    ".tvc-f{flex:none;background:#fff;border-top:1px solid #DCE4DF;padding:10px 12px}.tvc-f form{display:flex;gap:8px;align-items:flex-end}.tvc-f textarea{flex:1;min-width:0;height:44px;max-height:110px;resize:none;border:1px solid #8DA096;border-radius:8px;padding:10px 12px;font:400 16px/1.4 inherit;font-family:inherit;background:#fff;color:#0C1A14}.tvc-go{min-height:44px;border:0;border-radius:8px;background:#0F3D2E;color:#fff;font-size:15px;font-weight:600;padding:0 16px}.tvc-go[disabled]{opacity:.55}.tvc-go.w{width:100%}" +
    ".tvc-e{margin:0;color:#8B2323;font-size:14px}.tvc-e:not(:empty){margin-bottom:8px}.tvc-e button{border:0;background:none;padding:0 4px;font-size:14px;text-decoration:underline;color:inherit}" +
    "@media (max-width:560px){.tvc{left:0;right:0;bottom:0;width:auto;height:min(78vh,620px);height:min(78dvh,620px);border-radius:14px 14px 0 0;padding-bottom:env(safe-area-inset-bottom,0px)}}@media print{.tvc-tab,.tvc{display:none}}";

  function build() {
    var s = el("style"); s.textContent = CSS; document.head.appendChild(s);
    tab = btn("", "tvc-tab", show); tab.hidden = true; document.body.appendChild(tab);
    panel = el("section", null, "tvc"); panel.hidden = true; panel.setAttribute("aria-label", "Chat");
    var h = el("div", null, "tvc-h"); online = el("span", ""); var x = btn("×", "", hide); x.setAttribute("aria-label", "Close chat");
    h.appendChild(el("h2", "Chat")); h.appendChild(online); h.appendChild(x);
    bar = el("div", null, "tvc-b"); list = el("div", null, "tvc-l"); list.setAttribute("role", "log"); list.setAttribute("aria-live", "polite"); list.tabIndex = 0;
    form = el("div", null, "tvc-f"); err = el("p", "", "tvc-e"); err.setAttribute("role", "status");
    [h, bar, list, form].forEach(function (e) { panel.appendChild(e); }); document.body.appendChild(panel);
    panel.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); });
    panel.addEventListener("pointerdown", function () { active = Date.now(); });
  }
  function badge() {
    if (!tab) return;
    var c = waiting.unread + waiting.reports; tab.hidden = open || !(n >= 2 || c); if (n >= 2 && !shown) { shown = true; track("chat_available"); } tab.textContent = "";
    if (waiting.fresh && !c) tab.appendChild(el("i"));
    tab.appendChild(document.createTextNode(n >= 2 ? "Chat · " + n + " online" : "Chat"));
    if (c) tab.appendChild(el("b", String(c)));
    tab.setAttribute("aria-label", "Chat, " + n + " online" + (c ? ", " + c + " new" : waiting.fresh ? ", new messages" : ""));
  }
  function show(from) { open = true; active = Date.now(); panel.hidden = false; drawn = ""; badge(); draw(); load(); track("chat_open", { origin: from === "page" ? "page" : waiting.unread ? "unread" : "tab" }); (input && matchMedia("(min-width:561px)").matches ? input : list).focus(); }
  function hide() { open = false; clearTimeout(timer); turn++; panel.hidden = true; waiting.fresh = false; badge(); peek(); if (!tab.hidden) tab.focus(); }
  function go(id, from) { if (id && id !== "!") track("chat_private_open", { origin: from || "list" }); room = id; picked = ""; note = ""; blocked = null; drawn = ""; if (data) data.msgs = null; draw(); load(); }

  function load() {
    clearTimeout(timer); if (!open || document.visibilityState === "hidden") return;
    var t = ++turn, at = room;
    (at === "!" ? call("?op=reported").then(function (r) { return call("").then(function (d) { d.reported = r.reported; return d; }); }) : call(at ? "?with=" + encodeURIComponent(at) : "")).then(function (d) {
      if (t !== turn || !open) return;
      data = d; d.talks.concat(d.here).forEach(function (p) { if (p.id) names[p.id] = p.name; });
      if (!at && d.msgs.length) seen(d.msgs[d.msgs.length - 1].at);
      waiting.unread = d.talks.reduce(function (s, p) { return s + (p.id === at ? 0 : p.unread); }, 0);
      draw();
    }).catch(function (e) { if (t === turn && open) { if (e.status === 401 && room) go(""); else if (!data) { list.textContent = ""; list.appendChild(el("p", e.message, "tvc-q")); } } })
      .then(function () { if (t === turn && open) timer = setTimeout(load, Date.now() - active > 5 * 60e3 ? SLOW : POLL); });
  }
  function clock(ms) { return new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
  function act(body, then) { active = Date.now(); return call("", body).then(function () { if (then) then(); drawn = ""; load(); }).catch(function (e) { note = e.message; drawn = ""; draw(); }); }

  function draw() {
    var d = data, people = d ? d.here : [], total = d && d.n ? d.n : n;
    online.textContent = total ? total + " online" : "";
    var key = JSON.stringify([room, d && d.msgs, d && d.reported, people, d && d.talks, d && d.canTalk, d && d.saves, total >= 2, picked, note]); if (key === drawn) return; drawn = key;
    // The row of places: everyone, then people.
    var left = bar.scrollLeft, had = {}; bar.textContent = "";
    function place(id, name, unread, who) { if (had[id]) return; had[id] = 1; var b = btn(name, who ? "p" : "", function () { if (!id || d.canTalk) go(id); else sign().then(function (ok) { if (ok) go(id); }); }); if (who) b.insertBefore(face(who), b.firstChild); b.setAttribute("aria-pressed", String(room === id)); if (unread) { b.appendChild(el("b", String(unread))); b.setAttribute("aria-label", name + ", " + unread + " new"); } bar.appendChild(b); }
    place("", "Everyone");
    if (d) {
      d.talks.forEach(function (p) { place(p.id, p.name, p.id === room ? 0 : p.unread, p); });
      if (room && room !== "!") place(room, names[room] || "Angler");
      people.forEach(function (p) { if (p.id) place(p.id, p.name, 0, p); else { var b = btn(p.name, "p", sign); b.insertBefore(face(p), b.firstChild); bar.appendChild(b); } });
      if (d.admin) place("!", "Reported", 0);
    }
    bar.scrollLeft = left;
    // The messages. Stay at the bottom unless the reader has scrolled up.
    var low = list.scrollHeight - list.scrollTop - list.clientHeight < 60 || !list.childNodes.length, top = list.scrollTop;
    list.textContent = "";
    if (room === "!") reported(d); else if (!d || !d.msgs) list.appendChild(el("p", "Loading…", "tvc-q"));
    else {
      list.appendChild(el("p", room ? "Only you and " + (names[room] || "Angler") + " see these. " + (d.saves ? "They're saved to your account." : "They clear after a day.") : "Anyone on the site can read this. Messages clear after a day." + (d.msgs.length ? " Tap a name to message them." : total < 2 ? "" : " Say hello."), "tvc-q"));
      if (room) {
        var a = el("div", null, "tvc-a");
        if (!d.saves && d.google) a.appendChild(btn("Sign in to save", "", function () { sign(true); }));
        if (d.msgs.length) a.appendChild(btn("Delete conversation", "", function () { if (window.confirm("Delete this conversation for both of you?")) act({ op: "clear", user: room }, function () { track("chat_clear"); }); }));
        list.appendChild(a);
      }
      d.msgs.forEach(function (m) { list.appendChild(message(m, d)); });
    }
    foot(d, total);   // first, since it takes room from the list
    list.scrollTop = low ? list.scrollHeight : top;
  }
  function message(m, d) {
    var box = el("div", null, "tvc-m" + (m.mine ? " mine" : "")), h = el("div"), t = el("time", clock(m.at));
    if (!m.mine) { var w = m.from ? btn(m.name, "who", function () { picked = picked === m.id ? "" : m.id; draw(); }) : el("span", m.name, "who"); if (m.from) { names[m.from] = m.name; w.setAttribute("aria-expanded", String(picked === m.id)); } h.appendChild(w); }
    h.appendChild(t); box.appendChild(h); box.appendChild(el("p", m.body));
    if (picked === m.id) {
      if (m.face && m.face.about) box.appendChild(el("div", m.face.about, "tvc-q"));
      var a = el("div", null, "tvc-a");
      if (!room) a.appendChild(btn("Message " + m.name, "", function () { if (d.canTalk) go(m.from, "message"); else sign().then(function (ok) { if (ok) go(m.from, "message"); }); }));
      profile(a, m.face);
      if (d.canTalk) {
        a.appendChild(btn("Report", "", function () { act({ op: "report", id: m.id }, function () { picked = ""; note = "Reported. Thanks."; track("chat_report", { kind: room ? "private" : "room" }); }); }));
        a.appendChild(btn("Block", "", function () { act({ op: "block", user: m.from }, function () { picked = ""; room = ""; note = "You and " + m.name + " won't see each other here."; blocked = m.from; track("chat_block"); }); }));
      }
      if (d.admin) {
        if (!room) a.appendChild(btn("Delete", "", function () { act({ op: "delete", id: m.id }); }));
        a.appendChild(btn("Ban from chat", "", function () { act({ op: "ban", user: m.from }, function () { note = m.name + " can't post in the chat anymore."; }); }));
      }
      box.appendChild(a);
    }
    return box;
  }
  // Someone's member photo, or their initial (lib/profiles.js).
  function face(p) {
    if (!p.face || !p.face.photo) { var s = el("span", Array.from(p.name)[0].toUpperCase(), "tvc-av"); s.setAttribute("aria-hidden", "true"); return s; }
    var i = el("img", null, "tvc-av"); i.src = p.face.photo; i.alt = ""; return i;
  }
  // A member's card, on the pages that have one (the app's own page doesn't load public/signin.js).
  function profile(row, f) {
    if (f && window.FlyAuth && window.FlyAuth.profile) row.appendChild(btn("Profile", "", function () { window.FlyAuth.profile().then(function (P) { P.card(f, { origin: "chat", admin: false }); }).catch(function (e) { note = e.message; draw(); }); }));
  }
  function reported(d) {
    var r = (d && d.reported) || [];
    if (!r.length) { list.appendChild(el("p", d && d.reported ? "Nothing reported." : "Loading…", "tvc-q")); return; }
    r.forEach(function (m) {
      var box = el("div", null, "tvc-m"), a = el("div", null, "tvc-a"), h = el("div");
      h.appendChild(el("span", m.name + " (" + (m.email || "name only") + ")", "who")); h.appendChild(el("time", clock(m.at) + (m.private ? ", private" : ""))); box.appendChild(h); box.appendChild(el("p", m.body));
      a.appendChild(btn("Delete", "", function () { act({ op: "delete", id: m.id }); })); a.appendChild(btn("Keep", "", function () { act({ op: "keep", id: m.id }); }));
      a.appendChild(btn(m.banned ? "Let back in" : "Ban from chat", "", function () { act({ op: m.banned ? "unban" : "ban", user: m.from }); })); box.appendChild(a); list.appendChild(box);
    });
  }
  function foot(d, total) {
    var mode = !d || room === "!" ? "" : !room && total < 2 ? "alone" : !d.canTalk ? "sign" : "write";
    err.textContent = note; if (note && blocked) { var who = blocked; err.appendChild(btn("Undo", "", function () { act({ op: "unblock", user: who }, function () { note = ""; blocked = null; }); })); }
    if (form.dataset.mode === mode && form.dataset.room === room) return;
    form.dataset.mode = mode; form.dataset.room = room; form.textContent = ""; input = null; form.hidden = !mode; form.appendChild(err);
    if (mode === "sign") form.appendChild(btn("Add your name to chat", "tvc-go w", sign));
    else if (mode === "alone") { var al = el("p", "You're the only one on right now. The chat opens when someone else comes on. Until then, ", "tvc-q"), fo = el("a", "ask on the forum"); fo.href = "/forum?new=1"; fo.style.color = "#0F6B4F"; al.appendChild(fo); al.appendChild(document.createTextNode(".")); form.appendChild(al); }
    else if (mode === "write") {
      var f = el("form"), b = el("button", "Send", "tvc-go"), to = room ? "Message " + (names[room] || "Angler") : "Message everyone"; b.type = "submit";
      input = el("textarea"); input.rows = 1; input.maxLength = 500; input.placeholder = to; input.setAttribute("aria-label", to); input.enterKeyHint = "send";
      input.addEventListener("input", function () { active = Date.now(); input.style.height = "44px"; input.style.height = Math.min(110, input.scrollHeight + 2) + "px"; });
      input.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } });
      f.onsubmit = function (e) {
        e.preventDefault(); var box = input, text = box.value.trim(), at = room; if (!text || b.disabled) return; b.disabled = true; note = ""; blocked = null;
        call("", { op: "say", body: text, to: at }).then(function () { box.value = ""; box.style.height = "44px"; list.scrollTop = list.scrollHeight; track("chat_message", { kind: at ? "private" : "room" }); if (!began[at]) { began[at] = 1; track(at ? "chat_private_start" : "chat_join"); } }).catch(function (x) { note = x.message; })
          .then(function () { b.disabled = false; drawn = ""; draw(); load(); });
      };
      f.appendChild(input); f.appendChild(b); form.appendChild(f);
    }
  }

  // While the chat is shut: is anything new? Asked each time live.js checks in, and only when there is someone to hear from.
  function peek() {
    if (open || !(n >= 2 || token())) return badge();
    call("?op=peek").then(function (p) { waiting = { unread: p.unread, reports: p.reports, fresh: p.last > seen() }; badge(); }).catch(badge);
  }
  build();
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-chat],a.top[href=\"/chat\"]"); if (a) { e.preventDefault(); if (!open) show("page"); } });
  window.flyChat = { open: function () { if (!open) show(); } };   // for a card or a link elsewhere on the page
  window.addEventListener("fly-live", function (e) { n = e.detail; if (open) draw(); else peek(); });
  document.addEventListener("visibilitychange", function () { if (open) load(); });
})();

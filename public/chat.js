// The live chat (lib/chat.js): a tab in the corner that shows while two or more people are on the site (public/live.js says how many),
// or when a message is waiting. It opens a panel with one room for everyone and one-to-one messages. Everything people type goes in as text.
(function () {
  "use strict";
  if (/^\/(river-watch|admin)(\/|$)/.test(location.pathname)) return;   // a partner's page and the admin page go without
  var POLL = 4000, SLOW = 20000, SEEN = "tv-chat-seen", AWAY = "tv-chat-away", DAY = 24 * 3600e3, WHY = "A name is all you need to chat. Sign in with Google and your messages are saved.";
  var tab, tabBtn, panel, list, bar, form, input, err, online, n = 0, open = false, room = "", names = {}, data = null, timer = 0, turn = 0, drawn = "", picked = "", active = 0, waiting = { unread: 0, reports: 0, fresh: false }, note = "", blocked = null, shown = false, began = {}, gone = null;
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function btn(text, cls, fn) { var b = el("button", text, cls); b.type = "button"; b.onclick = fn; return b; }
  function token() { try { var a = JSON.parse(localStorage.getItem("nac-auth") || "null"); return (a && a.token) || ""; } catch (e) { return ""; } }
  function seen(v) { try { if (v) localStorage.setItem(SEEN, String(v)); return Number(localStorage.getItem(SEEN)) || 0; } catch (e) { return v || 0; } }
  // Closing the button keeps it away for a day on this device. `c` is how many messages were waiting then: one more brings it back.
  function away(set) {
    try {
      if (set) localStorage.setItem(AWAY, JSON.stringify(set));
      var a = JSON.parse(localStorage.getItem(AWAY) || "null"); return a && Date.now() - a.at < DAY ? a : null;
    } catch (e) { return set || gone; }
  }
  function call(query, body) {
    var h = {}, t = token(); if (t) h.Authorization = "Bearer " + t; if (body) h["Content-Type"] = "application/json";
    return fetch("/api/chat" + (query || ""), { method: body ? "POST" : "GET", headers: h, body: body ? JSON.stringify(body) : undefined }).catch(function () { if (body) failed("offline"); throw new Error("The connection dropped. Try again."); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { if (body && r.status !== 401) failed(String(r.status)); var e = new Error(j.error || "Something went wrong. Try again."); e.status = r.status; throw e; } return j; });
    });
  }
  // Only what someone tried to do: the room is asked for again every few seconds, and a lost signal would count each time.
  function failed(status) { track("request_failed", { endpoint: "chat", status: status }); }
  // A name will do; `google` asks someone who has only a name to sign in, so that what they write is kept.
  function sign(google) {
    google = google === true; var why = google ? "Sign in with Google and your messages are saved to your account." : WHY;
    return (window.flySign ? window.flySign(why, google) : window.FlyAuth ? window.FlyAuth.ask(why, google) : Promise.resolve(false)).then(function (ok) { if (ok) { if (data) data.canTalk = true; drawn = ""; load(); } return ok; });
  }
  function track(name, p) { if (window.flyTrack) window.flyTrack(name, p); }

  // Dark glass over the ridge's colors, small enough to sit beside the page. The mountains along the top are three of public/ridge.svg's five.
  var RIDGE = "url(\"data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 64" preserveAspectRatio="none"><path fill="#1D5C63" fill-opacity=".55" d="M0 42C28 42 28 26 56 26C84 26 84 34 112 34C145 34 145 8 178 8C208 8 208 30 238 30C269 30 269 18 300 18C320 18 320 24 340 24V64H0z"/><path fill="#1D5C63" d="M0 34C24 34 24 50 48 50C84 50 84 32 120 32C153 32 153 50 186 50C224 50 224 28 262 28C301 28 301 46 340 46V64H0z"/><path fill="#0B2A21" d="M0 54C35 54 35 60 70 60C110 60 110 48 150 48C191 48 191 60 232 60C286 60 286 50 340 50V64H0z"/></svg>') + "\")";
  var ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 5h16v11H11l-4 4v-4H4z"/><path d="M8.5 9.5h7M8.5 12.3h4.5"/></svg>';
  var SEND = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  var STARTERS = ["What's biting today?", "Where is everyone fishing this week?", "What fly is working for you?"];
  var CSS = ".tvc-tab,.tvc,.tvc *,.tvc-tab *{box-sizing:border-box}.tvc-tab,.tvc{font-family:Source Sans,ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#EDF3EF;letter-spacing:0;text-transform:none}" +
    ".tvc-tab{position:fixed;right:20px;bottom:calc(env(safe-area-inset-bottom,0px) + 20px);z-index:60;display:flex;align-items:stretch;border:1px solid rgba(235,192,122,.45);border-radius:26px;background:rgba(11,42,33,.94);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 8px 28px rgba(8,28,22,.32);transition:transform .2s,border-color .2s;animation:tvc-in .5s cubic-bezier(.2,.8,.2,1)}.tvc-tab:hover{transform:translateY(-2px);border-color:#EBC07A}.tvc-tab[hidden],.tvc[hidden]{display:none}" +
    ".tvc-tab button{border:0;background:none;color:inherit;font-family:inherit;cursor:pointer}.tvc-tb{display:flex;align-items:center;gap:11px;min-height:50px;padding:6px 4px 6px 8px;border-radius:26px 0 0 26px;text-align:left;line-height:1.2}.tvc-tx{display:grid;place-items:center;width:44px;padding:0 4px 0 0;border-radius:0 26px 26px 0;font-size:20px;font-weight:300;line-height:1}.tvc-tab .tvc-tx{color:#C9D8D0}.tvc-tab .tvc-tx:hover{color:#EBC07A}" +
    ".tvc-tab .ic{position:relative;display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:#1D5C63;color:#fff;flex:none}.tvc-tab .fs{display:flex;flex:none}.tvc-tab .fs .tvc-av{width:34px;height:34px;border:2px solid #0B2A21}.tvc-tab .fs .tvc-av+.tvc-av{margin-left:-11px}.tvc-tab .t1{display:flex;align-items:center;gap:7px;font-size:14px;font-weight:600;white-space:nowrap}.tvc-tab .t2{display:block;margin-top:2px;font-size:13px;font-weight:500;color:#EBC07A;white-space:nowrap}" +
    ".tvc-dot{position:relative;flex:none;width:8px;height:8px;border-radius:50%;background:#EBC07A}.tvc-dot:after{content:'';position:absolute;inset:0;border-radius:50%;background:#EBC07A;animation:tvc-ping 2.4s ease-out infinite}" +
    "@keyframes tvc-ping{0%{transform:scale(1);opacity:.7}70%,100%{transform:scale(3);opacity:0}}@keyframes tvc-in{from{opacity:0;transform:translateY(14px)}}" +
    ".tvc{position:fixed;right:20px;bottom:calc(env(safe-area-inset-bottom,0px) + 20px);z-index:61;width:320px;height:min(444px,calc(100vh - 40px));display:flex;flex-direction:column;background:#0B2A21;border:1px solid rgba(235,192,122,.3);border-radius:18px;overflow:hidden;box-shadow:0 18px 56px rgba(8,28,22,.45);font-size:15px;line-height:1.42;animation:tvc-in .28s cubic-bezier(.2,.8,.2,1)}" +
    ".tvc button{font-family:inherit;cursor:pointer}.tvc button:focus-visible,.tvc-tab button:focus-visible,.tvc textarea:focus-visible{outline:2px solid #EBC07A;outline-offset:2px}.tvc .tvc-l:focus-visible{outline:2px solid #EBC07A;outline-offset:-3px}" +
    ".tvc-h{flex:none;display:flex;align-items:flex-start;height:84px;padding:12px 6px 0 18px;background:RIDGE 0 100%/100% 52px no-repeat,linear-gradient(#0F3D2E,#17504F)}.tvc-h div{flex:1}.tvc-h h2{margin:0;font-size:17px;font-weight:600;color:#fff;font-family:inherit;line-height:1.2;letter-spacing:-.01em}.tvc-h .on{display:flex;align-items:center;gap:8px;margin-top:4px;color:#F3D9A6;font-size:13px;font-weight:500}.tvc-h .on:empty{display:none}.tvc-h button{display:grid;place-items:center;width:44px;height:44px;margin-top:-8px;border:0;background:none;color:#fff;font-size:24px;font-weight:300;line-height:1}" +
    ".tvc-b{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;padding:4px 14px 10px;border-bottom:1px solid rgba(255,255,255,.09);flex:none}.tvc-b::-webkit-scrollbar{display:none}.tvc-b button{flex:none;min-height:36px;padding:0 14px;border:1px solid rgba(255,255,255,.2);border-radius:18px;background:none;color:#EDF3EF;font-size:13.5px;font-weight:500}.tvc-b button:hover{border-color:#EBC07A}.tvc-b button[aria-pressed=true]{background:#EBC07A;border-color:#EBC07A;color:#0A2A20;font-weight:600}.tvc-b button b{display:inline-grid;place-items:center;min-width:18px;height:18px;margin-left:7px;padding:0 5px;border-radius:9px;background:#DB7B32;color:#0A2A20;font-size:12px}" +
    ".tvc-b button.p{display:flex;align-items:center;gap:7px;padding-left:5px}.tvc-b button.p b{margin-left:0}.tvc-av{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;object-fit:cover;background:#1D5C63;color:#fff;font-size:12.5px;font-weight:600;flex:none}" +
    ".tvc-l{flex:1;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.25) transparent;padding:12px 14px;display:flex;flex-direction:column;gap:9px;overscroll-behavior:contain}.tvc-l p{margin:0}.tvc-q{color:#A9BFB4;font-size:13px}.tvc-q a{color:#EBC07A}.tvc-l>.tvc-q:first-child{margin-bottom:auto}" +
    ".tvc-m{max-width:86%;align-self:flex-start}.tvc-m.mine{align-self:flex-end}.tvc-m .who{border:0;background:none;padding:3px 0;min-height:26px;font-size:13px;font-weight:600;color:#EBC07A}.tvc-m button.who:hover{text-decoration:underline;text-underline-offset:3px}.tvc-m span.who{display:inline-block}.tvc-m time{color:#A9BFB4;font-size:12px;margin-left:7px}" +
    ".tvc-m p{background:rgba(255,255,255,.09);border-radius:4px 14px 14px 14px;padding:8px 13px;overflow-wrap:anywhere;width:fit-content}.tvc-m.mine p{background:#1D5C63;color:#fff;border-radius:14px 4px 14px 14px;margin-left:auto}.tvc-m.mine div:first-child{text-align:right}" +
    ".tvc-a{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}.tvc-a button,.tvc-s button{min-height:36px;padding:0 13px;border:1px solid rgba(255,255,255,.24);border-radius:18px;background:none;color:#EDF3EF;font-size:13px;font-weight:500}.tvc-a button:hover,.tvc-s button:hover{border-color:#EBC07A;color:#EBC07A}" +
    ".tvc-s{margin:auto 0;display:flex;flex-direction:column;align-items:flex-start;gap:6px}.tvc-s h3{margin:0 0 4px;font:600 19px/1.25 inherit;font-family:inherit;color:#fff;letter-spacing:-.01em}.tvc-s button{min-height:40px;border-radius:20px;padding:0 16px;font-size:14px;text-align:left}" +
    ".tvc-f{flex:none;padding:8px 12px 12px}.tvc-f form{display:flex;align-items:flex-end;padding:4px;border:1px solid rgba(255,255,255,.34);border-radius:26px;background:rgba(255,255,255,.06)}.tvc-f form:focus-within{border-color:#EBC07A}.tvc-f textarea{flex:1;min-width:0;height:42px;max-height:110px;resize:none;border:0;padding:10px 8px 8px 14px;font:400 16px/1.4 inherit;font-family:inherit;background:none;color:#fff}.tvc .tvc-f textarea:focus-visible{outline:0}.tvc-f textarea::placeholder{color:#A9BFB4;opacity:1}.tvc-go{display:grid;place-items:center;width:42px;height:42px;flex:none;border:0;border-radius:50%;background:#EBC07A;color:#0A2A20}.tvc-go:hover{background:#F3D9A6}.tvc-go[disabled]{opacity:.55}" +
    ".tvc-e{margin:0;color:#FFC9A3;font-size:14px}.tvc-e:not(:empty){margin:0 6px 8px}.tvc-e button{border:0;background:none;padding:0 4px;font-size:14px;text-decoration:underline;color:inherit}" +
    "@media (pointer:coarse){.tvc-b button,.tvc-a button,.tvc-s button{min-height:44px;border-radius:22px}.tvc-go{width:44px;height:44px}.tvc-m .who{min-height:36px}}" +
    "@media (max-width:560px){.tvc-tab{right:14px;bottom:calc(env(safe-area-inset-bottom,0px) + 14px)}.tvc{left:0;right:0;bottom:0;width:auto;height:min(72vh,560px);height:min(72dvh,560px);border-width:1px 0 0;border-radius:18px 18px 0 0;padding-bottom:env(safe-area-inset-bottom,0px)}}@media (prefers-reduced-motion:reduce){.tvc-tab,.tvc,.tvc-dot:after{animation:none;transition:none}}@media print{.tvc-tab,.tvc{display:none}}";
  CSS = CSS.replace("RIDGE", RIDGE);

  function build() {
    var s = el("style"); s.textContent = CSS; document.head.appendChild(s);
    tab = el("div", null, "tvc-tab"); tab.hidden = true; tabBtn = btn("", "tvc-tb", show); var no = btn("×", "tvc-tx", dismiss); no.setAttribute("aria-label", "Hide chat for today");
    tab.appendChild(tabBtn); tab.appendChild(no); document.body.appendChild(tab);
    panel = el("section", null, "tvc"); panel.hidden = true; panel.setAttribute("aria-label", "Chat");
    var h = el("div", null, "tvc-h"), hd = el("div"); online = el("span", "", "on"); var x = btn("×", "", hide); x.setAttribute("aria-label", "Close chat");
    hd.appendChild(el("h2", "Chat")); hd.appendChild(online); h.appendChild(hd); h.appendChild(x);
    bar = el("div", null, "tvc-b"); list = el("div", null, "tvc-l"); list.setAttribute("role", "log"); list.setAttribute("aria-live", "polite"); list.tabIndex = 0;
    form = el("div", null, "tvc-f"); err = el("p", "", "tvc-e"); err.setAttribute("role", "status");
    [h, bar, list, form].forEach(function (e) { panel.appendChild(e); }); document.body.appendChild(panel);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && open && (document.activeElement === document.body || panel.contains(document.activeElement))) hide(); });
    panel.addEventListener("pointerdown", function () { active = Date.now(); });
  }
  function badge() {
    if (!tab) return;
    var c = waiting.unread + waiting.reports, a = away();
    if (a && c < a.c) a = away({ at: a.at, c: c });   // they read some since
    tab.hidden = open || !(a ? c > a.c : n >= 2 || c); if (n >= 2 && !tab.hidden && !shown) { shown = true; track("chat_available"); } tabBtn.textContent = "";
    var fs = waiting.here || [], who = el("span", null, fs.length ? "fs" : "ic"), txt = el("span"), t1 = el("span", null, "t1");
    if (fs.length) fs.forEach(function (p) { who.appendChild(face(p)); }); else who.innerHTML = ICON;
    if (n >= 2) t1.appendChild(el("span", null, "tvc-dot"));
    t1.appendChild(document.createTextNode(n >= 2 ? n + " people online" : "Chat"));
    txt.appendChild(t1); txt.appendChild(el("span", c ? c + (c === 1 ? " new message" : " new messages") : waiting.fresh ? "See what they're saying" : fs.length ? "Join the chat" : "Say hello", "t2"));
    tabBtn.appendChild(who); tabBtn.appendChild(txt);
    tabBtn.setAttribute("aria-label", "Chat, " + n + " online" + (c ? ", " + c + " new" : waiting.fresh ? ", new messages" : ""));
  }
  function show(from) { open = true; active = Date.now(); panel.hidden = false; drawn = ""; badge(); draw(); load(); track("chat_open", { origin: from === "page" ? "page" : waiting.unread ? "unread" : "tab" }); (input && matchMedia("(min-width:561px)").matches ? input : list).focus(); }
  function hide() { open = false; clearTimeout(timer); turn++; panel.hidden = true; waiting.fresh = false; badge(); peek(); if (!tab.hidden) tabBtn.focus(); }
  function dismiss() { gone = { at: Date.now(), c: waiting.unread + waiting.reports }; away(gone); badge(); track("chat_hide"); }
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
    online.textContent = ""; if (total) { if (total >= 2) online.appendChild(el("span", null, "tvc-dot")); online.appendChild(document.createTextNode(total >= 2 ? total + " people online" : "Only you right now")); }
    var key = JSON.stringify([room, d && d.msgs, d && d.reported, people, d && d.talks, d && d.canTalk, d && d.saves, total >= 2, picked, note]); if (key === drawn) return; drawn = key;
    // The row of places: everyone, then people.
    var left = bar.scrollLeft, had = {}; bar.textContent = "";
    function place(id, name, unread, who) { if (had[id]) return; had[id] = 1; var b = btn(name, who ? "p" : "", function () { if (!id || d.canTalk) go(id); else sign().then(function (ok) { if (ok) go(id); }); }); if (who) b.insertBefore(face(who), b.firstChild); b.setAttribute("aria-pressed", String(room === id)); if (unread) { b.appendChild(el("b", String(unread))); b.setAttribute("aria-label", name + ", " + unread + " new"); } bar.appendChild(b); }
    place("", "Everyone");
    if (d) {
      d.talks.forEach(function (p) { place(p.id, p.name, p.id === room ? 0 : p.unread, p); });
      if (room && room !== "!") place(room, names[room] || "Angler", 0, people.filter(function (p) { return p.id === room; })[0] || { name: names[room] || "Angler" });
      people.forEach(function (p) { if (p.id) place(p.id, p.name, 0, p); else { var b = btn(p.name, "p", sign); b.insertBefore(face(p), b.firstChild); bar.appendChild(b); } });
      if (d.admin) place("!", "Reported", 0);
    }
    bar.scrollLeft = left;
    // The messages. Stay at the bottom unless the reader has scrolled up.
    var low = list.scrollHeight - list.scrollTop - list.clientHeight < 60 || !list.childNodes.length, top = list.scrollTop;
    list.textContent = "";
    if (room === "!") reported(d); else if (!d || !d.msgs) list.appendChild(el("p", "Loading…", "tvc-q"));
    else {
      list.appendChild(el("p", room ? "Only you and " + (names[room] || "Angler") + " see these. " + (d.saves ? "They're saved to your account." : "They clear after a day.") : "Anyone on the site can read this. Messages clear after a day." + (d.msgs.length ? " Tap a name to message them." : ""), "tvc-q"));
      if (room) {
        var a = el("div", null, "tvc-a");
        if (!d.saves && d.google) a.appendChild(btn("Sign in to save", "", function () { sign(true); }));
        if (d.msgs.length) a.appendChild(btn("Delete conversation", "", function () { if (window.confirm("Delete this conversation for both of you?")) act({ op: "clear", user: room }, function () { track("chat_clear"); }); }));
        list.appendChild(a);
      }
      if (!room && !d.msgs.length && total >= 2) {   // an empty room offers a first line; tapping one puts it in the box, to send or change
        var s = el("div", null, "tvc-s"); s.appendChild(el("h3", total === 2 ? "Someone else is here. Say hello." : (total - 1) + " others are here. Say hello."));
        STARTERS.forEach(function (q, i) { s.appendChild(btn(q, "", function () { if (!input) return; input.value = q; input.focus(); track("chat_starter", { n: i + 1 }); })); }); list.appendChild(s);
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
    var mode = !d || room === "!" ? "" : !room && total < 2 ? "alone" : "write";
    err.textContent = note; if (note && blocked) { var who = blocked; err.appendChild(btn("Undo", "", function () { act({ op: "unblock", user: who }, function () { note = ""; blocked = null; }); })); }
    if (form.dataset.mode === mode && form.dataset.room === room) return;
    form.dataset.mode = mode; form.dataset.room = room; form.textContent = ""; input = null; form.hidden = !mode; form.appendChild(err);
    if (mode === "alone") { var al = el("p", "You're the only one on right now. The chat opens when someone else comes on. Until then, ", "tvc-q"), fo = el("a", "ask on the forum"); fo.href = "/forum?new=1"; al.appendChild(fo); al.appendChild(document.createTextNode(".")); form.appendChild(al); }
    else if (mode === "write") {
      var f = el("form"), b = el("button", null, "tvc-go"), to = room ? "Message " + (names[room] || "Angler") : "Message everyone"; b.type = "submit"; b.innerHTML = SEND; b.setAttribute("aria-label", "Send");
      input = el("textarea"); input.rows = 1; input.maxLength = 500; input.placeholder = to; input.setAttribute("aria-label", to); input.enterKeyHint = "send";
      input.addEventListener("input", function () { active = Date.now(); input.style.height = "44px"; input.style.height = Math.min(110, input.scrollHeight + 2) + "px"; });
      input.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } });
      f.onsubmit = function (e) {
        e.preventDefault(); var box = input, text = box.value.trim(), at = room; if (!text || b.disabled) return;
        // Write first, give a name after: it goes out as soon as there is one.
        if (!data || !data.canTalk) { sign().then(function (ok) { if (ok && input === box) f.requestSubmit(); else if (ok && input) { input.value = text; } }); return; }
        b.disabled = true; note = ""; blocked = null;
        call("", { op: "say", body: text, to: at }).then(function () { box.value = ""; box.style.height = "44px"; list.scrollTop = list.scrollHeight; track("chat_message", { kind: at ? "private" : "room" }); if (!began[at]) { began[at] = 1; track(at ? "chat_private_start" : "chat_join"); } }).catch(function (x) { note = x.message; })
          .then(function () { b.disabled = false; drawn = ""; draw(); load(); });
      };
      f.appendChild(input); f.appendChild(b); form.appendChild(f);
    }
  }

  // While the chat is shut: is anything new? Asked each time live.js checks in, and only when there is someone to hear from.
  function peek() {
    if (open || !((n >= 2 && !away()) || token())) return badge();
    call("?op=peek").then(function (p) { waiting = { unread: p.unread, reports: p.reports, fresh: p.last > seen(), here: n >= 2 ? p.here : [] }; badge(); }).catch(badge);
  }
  build();
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-chat],a.top[href=\"/chat\"]"); if (a) { e.preventDefault(); if (!open) show("page"); } });
  window.flyChat = { open: function () { if (!open) show(); } };   // for a card or a link elsewhere on the page
  window.addEventListener("fly-live", function (e) { n = e.detail; if (open) draw(); else peek(); });
  document.addEventListener("visibilitychange", function () { if (open) load(); });
})();

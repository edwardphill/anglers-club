// Signing in, once, for every public page: a button in the header and one dialog, with Google or just a name. The session
// is the same one the Tennessee Valley Angler app uses (localStorage "nac-auth", from /api/auth). Pages use window.FlyAuth:
//   get()          { token, user } or null         ready        resolves when the saved session has been checked
//   ask(why, g)    opens the dialog if nobody is signed in (g: with Google); resolves true once someone is
//   google(box)    draws Google's button in box    on(fn)       runs fn(get()) after every change
//   profile()      loads public/profile.js: the profile form and cards
//   mine()         the caller's own profile if it's up, or null      account()   the dialog with their name and signing out
//   post(body)     POST /api/auth                  set(auth)    saves or clears the session
(function () {
  "use strict";
  var KEY = "nac-auth", mem = null, gcid = "", subs = [], dlg, waiting = null, me = null, asked = false, gsi, NONAME = "Angler";
  try { var a = JSON.parse(localStorage.getItem(KEY) || "null"); if (a && a.token) mem = a; } catch (e) {}
  function el(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function set(a) {
    mem = a && a.token ? { token: a.token, user: a.user } : null; if (!mem) me = null;
    try { mem ? localStorage.setItem(KEY, JSON.stringify(mem)) : localStorage.removeItem(KEY); } catch (e) {}
    header(); subs.forEach(function (f) { f(mem); });
  }
  function failed(status) { flyTrack("request_failed", { endpoint: "auth", status: status }); }
  function post(body) {
    var h = { "Content-Type": "application/json" }; if (mem) h.Authorization = "Bearer " + mem.token;
    return fetch("/api/auth", { method: "POST", headers: h, body: JSON.stringify(body) }).catch(function () { failed("offline"); throw new Error("The connection dropped. Try again."); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { failed(String(r.status)); throw new Error(j.error || "Something went wrong. Try again."); } return j; });
    });
  }
  function enter(body) { return post(body).then(function (j) { asked = false; var how = body.type === "google" ? "google" : "name"; if (j.created) flyTrack("sign_up", { method: how }); flyTrack("login", { method: how }); set({ token: j.token, user: j.user }); return who().then(function () { return j; }); }); }
  // Google refuses to sign anyone in inside another app's own browser, where a link tapped in Instagram or Facebook opens.
  var UA = navigator.userAgent, APP = /Instagram/.test(UA) ? "Instagram" : /FBAN|FBAV|FB_IAB/.test(UA) ? "Facebook" : /musical_ly|BytedanceWebview|TikTok/i.test(UA) ? "TikTok" : /Snapchat/.test(UA) ? "Snapchat" : "";
  function outside(box) {
    var b = el("button", "Copy the link", "cta ghost"); b.type = "button"; box.textContent = ""; box.className = "";
    box.appendChild(el("p", "Google won't let people sign in from inside " + APP + ". Open the menu in the corner and choose your phone's browser, or copy the link and paste it there.")); box.appendChild(b);
    b.onclick = function () { var no = function () { window.prompt("Copy this link", location.href); }; if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function () { b.textContent = "Link copied"; }, no); else no(); };
  }
  function google(box) {
    if (!gcid) { box.hidden = true; return; }
    if (APP) { outside(box); return; }
    gsi = gsi || new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
      s.onload = function () {
        window.google.accounts.id.initialize({ client_id: gcid, use_fedcm_for_prompt: true, callback: function (r) {
          enter({ type: "google", credential: r && r.credential }).then(function () { finish(true); }).catch(function (e) { if (dlg && dlg.open) $err(e.message); else window.alert(e.message); });
        } });
        ok();
      };
      s.onerror = function () { gsi = null; s.remove(); no(); }; document.head.appendChild(s);
    });
    gsi.then(function () { box.textContent = ""; window.google.accounts.id.renderButton(box, { type: "standard", theme: "outline", size: "large", text: "signin_with", width: 260 }); },
      function () { box.textContent = "Google sign-in didn't load. Check your connection and try again."; });
  }
  function $err(t) { dlg.querySelector(".si-err").textContent = t; }
  function finish(ok) { var w = waiting; waiting = null; if (asked && !ok) flyTrack("login_dismiss"); asked = false; if (dlg && dlg.open) dlg.close(); if (w) w(ok); }
  function known() { return mem && mem.user && mem.user.name && mem.user.name !== NONAME ? mem.user.name : ""; }

  function open(why, onlyG) {
    if (!dlg) {
      dlg = el("dialog", null, "si"); dlg.setAttribute("aria-labelledby", "si-t"); document.body.appendChild(dlg);
      dlg.addEventListener("close", function () { finish(false); });
    }
    var isG = mem && mem.user && mem.user.google, box = el("div", null, "si-in"), t = el("h2", isG ? "Your account" : mem ? "Keep your account" : "Sign in"); t.id = "si-t"; t.tabIndex = -1; t.autofocus = true;   // so a phone doesn't open its keyboard over the Google button
    if (!isG) { asked = true; flyTrack("login_prompt", { reason: why || (mem ? "Keep your account" : "Sign in button") }); }
    dlg.textContent = ""; dlg.appendChild(box); box.appendChild(t);
    box.appendChild(el("p", why || (isG ? "Signed in with Google. What you save follows you to any device." : mem ? "You're " + (known() || "using this device without a name") + ", on this device only. Sign in with Google and everything you've saved comes with you." : "One sign-in for the whole site. What you save follows you to any device."), "muted"));
    if (!isG && gcid) { var g = el("div", null, "si-g"); box.appendChild(g); google(g); }
    if (isG) { var pb = el("button", me ? "Edit your profile" : "Add your photo and profile", "cta"); pb.type = "button"; pb.onclick = function () { dlg.close(); profile().then(function (P) { return P.edit("account"); }).catch(function (e) { window.alert(e.message); }); }; box.appendChild(pb); }
    var f = el("form"), l = el("label", isG || mem ? "Name on your posts" : gcid ? "Or use just a name, on this device" : "Your name"), i = el("input"), b = el("button", "Save name", "cta" + (gcid || isG ? " ghost" : "")), x = el("button", mem || onlyG ? "Close" : "Not now", "si-x");
    i.maxLength = 30; i.autocomplete = "given-name"; i.enterKeyHint = "done"; i.value = known(); l.appendChild(i); b.type = "submit"; x.type = "button"; x.onclick = function () { dlg.close(); };
    f.appendChild(l); f.appendChild(b); if (!onlyG) box.appendChild(f); var err = el("p", "", "si-err"); err.setAttribute("role", "status"); box.appendChild(err);
    f.onsubmit = function (ev) {
      ev.preventDefault(); var n = i.value.trim(); if (!n) { $err("Enter a name."); return; } b.disabled = true;
      (mem ? post({ type: "rename", name: n }).then(function (j) { set({ token: mem.token, user: j.user }); }) : enter({ type: "guest", name: n })).then(function () { finish(true); }).catch(function (e) { $err(e.message); b.disabled = false; });
    };
    var row = el("div", null, "si-row"); row.appendChild(x);
    if (mem) {
      var o = el("button", "Sign out", "si-x"); o.type = "button"; row.appendChild(o);
      o.onclick = function () { if (isG || window.confirm("What you saved is only on this device, so signing out loses it. Sign out?")) post({ type: "signout" }).catch(function () {}).then(function () { set(null); finish(false); }); };
    }
    box.appendChild(row); if (!dlg.open) dlg.showModal();
  }
  function ask(why, g) { return ready.then(function () { if (mem && (!g || (mem.user && mem.user.google))) return true; return new Promise(function (r) { waiting = r; open(why, g && !!gcid); }); }); }

  // The profile form and cards (public/profile.js), fetched the first time someone wants them.
  var pf;
  function profile() {
    return pf = pf || new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = "/profile.js";
      s.onload = function () { ok(window.FlyProfile); }; s.onerror = function () { pf = null; s.remove(); no(new Error("That didn't load. Check your connection and try again.")); };
      document.head.appendChild(s);
    });
  }
  // On a phone the menu is one row that slides; it opens with this page's name in view.
  var menu = document.querySelector("header.site nav"), here = menu && menu.querySelector('[aria-current="page"]');
  if (here && menu.scrollWidth > menu.clientWidth) menu.scrollLeft = here.offsetLeft - menu.offsetLeft - 18;
  var btn = document.getElementById("fly-me");
  // Someone with a profile sees their photo and first name, and one tap opens it. Anyone else gets the account dialog.
  function header() {
    if (!btn) return; btn.hidden = false; btn.textContent = "";
    if (me && me.photo) { var i = el("img"); i.src = me.photo; i.alt = ""; i.width = i.height = 28; btn.appendChild(i); }
    btn.classList.toggle("pic", !!(me && me.photo)); btn.appendChild(el("span", me ? me.first : known() || (mem ? "Your account" : "Join or sign in")));
    btn.setAttribute("aria-label", me ? me.first + ", your profile" : mem ? (known() ? known() + ", your account" : "Your account") : "Join or sign in");
  }
  if (btn) btn.onclick = function () { ready.then(function () { if (!me) return open(); return profile().then(function (P) { P.card(me, { origin: "header" }); }).catch(function (e) { window.alert(e.message); }); }); };
  // After signing in or saving a profile: whose name goes in the header.
  function who() {
    if (!mem || !mem.user || !mem.user.google) return Promise.resolve();
    return fetch("/api/auth", { headers: { Authorization: "Bearer " + mem.token } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && mem) { me = j.member || null; header(); } }).catch(function () {});
  }
  header();
  var ready = fetch("/api/auth", { headers: mem ? { Authorization: "Bearer " + mem.token } : {} }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j) return; gcid = j.googleClientId || ""; me = (mem && j.member) || null;
    var fb = j.asks && document.querySelector('header.site a[href="/fly-board"]'); if (fb) fb.textContent = "Fly Board (" + j.asks + " new)";   // messages about their flyers
    var sh = j.claims && document.querySelector('header.site a[href="/shops"]'); if (sh) { sh.textContent = "Shops & Guides (" + j.claims + " to approve)"; sh.href = "/my-shop"; }   // the admin's: someone asked for a listing
    var nav = "claims" in j && document.querySelector("header.site nav"); if (nav) { var ad = el("a", "Admin" + (j.ideas ? " (" + j.ideas + " new)" : "")); ad.href = "/admin"; if (location.pathname === "/admin") ad.setAttribute("aria-current", "page"); nav.appendChild(document.createTextNode(" ")); nav.appendChild(ad); }   // the server sends claims only to the admin
    if (mem) { if (!j.user) set(null); else { mem.user = j.user; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} header(); } }
  }).catch(function () {});
  window.FlyAuth = { get: function () { return mem; }, set: set, post: post, enter: enter, ask: ask, google: google, profile: profile, mine: function () { return me; }, account: function () { open(); }, again: who, known: known, ready: ready, hasGoogle: function () { return !!gcid; }, on: function (f) { subs.push(f); }, NONAME: NONAME };
})();

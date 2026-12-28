// The Tennessee Master Angler tracker. The levels and lengths read fine without this. Sign-in is the site's own: a session
// from /api/auth kept in localStorage "nac-auth", from Google or a saved name.
(function () {
  "use strict";
  var KEY = "nac-auth", ROMAN = ["", "I", "II", "III", "IV", "V"], STATUS = { caught: "Not sent yet", mailed: "Mailed to TWRA", certified: "Certified by TWRA" };
  var $ = function (s, r) { return (r || document).querySelector(s); }, all = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  var mem = null, state = null, gcid = "", pending = null, dlg;
  try { var a = JSON.parse(localStorage.getItem(KEY) || "null"); if (a && a.token) mem = a; } catch (e) {}
  function keep(a) { mem = a; try { a ? localStorage.setItem(KEY, JSON.stringify(a)) : localStorage.removeItem(KEY); } catch (e) {} }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function call(url, method, body) {
    var h = { "Content-Type": "application/json" }; if (mem) h.Authorization = "Bearer " + mem.token;
    return fetch(url, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401 && mem) { keep(null); state = null; signedOut(); }
        if (!r.ok) throw new Error(j.error || "Something went wrong. Try again.");
        return j;
      });
    });
  }
  function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function nice(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }
  function some(n, of) { return n + " more " + (of === "fish" ? "fish" : n === 1 ? "species" : "different species"); }

  /* signing in */
  function signedOut() {
    document.body.classList.remove("has-me"); $("#ma-mine").hidden = true;
    var box = $("#ma-me"); box.textContent = "";
    box.appendChild(el("h2", "Keep your list")); box.appendChild(el("p", gcid ? "Sign in with Google and your fish are saved on every device you use." : "Add your name and your fish are saved on this device."));
    var s = el("div", null, "ma-sign"), g = el("div"), b = el("button", gcid ? "Use just a name on this device" : "Add your name", "ma-link"); b.type = "button"; b.onclick = guest;
    if (gcid) { s.appendChild(g); google(g); } s.appendChild(b); box.appendChild(s);
    paint();
  }
  var gsi;
  function google(box) {
    gsi = gsi || new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.onload = ok; s.onerror = function () { gsi = null; no(); }; document.head.appendChild(s); });
    gsi.then(function () {
      window.google.accounts.id.initialize({ client_id: gcid, callback: onGoogle, use_fedcm_for_prompt: true });
      window.google.accounts.id.renderButton(box, { type: "standard", theme: "outline", size: "large", text: "signin_with", width: 260 });
    }, function () { box.textContent = "Google sign-in didn't load."; });
  }
  function onGoogle(r) { signIn({ type: "google", credential: r && r.credential }); }
  function guest() { var n = window.prompt("Your name"); if (n && n.trim()) signIn({ type: "guest", name: n }); }
  function signIn(body) {
    return call("/api/auth", "POST", body).then(function (j) { keep({ token: j.token, user: j.user }); return load(); })
      .then(function () { if (pending) { var p = pending; pending = null; open(p); } }).catch(function (e) { window.alert(e.message); });
  }
  function signOut() { call("/api/auth", "POST", { type: "signout" }).catch(function () {}).then(function () { keep(null); state = null; signedOut(); }); }
  function load() { return call("/api/master", "GET").then(show); }

  /* what the list adds up to */
  function show(j) {
    state = j; document.body.classList.add("has-me");
    var box = $("#ma-me"), o = j.official, l = j.logged; box.textContent = "";
    box.appendChild(el("h2", o.level ? "You're a Master Angler " + ROMAN[o.level] : l.fish ? "You're on your way" : "Log your first fish"));
    if (l.fish) box.appendChild(el("p", l.fish + (l.fish === 1 ? " trophy fish" : " trophy fish") + ", " + l.species + " species. TWRA has certified " + (o.fish || "none") + (o.fish ? "" : " yet") + "."));
    if (l.level > o.level) box.appendChild(el("p", "Once they're all certified, you'll be a Master Angler " + ROMAN[l.level] + "."));
    if (l.next) box.appendChild(el("p", some(l.next.left, l.next.of) + " to reach Master Angler " + l.next.r + "."));
    else box.appendChild(el("p", "You have the fish for all five levels."));
    var b = el("button", "Log a fish", "cta"); b.type = "button"; b.onclick = function () { open(""); }; box.appendChild(b);
    var w = el("p", (j.user.google ? "Signed in as " + j.user.name + ". " : "Saved as " + j.user.name + ", on this device only. "), "hint"); w.style.marginTop = "12px";
    var x = el("button", "Sign out", "ma-link"); x.type = "button"; x.style.padding = "0";
    x.onclick = function () { if (j.user.google || window.confirm("This list is only on this device, so signing out loses it. Sign out?")) signOut(); };
    w.appendChild(x); box.appendChild(w);
    if (!j.user.google && gcid) { box.appendChild(el("p", "Sign in with Google to keep it on every device.", "hint")); var g = el("div"); g.style.marginTop = "8px"; box.appendChild(g); google(g); }
    paint();
  }
  function paint() {
    var o = state ? state.official : { level: 0 }, l = state ? state.logged : { level: 0 }, best = {}, list = $("#ma-log");
    all("[data-level]").forEach(function (li) {
      var n = +li.getAttribute("data-level"), st = $(".st", li), got = n <= o.level, near = !got && n <= l.level;
      li.className = got ? "got" : near ? "near" : ""; st.hidden = !(got || near); st.textContent = got ? "Earned" : near ? "Waiting on TWRA" : "";
    });
    (state ? state.catches : []).forEach(function (c) { if (!best[c.species] || c.inches > best[c.species]) best[c.species] = c.inches; });
    all("[data-sp]").forEach(function (li) {
      var b = best[li.getAttribute("data-sp")], s = $("small", li); li.className = b ? "got" : ""; s.hidden = !b; s.textContent = b ? "Your best: " + b + " in." : "";
      $("button", li).textContent = b ? "Add another" : "Log one";
    });
    list.textContent = ""; $("#ma-mine").hidden = !(state && state.catches.length);
    (state ? state.catches : []).forEach(function (c) {
      var li = el("li"), d = el("div"); d.appendChild(el("strong", c.name + ", " + c.inches + " in."));
      d.appendChild(el("small", nice(c.date) + (c.water ? ", " + c.water : "")));
      if (c.status === "caught") {
        var left = Math.round((Date.parse(c.by + "T12:00:00Z") - Date.parse(today() + "T12:00:00Z")) / 864e5);
        d.appendChild(el("small", left < 0 ? "The 90-day mailing window closed " + nice(c.by) + "." : left === 0 ? "Mail the form today, the last day." : "Mail the form by " + nice(c.by) + " (" + left + (left === 1 ? " day" : " days") + " left).", "due"));
      }
      var s = el("select"); s.setAttribute("aria-label", "Application for this " + c.name.toLowerCase());
      Object.keys(STATUS).forEach(function (k) { var op = el("option", STATUS[k]); op.value = k; op.selected = k === c.status; s.appendChild(op); });
      s.onchange = function () { s.disabled = true; call("/api/master", "POST", { op: "status", id: c.id, status: s.value }).then(show).catch(function (e) { window.alert(e.message); if (state) paint(); }); };
      var x = el("button", "Delete", "ma-link"); x.type = "button";
      x.onclick = function () { if (window.confirm("Delete this fish from your list?")) call("/api/master", "POST", { op: "remove", id: c.id }).then(show).catch(function (e) { window.alert(e.message); }); };
      li.appendChild(d); li.appendChild(s); li.appendChild(x); list.appendChild(li);
    });
  }

  /* logging one */
  function min(k) { var li = $('[data-sp="' + k + '"] .in'); return li ? parseFloat(li.textContent) : 0; }
  function open(sp) {
    if (!mem) { pending = sp || "any"; $("#ma-me").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (sp === "any") sp = "";
    if (!dlg) {
      dlg = el("dialog", null, "ma"); dlg.setAttribute("aria-labelledby", "ma-t");
      dlg.innerHTML = '<form novalidate><h2 id="ma-t">Log a fish</h2><label>Species<select name="species"><option value="">Pick one</option></select></label>' +
        '<div class="two"><label>Length in inches<input name="inches" inputmode="decimal" maxlength="6"></label><label>Date caught<input name="date" type="date"></label></div><p class="hint" id="ma-min"></p>' +
        '<label>Water (optional)<input name="water" maxlength="60" placeholder="Caney Fork"></label><label>Application<select name="status"></select></label>' +
        '<p class="ma-err" role="status"></p><div class="row"><button class="cta" type="submit">Save</button><button class="cta ghost" type="button">Cancel</button></div></form>';
      document.body.appendChild(dlg);
      var f = $("form", dlg);
      all("[data-sp]").forEach(function (li) { var o = el("option", $(".n", li).firstChild.textContent); o.value = li.getAttribute("data-sp"); f.species.appendChild(o); });
      Object.keys(STATUS).forEach(function (k) { var o = el("option", STATUS[k]); o.value = k; f.status.appendChild(o); });
      $(".ghost", dlg).onclick = function () { dlg.close(); };
      f.species.onchange = tell;
      f.onsubmit = function (ev) {
        ev.preventDefault(); var err = $(".ma-err", dlg), go = $('[type="submit"]', f); err.textContent = ""; go.disabled = true;
        call("/api/master", "POST", { op: "add", species: f.species.value, inches: f.inches.value, date: f.date.value, water: f.water.value, status: f.status.value })
          .then(function (j) { flyTrack("catch_logged", { species: f.species.value }); dlg.close(); show(j); }).catch(function (e) { err.textContent = e.message; }).then(function () { go.disabled = false; });
      };
    }
    var fm = $("form", dlg); fm.reset(); fm.species.value = sp || ""; fm.date.value = fm.date.max = today(); $(".ma-err", dlg).textContent = ""; tell(); dlg.showModal();
  }
  function tell() { var k = $("form", dlg).species.value; $("#ma-min").textContent = k ? "Has to be " + min(k) + " inches or longer." : ""; }
  document.addEventListener("click", function (ev) { var t = ev.target.closest && ev.target.closest("[data-log]"); if (t) open(t.getAttribute("data-log")); });

  fetch("/api/auth").then(function (r) { return r.json(); }).then(function (j) { gcid = j.googleClientId || ""; }).catch(function () {}).then(function () {
    if (!mem) return signedOut();
    return load().catch(function (e) { if (mem) { var box = $("#ma-me"); box.textContent = ""; box.appendChild(el("p", e.message)); } });
  });
})();

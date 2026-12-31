// The Tennessee Master Angler tracker. The levels and lengths read fine without this. Signing in is public/signin.js.
(function () {
  "use strict";
  var A = window.FlyAuth, ROMAN = ["", "I", "II", "III", "IV", "V"], STATUS = { caught: "Not sent yet", mailed: "Mailed to TWRA", certified: "Certified by TWRA" };
  var $ = function (s, r) { return (r || document).querySelector(s); }, all = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  var mem = A.get(), state = null, pending = null, dlg;
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function call(url, method, body) {
    var h = { "Content-Type": "application/json" }; if (mem) h.Authorization = "Bearer " + mem.token;
    return fetch(url, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).catch(function () { flyTrack("request_failed", { endpoint: url.split("?")[0].slice(5), status: "offline" }); throw new Error("The connection dropped. Nothing you typed was lost. Try again."); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401 && mem) A.set(null);
        if (!r.ok && r.status !== 401) flyTrack("request_failed", { endpoint: url.split("?")[0].slice(5), status: String(r.status) });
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
    $("#ma-mine").hidden = true;
    var box = $("#ma-me"); box.textContent = "";
    box.appendChild(el("h2", "Keep your list")); box.appendChild(el("p", A.hasGoogle() ? "Sign in with Google and your fish are saved on every device you use." : "Add your name and your fish are saved on this device."));
    var s = el("div", null, "ma-sign"), g = el("div"), b = el("button", A.hasGoogle() ? "Use just a name on this device" : "Add your name", "ma-link"); b.type = "button"; b.onclick = guest;
    if (A.hasGoogle()) { s.appendChild(g); A.google(g); } s.appendChild(b); box.appendChild(s);
    paint(); board();
  }
  function guest() { A.ask(); }

  /* the hit list: the species they're going after, picked all at once; logging one crosses it off */
  var wanted = null, hd;
  function names() { return all("[data-sp]"); }
  function hits() {
    var box = $("#hit-list"), l = state ? state.hits : [], got = {}, ul = el("ul", null, "ma-sp"), left; if (!box) return;
    (state ? state.catches : []).forEach(function (c) { if (!got[c.species] || c.inches > got[c.species]) got[c.species] = c.inches; });
    left = l.filter(function (k) { return !got[k]; });
    box.textContent = ""; box.appendChild(el("h2", "Your hit list"));
    box.appendChild(el("p", !l.length ? "Pick the fish you're going after next." : left.length ? "Targeting " + (left.length === 1 ? "this fish" : "these " + left.length + " fish") + "." : "You caught every fish on it. Pick some more."));
    left.concat(l.filter(function (k) { return got[k]; })).forEach(function (k) {
      var li = el("li", null, got[k] ? "done" : ""), n = el("span", null, "n"), name = $(".n", $('[data-sp="' + k + '"]')).firstChild.textContent; n.appendChild(el("span", name));
      if (got[k]) n.appendChild(el("small", "Caught, " + got[k] + " in."));
      li.appendChild(n);
      if (!got[k]) { li.appendChild(el("span", min(k) + " in.", "in")); var b = el("button", "Log it"); b.type = "button"; b.setAttribute("data-log", k); b.setAttribute("aria-label", "Log a " + name.toLowerCase()); li.appendChild(b); }
      ul.appendChild(li);
    });
    if (l.length) box.appendChild(ul);
    var go = el("button", l.length ? "Change the list" : "Pick your fish", l.length && left.length ? "ma-link" : "cta"); go.type = "button"; go.setAttribute("data-hits", ""); box.appendChild(go);
    if (l.length) box.appendChild(el("p", !state.user.google || !state.board ? "Only you can see this list." : "It shows on your forum profile too, if you have one.", "hint"));
  }
  function pickHits() {
    var on = {}, got = {}, f, err, go;
    (state ? state.hits : []).forEach(function (k) { on[k] = 1; }); (state ? state.catches : []).forEach(function (c) { got[c.species] = 1; });
    hd = el("dialog", null, "ma"); hd.setAttribute("aria-labelledby", "hd-t"); f = el("form"); f.noValidate = true; hd.appendChild(f);
    var h = el("h2", "Which fish are you after?"); h.id = "hd-t"; h.tabIndex = -1; h.setAttribute("autofocus", ""); h.style.outline = "0"; f.appendChild(h);
    names().forEach(function (li) {
      var g = li.parentNode, title = g.previousElementSibling.textContent, k = li.getAttribute("data-sp"), set = f.lastChild;
      if (set.title !== title) { set = el("fieldset", null, "pk"); set.appendChild(el("legend", title)); set.appendChild(el("div")); set.title = title; f.appendChild(set); }
      var l = el("label"), c = el("input"), s = el("span", $(".n", li).firstChild.textContent); c.type = "checkbox"; c.name = "hit"; c.value = k; c.checked = !!on[k]; c.disabled = !!got[k] && !on[k];
      s.appendChild(el("small", got[k] ? "Caught" : min(k) + " in.")); l.appendChild(c); l.appendChild(s); set.lastChild.appendChild(l);
    });
    [].forEach.call(f.querySelectorAll("fieldset"), function (x) { x.removeAttribute("title"); });
    var foot = el("div", null, "pk-f"), row = el("div", null, "row"), no = el("button", "Cancel", "cta ghost"); err = el("p", null, "ma-err"); err.setAttribute("role", "status"); go = el("button", "", "cta"); go.type = "submit"; no.type = "button"; no.onclick = function () { hd.close(); };
    row.appendChild(go); row.appendChild(no); foot.appendChild(err); foot.appendChild(row); f.appendChild(foot);
    function picks() { return [].map.call(f.querySelectorAll("input:checked"), function (c) { return c.value; }); }
    function count() { var p = picks(), n = p.filter(function (k) { return !got[k]; }).length; go.textContent = n ? "Save " + n + " fish" : "Save"; go.disabled = !p.length && !(state && state.hits.length); }
    f.onchange = count; count();
    var d = hd; d.onclose = function () { d.remove(); if (hd === d) hd = null; };
    f.onsubmit = function (ev) {
      ev.preventDefault(); err.textContent = "";
      if (!mem) { wanted = picks(); A.ask("Sign in to save your hit list.").then(function (ok) { if (!ok) wanted = null; }); return; }
      go.disabled = true; go.textContent = "Saving\u2026"; saveHits(picks()).catch(function (e) { err.textContent = e.message; }).then(function () { count(); });
    };
    flyTrack("form_open", { form: "hit_list" });
    document.body.appendChild(d); d.showModal();
  }
  function saveHits(list) {
    return call("/api/master", "POST", { op: "hits", species: list }).then(function (j) {
      flyTrack("hit_list_save", { count: j.hits.length }); if (hd) hd.close(); show(j); $("#hit-list").scrollIntoView({ block: "nearest" });
    });
  }
  function load() { return call("/api/master", "GET").then(show); }

  /* what the list adds up to */
  function show(j) {
    state = j;
    var box = $("#ma-me"), o = j.official, l = j.logged; box.textContent = "";
    box.appendChild(el("h2", o.level ? "You're a Master Angler " + ROMAN[o.level] : l.fish ? "You're on your way" : "Log your first fish"));
    if (l.fish) box.appendChild(el("p", l.fish + (l.fish === 1 ? " trophy fish" : " trophy fish") + ", " + l.species + " species. TWRA has certified " + (o.fish || "none") + (o.fish ? "" : " yet") + "."));
    if (l.level > o.level) box.appendChild(el("p", "Once they're all certified, you'll be a Master Angler " + ROMAN[l.level] + "."));
    if (l.next) box.appendChild(el("p", some(l.next.left, l.next.of) + " to reach Master Angler " + l.next.r + "."));
    else box.appendChild(el("p", "You have the fish for all five levels."));
    var b = el("button", "Log a fish", "cta"); b.type = "button"; b.onclick = function () { open(""); }; box.appendChild(b);
    var w = el("p", (j.user.google ? "Signed in as " + j.user.name + ". " : "Saved as " + j.user.name + ", on this device only. "), "hint"); w.style.marginTop = "12px";
    var x = el("button", j.user.google ? "Account" : "Change", "ma-link"); x.type = "button"; x.style.padding = "0"; x.onclick = function () { A.account(); };
    w.appendChild(x); box.appendChild(w);
    if (!j.user.google && A.hasGoogle()) { box.appendChild(el("p", "Sign in with Google to keep it on every device.", "hint")); var g = el("div"); g.style.marginTop = "8px"; box.appendChild(g); A.google(g); }
    paint(); board();
  }

  /* the leaderboard: everyone with a fish who hasn't come off it, and the caller's own switch */
  var turn = 0;
  function board() {
    var me = $("#lb-me"), box = $("#lb-rows"), t = ++turn; me.textContent = "";
    if (state) {
      var l = el("label", null, "lb-on"), c = el("input"), s = el("span", "Show me on the leaderboard"); c.type = "checkbox"; c.checked = state.board;
      s.appendChild(el("small", "Everyone can see your first name and your progress. The fish you've logged, your photos and your waters stay private."));
      if (state.board && !state.catches.length) s.appendChild(el("small", "You'll show up once you log a fish."));
      c.onchange = function () { c.disabled = true; call("/api/master", "POST", { op: "board", on: c.checked }).then(function (j) { show(j); var n = $("#lb-me input"); if (n) n.focus(); }).catch(function (e) { window.alert(e.message); board(); }); };
      l.appendChild(c); l.appendChild(s); me.appendChild(l);
    } else if (!mem) { var b = el("button", "Sign in to join the leaderboard", "ma-link"); b.type = "button"; b.onclick = function () { A.ask("Sign in to join the leaderboard."); }; me.appendChild(b); }
    call("/api/master?board=1", "GET").then(function (j) { if (t === turn) rows(box, j.rows); }, function () { if (t === turn) { box.textContent = ""; box.appendChild(el("p", "The leaderboard didn't load. Refresh the page to try again.")); } });
  }
  function rows(box, list) {
    box.textContent = "";
    if (!list.length) { box.appendChild(el("p", "Nobody is on the leaderboard yet.")); return; }
    var tb = el("table"), h = el("tr"), th = el("thead"), b = el("tbody"), rank = 0;
    ["", "Angler", "Patches", "Fish caught"].forEach(function (x, i) { var c = el(i ? "th" : "td", x, i ? "" : "rk"); if (i) c.scope = "col"; h.appendChild(c); }); th.appendChild(h); tb.appendChild(th);
    list.forEach(function (r, i) {
      var p = list[i - 1], tr = el("tr", null, r.you ? "you" : ""), n = el("th", r.member ? null : r.name); n.scope = "row"; if (!p || p.program !== r.program || p.caught !== r.caught) rank = i + 1;
      if (r.member) { var pb = el("button", r.name, "lb-p"); pb.type = "button"; pb.setAttribute("aria-label", r.name + "'s profile"); pb.onclick = function () { A.profile().then(function (P) { P.card(r.member, { origin: "leaderboard" }); }).catch(function (e) { window.alert(e.message); }); }; n.appendChild(pb); }
      if (r.you) n.appendChild(el("small", "You")); tr.appendChild(el("td", rank, "rk")); tr.appendChild(n);
      [[r.program, r.patches + " of 5"], [r.caught, r.species + " of 27"]].forEach(function (v) {
        var c = el("td"), bar = el("span", null, "lb-bar"), f = el("i"); f.style.width = v[0] + "%"; bar.appendChild(f);
        c.appendChild(el("b", v[0] + "%")); c.appendChild(bar); c.appendChild(el("small", v[1])); tr.appendChild(c);
      });
      b.appendChild(tr);
    });
    tb.appendChild(b); box.appendChild(tb);
  }
  function paint() {
    hits();
    var o = state ? state.official : { level: 0 }, l = state ? state.logged : { level: 0 }, best = {}, list = $("#ma-log");
    all("[data-level]").forEach(function (li) {
      var n = +li.getAttribute("data-level"), st = $(".st", li), got = n <= o.level, near = !got && n <= l.level;
      li.className = got ? "got" : near ? "near" : ""; st.hidden = !(got || near); st.textContent = got ? "Earned" : near ? "Waiting on TWRA" : "";
    });
    (state ? state.catches : []).forEach(function (c) { if (!best[c.species] || c.inches > best[c.species]) best[c.species] = c.inches; });
    names().forEach(function (li) {
      var b = best[li.getAttribute("data-sp")], s = $("small", li); li.className = b ? "got" : ""; var hit = !b && state && state.hits.indexOf(li.getAttribute("data-sp")) >= 0; s.hidden = !(b || hit); s.textContent = b ? "Your best: " + b + " in." : hit ? "On your hit list" : "";
      $("button", li).textContent = b ? "Add another" : "Log one";
    });
    list.textContent = ""; $("#ma-mine").hidden = !(state && state.catches.length);
    (state ? state.catches : []).forEach(function (c) {
      var li = el("li"), d = el("div", null, "d"); li.appendChild(thumb(c)); d.appendChild(el("strong", c.name + ", " + c.inches + " in."));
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

  /* photos: private, so they are fetched with the session and shown from memory */
  var pics = {}, pick, picked;
  function choose(then) {
    if (!pick) { pick = el("input"); pick.type = "file"; pick.accept = "image/*"; pick.id = "ma-file"; pick.hidden = true; document.body.appendChild(pick); pick.onchange = function () { if (pick.files[0]) picked(pick.files[0]); }; }
    picked = then; pick.value = ""; pick.click();
  }
  function photoUrl(id) {
    return pics[id] = pics[id] || fetch("/api/master?photo=" + encodeURIComponent(id), { headers: { Authorization: "Bearer " + mem.token } }).then(function (r) { if (!r.ok) throw new Error(); return r.blob(); }).then(function (b) { return URL.createObjectURL(b); });
  }
  function attach(c, b) {
    choose(function (file) {
      b.disabled = true; if (!c.photo) b.textContent = "Saving…";
      FlyPhoto.shrink(file).then(function (u) { return call("/api/master", "POST", { op: "photo", id: c.id, photo: u.split(",")[1] }); }).then(function (j) { delete pics[c.id]; show(j); }).catch(function (e) { window.alert(e.message); paint(); });
    });
  }
  function thumb(c) {
    var b = el("button", c.photo ? null : "Add photo", "ma-th"); b.type = "button";
    if (!c.photo) { b.onclick = function () { attach(c, b); }; return b; }
    var im = el("img"); im.alt = ""; b.setAttribute("aria-label", "Open the photo of this " + c.name.toLowerCase()); b.appendChild(im);
    photoUrl(c.id).then(function (u) { im.src = u; }, function () { delete pics[c.id]; });
    b.onclick = function () {
      photoUrl(c.id).then(function (u) {
        var d = el("dialog", null, "ma-big"), big = el("img"), row = el("div", null, "row"), x = el("button", "Close"), s = el("button", "Change photo"); d.setAttribute("aria-label", c.name + " photo");
        big.src = u; big.alt = "Your " + c.name.toLowerCase(); x.type = s.type = "button"; x.onclick = function () { d.close(); }; s.onclick = function () { d.close(); attach(c, b); };
        d.onclick = function (ev) { if (ev.target === d) d.close(); }; d.onclose = function () { d.remove(); };
        row.appendChild(x); row.appendChild(s); d.appendChild(big); d.appendChild(row); document.body.appendChild(d); d.showModal(); x.focus();
      }, function () {});
    };
    return b;
  }

  /* logging one */
  var shot = null, dated = false;
  function min(k) { var li = $('[data-sp="' + k + '"] .in'); return li ? parseFloat(li.textContent) : 0; }
  function open(sp) {
    if (!mem) { pending = sp || "any"; A.ask("Sign in to save your fish.").then(function (ok) { if (!ok) pending = null; }); return; }
    if (sp === "any") sp = "";
    flyTrack("form_open", { form: "master_angler" });
    if (!dlg) {
      dlg = el("dialog", null, "ma"); dlg.setAttribute("aria-labelledby", "ma-t");
      dlg.innerHTML = '<form novalidate><h2 id="ma-t">Log a fish</h2><button type="button" class="ma-pic"></button><label>Species<select name="species"><option value="">Pick one</option></select></label>' +
        '<div class="two"><label>Length in inches<input name="inches" inputmode="decimal" maxlength="6"></label><label>Date caught<input name="date" type="date"></label></div><p class="hint" id="ma-min"></p>' +
        '<label>Water (optional)<input name="water" maxlength="60" placeholder="Caney Fork"></label>' +
        '<p class="ma-err" role="status"></p><div class="row"><button class="cta" type="submit">Save</button><button class="cta ghost" type="button">Cancel</button></div></form>';
      document.body.appendChild(dlg);
      var f = $("form", dlg);
      names().forEach(function (li) { var o = el("option", $(".n", li).firstChild.textContent); o.value = li.getAttribute("data-sp"); f.species.appendChild(o); });
      $(".ghost", dlg).onclick = function () { dlg.close(); };
      f.species.onchange = tell; f.date.addEventListener("input", function () { dated = true; });
      $(".ma-pic", dlg).onclick = function () {
        choose(function (file) {
          var err = $(".ma-err", dlg); err.textContent = "";
          Promise.all([FlyPhoto.shrink(file), FlyPhoto.takenOn(file)]).then(function (r) { shot = r[0]; if (r[1] && !dated) f.date.value = r[1]; drawShot(); }).catch(function (e) { err.textContent = e.message; });
        });
      };
      f.onsubmit = function (ev) {
        ev.preventDefault(); var err = $(".ma-err", dlg), go = $('[type="submit"]', f); err.textContent = ""; go.disabled = true; go.textContent = "Saving…";
        call("/api/master", "POST", { op: "add", species: f.species.value, inches: f.inches.value, date: f.date.value, water: f.water.value, photo: shot ? shot.split(",")[1] : undefined })
          .then(function (j) { flyTrack("catch_logged", { species: f.species.value, origin: "master_angler", photo: shot ? "yes" : "no" }); dlg.close(); show(j); }).catch(function (e) { err.textContent = e.message; }).then(function () { go.disabled = false; go.textContent = "Save"; });
      };
    }
    var fm = $("form", dlg); fm.reset(); shot = null; dated = false; drawShot(); fm.species.value = sp || ""; fm.date.value = fm.date.max = today(); $(".ma-err", dlg).textContent = ""; tell(); dlg.showModal();
  }
  function drawShot() {
    var b = $(".ma-pic", dlg); b.textContent = ""; b.classList.toggle("has", !!shot);
    if (!shot) { b.appendChild(el("span", "Add a photo")); b.appendChild(el("small", "On the ruler if you're applying")); b.removeAttribute("aria-label"); return; }
    var im = el("img"); im.src = shot; im.alt = "Your photo"; b.appendChild(im); b.setAttribute("aria-label", "Change the photo");
  }
  function tell() { var k = $("form", dlg).species.value; $("#ma-min").textContent = k ? "Has to be " + min(k) + " inches or longer." : ""; }
  document.addEventListener("click", function (ev) { var t = ev.target.closest && ev.target.closest("[data-log],[data-hits]"); if (t) { if (t.hasAttribute("data-hits")) pickHits(); else open(t.getAttribute("data-log")); } });

  function start() {
    mem = A.get(); state = null;
    if (!mem) return signedOut();
    return load().then(function () {
      // Picked before signing in: added to whatever that account already had.
      if (wanted) { var w = wanted; wanted = null; return saveHits(w.concat(state.hits.filter(function (k) { return w.indexOf(k) < 0; }))).catch(function (e) { var x = hd && $(".ma-err", hd); if (x) x.textContent = e.message; else window.alert(e.message); }); }
    }).then(function () { if (pending) { var p = pending; pending = null; open(p); } })
      .catch(function (e) { if (mem) { var box = $("#ma-me"); box.textContent = ""; box.appendChild(el("p", e.message)); } });
  }
  A.on(start); A.ready.then(start);
})();

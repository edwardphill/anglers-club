// The buyer's side of a private trip site (/trip-site/order): pay, answer a short form, try it, send it to the group.
// What an order may do next is decided by the server (lib/trip-orders.js). Everything goes in as text.
(function () {
  "use strict";
  var box = document.getElementById("ro"), A = window.FlyAuth, MAIL = document.currentScript.dataset.mail, data = null, turn = 0, editing = false;
  var KEY = "tv-trip", here = new URLSearchParams(location.search), draft = {};
  try { draft = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
  function keep(k, v) { draft[k] = v; try { localStorage.setItem(KEY, JSON.stringify(draft)); } catch (e) {} }
  function forget() { draft = {}; try { localStorage.removeItem(KEY); } catch (e) {} }
  function el(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function link(text, href, cls) { var a = el("a", text, cls); a.href = href; if (/^https:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; } return a; }
  function button(text, cls, fn) { var b = el("button", text, cls); b.type = "button"; if (fn) b.onclick = function () { fn(b); }; return b; }
  function err() { var e = el("p", "", "er"); e.setAttribute("role", "alert"); return e; }
  function mail(subject) { return "mailto:" + MAIL + "?subject=" + encodeURIComponent(subject); }
  function name(o) { return o.details.name || o.region; }

  function api(body) {
    var me = A.get(), h = me ? { Authorization: "Bearer " + me.token } : {}; if (body) h["Content-Type"] = "application/json";
    return fetch("/api/trips", { method: body ? "POST" : "GET", headers: h, body: body ? JSON.stringify(body) : undefined })
      .catch(function () { throw new Error("The connection dropped. Try again."); })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || "Something went wrong. Try again."); return j; }); });
  }
  // Sends one change, with the button held while it goes, then draws the order as it now stands.
  function send(b, e, body, ev) {
    b.disabled = true; e.textContent = "";
    return api(body).then(function (j) { if (ev) flyTrack(ev); data.orders = j.orders; editing = false; draw(); window.scrollTo(0, 0); }).catch(function (x) { b.disabled = false; e.textContent = x.message; });
  }
  function field(label, hint, input) { var l = el("label", label, "f"); if (hint) l.appendChild(el("small", hint)); l.appendChild(input); return l; }
  function text(k, value, max, tag) { var i = el(tag || "input"); i.value = value || ""; i.maxLength = max; if (k) i.oninput = function () { keep(k, i.value); }; return i; }
  function choice(label, k, opts, now) {
    var f = el("fieldset"); f.appendChild(el("legend", label));
    opts.forEach(function (o) { var l = el("label", null, "o"), i = el("input"); i.type = "radio"; i.name = k; i.value = o[0]; i.checked = o[0] === now; i.onchange = function () { keep(k, o[0]); if (f.onpick) f.onpick(o[0]); }; f.appendChild(add(l, i, el("span", o[1]))); });
    f.value = function () { var c = f.querySelector(":checked"); return c ? c.value : ""; };
    return f;
  }
  function pairs(o) { return Object.keys(o).map(function (k) { return [k, o[k]]; }); }
  function day(s) { return new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" }); }
  function dates(o) { return day(o.starts) + (o.ends > o.starts ? " to " + day(o.ends) : ""); }
  // First and last day, side by side. The last follows the first until it's picked.
  function when(starts, ends) {
    var w = el("div", null, "two"), a = el("input"), b = el("input"); a.type = b.type = "date"; a.value = starts || ""; b.value = ends || "";
    a.oninput = function () { keep("starts", a.value); b.min = a.value; if (a.value && (!b.value || b.value < a.value)) { b.value = a.value; keep("ends", b.value); } }; b.oninput = function () { keep("ends", b.value); };
    add(w, field("First day", null, a), field("Last day", null, b)); w.starts = a; w.ends = b; return w;
  }

  // Before paying: where, when, the price.
  function shop() {
    var form = el("form"), region = text("region", draft.region, 120), w = when(draft.starts, draft.ends), e = err(), pay = el("button", "Pay " + data.price, "cta"), price = el("p", data.price, "price"); pay.type = "submit";
    price.appendChild(el("small", "one payment")); region.placeholder = "The upper Delaware"; region.autocomplete = "off";
    form.onsubmit = function (ev) {
      ev.preventDefault(); e.textContent = "";
      if (region.value.trim().length < 2) { e.textContent = "Type the river or area you're fishing."; region.focus(); return; }
      if (!w.starts.value) { e.textContent = "Pick the day your trip starts."; w.starts.focus(); return; }
      A.ask("Sign in with Google so you can get back to your order from any device.", true).then(function (ok) {
        if (!ok) return; pay.disabled = true;
        return api({ op: "start", region: region.value, starts: w.starts.value, ends: w.ends.value }).then(function (j) { flyTrack("trip_order_start"); location.href = j.url; });
      }).catch(function (x) { pay.disabled = false; e.textContent = x.message; });
    };
    add(form, field("Where are you fishing?", "A river, a county or a park. Trout water anywhere in the United States.", region), w, price, e, add(el("div", null, "go"), pay));
    var ol = el("ol", null, "plain");
    ["You pay on Stripe's page.", "You name your rivers and the trip, and pick a look.", "We build it and check the seasons and rules.", "You try it and can send back one round of changes.", "You text your group the address and the trip code."].forEach(function (t) { ol.appendChild(el("li", t)); });
    add(box, data.trial ? el("p", "Trial run. Only you can see this, and no money moves. The price isn't final.", "trial") : null, form, el("h2", "How it goes"), ol,
      el("p", "Only people with the trip code can open it. It stays up for " + data.months + " months after your trip, and there's nothing else to pay."),
      add(el("p"), document.createTextNode("Questions first? "), link("Email us", mail("A trip site")), document.createTextNode(".")));
  }
  function closed() {
    add(box, el("p", "Ordering isn't open yet. Write to us with where you're going and when, and we'll go over it.", "lede"), add(el("p"), link("Email us", mail("A trip site") + "&body=" + encodeURIComponent("Where we're fishing:\n\nThe dates:\n\nHow many of us:\n"), "cta")));
  }
  function standIn(id) {
    var e = err(), b = button("Pretend to pay", "cta", function () { send(b, e, { op: "pretend-pay", id: id }).then(function () { if (!e.textContent) history.replaceState(null, "", "/trip-site/order?o=" + id); }); });
    add(box, el("p", "Trial run. This stands in for Stripe's page. There's no card and no money moves.", "trial"), e, add(el("div", null, "row"), b, link("Back without paying", "/trip-site/order", "cta ghost")));
  }

  function track(o) {
    var at = { paid: 1, queued: 2, building: 2, changes: 2, review: 3, live: 5 }[o.status], ol = el("ol", null, "tr");
    ["Paid", "Your answers", "We build it", "You try it", "Send it out"].forEach(function (t, i) { var li = el("li", t, i < at ? "was" : i === at ? "now" : ""); if (i === at) li.setAttribute("aria-current", "step"); ol.appendChild(li); });
    return ol;
  }
  // Where and when were asked before paying, so they show here only when someone comes back to change an answer.
  function questions(o) {
    var again = o.status === "queued", d = o.details, form = el("form"), e = err(), b = el("button", "Send my answers", "cta"); b.type = "submit";
    var region = text("", o.region, 120), w = when(o.starts, o.ends), rivers = text("rivers", d.rivers ? d.rivers.join("\n") : draft.rivers, 2000, "textarea"), nm = text("name", d.name || draft.name, 60), notes = text("notes", d.notes || draft.notes, 1500, "textarea");
    var look = choice("The look", "look", pairs(data.looks), d.look || draft.look || "pick");
    form.onsubmit = function (ev) {
      ev.preventDefault();
      if (!rivers.value.trim()) { e.textContent = "Name at least one river, creek or lake."; rivers.focus(); return; }
      send(b, e, { op: "details", id: o.id, region: region.value, starts: w.starts.value, ends: w.ends.value, rivers: rivers.value, name: nm.value, look: look.value(), notes: notes.value }, "trip_order_details").then(function () { if (!e.textContent) forget(); });
    };
    return add(form, field("Rivers, creeks and lakes", "One on each line, up to 6.", rivers), field("A name for the trip", "Leave it blank and we'll suggest one.", nm), look, field("Anything else", "Optional. A link to your Google Doc, whose birthday it is, a joke for the top of the page.", notes), again ? field("Where", null, region) : null, again ? w : null, e, add(el("div", null, "go"), b));
  }
  function answers(o) {
    var d = o.details, dl = el("dl");
    [["Where", o.region], ["When", dates(o)], ["Water", (d.rivers || []).join(", ")], ["Name", d.name || "We'll suggest one"], ["Look", data.looks[d.look]], ["Notes", d.notes]].forEach(function (r) { if (r[1]) add(dl, el("dt", r[0]), el("dd", r[1])); });
    return dl;
  }
  function review(o) {
    var e = err(), ok = button("It's good", "cta", function () { send(ok, e, { op: "approve", id: o.id }, "trip_order_approve"); });
    add(box, el("h2", "Your site is ready to try"), el("p", "Open it on your phone and check your rivers."), add(el("div", null, "row"), link("Open your site", o.site, "cta")), code(o), el("h2", "How is it?"), add(el("div", null, "row"), ok), e);
    if (o.changes) { add(box, add(el("p"), document.createTextNode("Your changes are in. If we missed one, "), link("email us", mail("Trip site: " + name(o))), document.createTextNode("."))); return; }
    var form = el("form"), t = text("", "", 3000, "textarea"), e2 = err(), b = el("button", "Send my changes", "cta ghost"); b.type = "submit";
    form.onsubmit = function (ev) { ev.preventDefault(); if (t.value.trim().length < 3) { e2.textContent = "Say what you'd like changed."; t.focus(); return; } send(b, e2, { op: "changes", id: o.id, text: t.value }, "trip_order_changes"); };
    add(box, add(form, field("Or send back changes", "You have one round, so put everything in it.", t), e2, add(el("div", null, "go"), b)));
  }
  function code(o) { return add(el("p"), document.createTextNode("Trip code: "), el("b", o.code)); }
  // The phone's own share sheet where there is one, else the clipboard.
  function group(o) {
    var words = (o.details.name || "Our trip") + ": " + o.site + "\nTrip code: " + o.code, b = button(navigator.share ? "Send it to the group" : "Copy it for the group", "cta", function () {
      if (navigator.share) return navigator.share({ text: words }).catch(function () {});
      navigator.clipboard.writeText(words).then(function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy it for the group"; }, 2000); }, function () { window.prompt("Copy this:", words); });
    });
    add(box, el("h2", "Send it to your group"), el("p", "Anyone with the address and the trip code can open it."), code(o), add(el("div", null, "row"), b, link("Open your site", o.site, "cta ghost")), el("p", "It stays up until " + day(o.until) + "."),
      add(el("p"), document.createTextNode("Something wrong? "), link("Email us", mail("Trip site: " + name(o))), document.createTextNode(".")));
  }
  function order(o) {
    if (o.trial) add(box, el("p", "Trial run. No money moved.", "trial"));
    if (o.status === "canceled") { add(box, el("h2", "This trip site is stopped"), add(el("p"), document.createTextNode("Questions about it? "), link("Email us", mail("Trip site: " + name(o))), document.createTextNode("."))); return; }
    add(box, track(o));
    if (o.status === "paid" || (o.status === "queued" && editing)) add(box, el("h2", o.status === "paid" ? "Paid. Now tell us about it" : "Change your answers"), questions(o));
    else if (o.status === "queued") add(box, el("h2", "We have your answers"), el("p", "You can change them until we start."), answers(o), button("Change my answers", "cta ghost", function () { editing = true; draw(); }));
    else if (o.status === "building") add(box, el("h2", "We're building it"), el("p", "We'll email " + (A.get().user.email || "you") + " when there's something to try."), answers(o));
    else if (o.status === "changes") { var c = el("p", o.changes); c.style.whiteSpace = "pre-line"; add(box, el("h2", "We're making your changes"), el("p", "We'll email you when they're in."), c); }
    else if (o.status === "review") review(o);
    else group(o);
  }

  function draw() {
    box.textContent = "";
    var pay = here.get("pay"), id = here.get("o") || here.get("paid") || pay, mine = data.orders, o = mine.find(function (x) { return x.id === id; });
    if (pay && !o) { if (data.open && data.trial) return standIn(pay); }
    if (here.get("paid") && !o) { var again = button("Check again", "cta", function () { load(); }); add(box, el("h2", "Waiting to hear from Stripe"), el("p", A.get() ? "If you've paid, this takes a few seconds." : "Sign in with the same Google account to see your order."), A.get() ? again : button("Sign in with Google", "cta", function () { A.ask("Sign in with the Google account you ordered with.", true); })); return; }
    o = o || (here.get("new") ? null : mine[0]);
    if (o) {
      order(o);
      if (mine.length > 1) { var ul = el("ul", null, "plain"); mine.forEach(function (x) { if (x !== o) ul.appendChild(add(el("li"), link(name(x), "/trip-site/order?o=" + x.id))); }); add(box, el("h2", "Your other orders"), ul); }
      if (data.open && /^(live|canceled)$/.test(o.status)) add(box, add(el("p"), link("Order another trip site", "/trip-site/order?new=1")));
      return;
    }
    if (here.get("unpaid")) add(box, el("p", "Nothing was charged. Your answers are still here."));
    data.open ? shop() : closed();
    if (!A.get()) add(box, add(el("p"), document.createTextNode("Already ordered? "), button("Sign in", "plain-b", function () { A.ask("Sign in with the Google account you ordered with.", true); })));
  }
  function load() {
    var t = ++turn;
    return api().then(function (j) { if (t !== turn) return; data = j; draw(); }).catch(function (x) { if (t !== turn) return; box.textContent = ""; add(box, el("p", x.message), button("Try again", "cta", load)); });
  }
  A.ready.then(function () { load(); A.on(load); });
})();

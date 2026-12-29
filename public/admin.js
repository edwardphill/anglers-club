// The admin page: draws what /api/admin sends (lib/admin.js). Names are typed by visitors, so everything goes in as text.
(function () {
  "use strict";
  var box = document.getElementById("ad"), A = window.FlyAuth, turn = 0;
  function el(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function add(p) { for (var i = 1; i < arguments.length; i++) p.appendChild(arguments[i]); return p; }
  function svg(tag, at) { var n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (var k in at) n.setAttribute(k, at[k]); return n; }
  function num(n) { return n.toLocaleString("en-US"); }
  function day(s, long) { return new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: long ? "short" : undefined, month: "short", day: "numeric" }); }
  function when(ms) { return new Date(ms).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric" }); }
  function signups(d) { return d.google + d.name; }
  function sum(days, f) { return days.reduce(function (t, d) { return t + (f(d) || 0); }, 0); }

  function tile(label, n) { return add(el("div"), el("span", label), el("b", n == null ? "–" : num(n))); }
  function chart(title, days, f, color, one, many) {
    var W = 720, H = 150, step = W / days.length, max = Math.max.apply(null, days.map(function (d) { return f(d) || 0; }).concat(1));
    var fig = el("div", null, "ad-c"), tip = el("p", "", "ad-tip"), s = svg("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none", role: "img", "aria-label": title + " for the last " + days.length + " days. The numbers are in the table below." });
    function say(d) { var n = f(d); tip.textContent = day(d.day, true) + ": " + (n == null ? "not counted yet" : num(n) + " " + (n === 1 ? one : many)); }
    days.forEach(function (d, i) {
      var g = svg("g", {}), n = f(d) || 0, h = n ? Math.max(3, n / max * (H - 4)) : 0;
      g.appendChild(svg("rect", { "class": "hit", x: i * step, y: 0, width: step, height: H }));
      if (h) g.appendChild(svg("rect", { x: i * step + 3, y: H - h, width: step - 6, height: h, fill: color }));
      g.addEventListener("pointerenter", function () { say(d); }); g.addEventListener("click", function () { say(d); });
      s.appendChild(g);
    });
    s.appendChild(svg("line", { x1: 0, x2: W, y1: H, y2: H, stroke: "#B9C7BF", "vector-effect": "non-scaling-stroke" }));
    s.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") say(days[days.length - 1]); });
    say(days[days.length - 1]);
    return add(fig, tip, el("p", "Busiest day: " + num(sum(days, f) ? max : 0), "ad-top"), s, add(el("div", null, "ad-x"), el("span", day(days[0].day)), el("span", "Today")));
  }
  function table(heads, rows, right) {
    var t = el("table"), tr = el("tr"), b = el("tbody");
    heads.forEach(function (h, i) { var c = el("th", h, i >= right ? "r" : ""); c.scope = "col"; tr.appendChild(c); });
    rows.forEach(function (r) { var x = el("tr"); r.forEach(function (c, i) { x.appendChild(el("td", c, i >= right ? "r" : "")); }); b.appendChild(x); });
    var w = el("div", null, "ad-t"); w.tabIndex = 0; w.setAttribute("role", "region"); w.setAttribute("aria-label", heads.join(", "));
    return add(w, add(t, add(el("thead"), tr), b));
  }

  function draw(j) {
    var now = j.days[j.days.length - 1], week = j.days.slice(-7), v = function (d) { return d.visitors; };
    box.textContent = "";
    add(box,
      add(el("div", null, "ad-n"), tile("Visitors today", now.visitors), tile("Signups today", signups(now)), tile("Signups, last 7 days", sum(week, signups)), tile("Signed up in all", j.totals.all)),
      el("h2", "Daily visitors"),
      el("p", j.since ? "Counted since " + day(j.since) + ". Each device counts once a day, and yours is left out while you're signed in." : "Counting starts with the next visitor. Your own visits are left out while you're signed in.", "muted"),
      chart("Daily visitors", j.days, v, "#1D5C63", "visitor", "visitors"),
      el("h2", "Daily signups"),
      el("p", num(j.totals.google) + " with Google and " + num(j.totals.name) + " with just a name so far.", "muted"),
      chart("Daily signups", j.days, signups, "#A8321F", "signup", "signups"));
    var det = el("details", null, "ad-d2");
    add(box, add(det, el("summary", "Show the numbers by day"), table(["Day", "Visitors", "Signups", "Google", "Name only"], j.days.slice().reverse().map(function (d) { return [day(d.day, true), d.visitors == null ? "–" : num(d.visitors), num(signups(d)), num(d.google), num(d.name)]; }), 1)));
    add(box, el("h2", "Everyone who has signed up"));
    if (j.users.length < j.totals.all) add(box, el("p", "The newest " + num(j.users.length) + " of " + num(j.totals.all) + ".", "muted"));
    add(box, j.users.length ? table(["Name", "Email", "Signed up", "Last here"], j.users.map(function (u) { return [u.name || "No name", u.email || "Name only", when(u.at), when(u.seen)]; }), 9) : el("p", "No one yet."));
  }
  function gate(text) {
    box.textContent = ""; var b = el("button", "Sign in with Google", "cta"); b.type = "button"; b.style.cssText = "border:0;cursor:pointer;min-height:44px";
    b.onclick = function () { A.ask("Sign in with the Google account that runs the site.", true); };
    add(box, el("p", text), b);
  }
  function load() {
    var me = A.get(), t = ++turn;
    if (!me) return gate("Sign in to see this page.");
    fetch("/api/admin", { headers: { Authorization: "Bearer " + me.token } }).then(function (r) {
      return r.json().then(function (j) {
        if (t !== turn) return;
        if (r.ok) return draw(j);
        if (r.status === 401 || (r.status === 403 && !(me.user && me.user.google))) return gate(j.error);
        box.textContent = ""; box.appendChild(el("p", j.error));
      });
    }).catch(function () { if (t === turn) { box.textContent = ""; box.appendChild(el("p", "The page didn't load. Refresh to try again.")); } });
  }
  A.ready.then(function () { load(); A.on(load); });
})();

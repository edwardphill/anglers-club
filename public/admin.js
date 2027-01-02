// The admin page: draws what /api/admin sends (lib/admin.js). Names are typed by visitors, so everything goes in as text.
(function () {
  "use strict";
  var box = document.getElementById("ad"), A = window.FlyAuth, turn = 0, today = "", span = "month";
  var BLUE = "#166EE1", PURPLE = "#7C37EF", GREEN = "#048A0E", TEAL = "#0D7F78", GRAY = "#8E95A3", HEAT = PURPLE, TOP = 6;
  function el(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function add(p) { for (var i = 1; i < arguments.length; i++) p.appendChild(arguments[i]); return p; }
  function svg(tag, at) { var n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (var k in at) n.setAttribute(k, at[k]); return n; }
  function num(n) { return n.toLocaleString("en-US"); }
  function day(s) { return new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" }); }
  function when(ms) { return new Date(ms).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric" }); }
  function joined(ms) { return new Date(ms).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function signups(d) { return d.google + d.name; }
  function sum(days, f) { return days.reduce(function (t, d) { return t + (f(d) || 0); }, 0); }

  function tile(label, n, note) { return add(el("div"), el("span", label), el("b", n == null ? "–" : num(n)), el("small", note || "")); }
  // A section with a heading that folds it away. Which ones are folded is remembered on this device.
  var folded = [];
  try { folded = [].concat(JSON.parse(localStorage.getItem("tv-admin-folded") || "[]")); } catch (e) {}
  function section(key, title) {
    var d = el("details", null, "ad-s"); d.id = "ad-" + key; d.open = folded.indexOf(key) < 0;
    d.addEventListener("toggle", function () {
      if (!d.isConnected) return;   // an old one, swapped out while its event was on the way
      folded = folded.filter(function (k) { return k !== key; }); if (!d.open) folded.push(key);
      try { localStorage.setItem("tv-admin-folded", JSON.stringify(folded)); } catch (e) {}
      foldAll();
    });
    add(d, add(el("summary"), el("h2", title)));
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) d.appendChild(arguments[i]);
    return d;
  }
  var all = el("button", "", "ad-all"); all.type = "button";
  function sections() { return [].slice.call(box.querySelectorAll(".ad-s")); }
  function anyOpen() { return sections().some(function (d) { return d.open; }); }
  function foldAll() { all.textContent = anyOpen() ? "Fold all" : "Open all"; }
  all.onclick = function () { var to = !anyOpen(); sections().forEach(function (d) { d.open = to; }); foldAll(); };
  // The list of sections: down the side on a computer, a row that stays at the top and swipes on a phone. Pressing one opens it if it's folded.
  var NEW = 5;   // signups shown in the Overview
  var JUMPS = [["days", "Overview"], ["ai", "AI assistants"], ["actions", "What people did"], ["google", "Google searches"], ["errors", "Errors"], ["places", "Where visitors are"], ["pages", "Top pages"], ["posts", "What people added"], ["ideas", "What people want built"], ["people", "Everyone"]];
  var side = el("nav", null, "ad-side"), links = {}, went = "", at = "", due = false;
  side.setAttribute("aria-label", "Sections of this page");
  JUMPS.forEach(function (o) {
    var a = links[o[0]] = el("a", o[1]); a.href = "#ad-" + o[0];
    a.onclick = function (e) {
      var d = document.getElementById("ad-" + o[0]); if (!d) return;
      e.preventDefault(); d.open = true; went = o[0]; d.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); d.firstChild.focus({ preventScroll: true }); mark();
    };
    side.appendChild(a);
  });
  side.appendChild(all);
  function jumps() { JUMPS.forEach(function (o) { links[o[0]].hidden = !document.getElementById("ad-" + o[0]); }); }
  // Marks the section being read, or the one just pressed: the last few are too near the end to reach the top.
  function mark() {
    due = false; var now = went;
    if (!now) sections().forEach(function (d) { if (!now || d.getBoundingClientRect().top < 140) now = d.id.slice(3); });
    if (now === at || !links[now]) return;
    if (links[at]) links[at].removeAttribute("aria-current");
    at = now; var a = links[at]; a.setAttribute("aria-current", "true");
    if (side.scrollWidth > side.clientWidth) side.scrollTo({ left: a.offsetLeft - 60, behavior: "smooth" });
  }
  window.addEventListener("scroll", function () { if (!due && side.isConnected) { due = true; requestAnimationFrame(mark); } }, { passive: true });
  ["wheel", "touchmove", "keydown"].forEach(function (k) { window.addEventListener(k, function () { went = ""; }, { passive: true }); });

  // Lines with the space under them shaded, one point for each day. parts: [color, number of a day, what it's called], stacked
  // from the bottom; say(day) is the line of text above. Days with no number (not counted yet) leave a gap.
  // The scale runs from 0 to a round number with a line halfway. Days are picked anywhere on the chart, by tapping or sliding
  // sideways (sliding up or down still scrolls the page), or one at a time with the two arrows.
  function even(n) { var m = Math.pow(10, Math.floor(Math.log10(Math.max(1, n)))); return [1, 2, 3, 4, 5, 6, 8, 10].map(function (k) { return k * m; }).filter(function (k) { return k >= n; })[0]; }
  function chart(title, days, parts, say) {
    var has = function (d) { return parts[0][1](d) != null; }, from = days.findIndex(has);
    if (from > 0) days = days.slice(Math.max(0, Math.min(from, days.length - 7)));   // no room spent on days before counting began, but never less than a week
    var W = 720, H = 100, step = W / Math.max(1, days.length - 1);
    var upTo = function (d, k) { return parts.slice(0, k).reduce(function (t, p) { return t + (p[1](d) || 0); }, 0); }, top = Math.max.apply(null, days.map(function (d) { return upTo(d, parts.length); })), max = 2 * even(top / 2);
    var end = days.filter(has).pop();   // the newest day with a number
    var fig = add(el("div", null, "ad-c"), el("h3", title)), tip = el("p", "", "ad-tip"), s = svg("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none", role: "img", "aria-label": title + ", " + days.length + " days. Busiest day: " + num(top) + "." + (end ? " Latest: " + say(end) + "." : "") });
    function at(i, k) { return (i * step).toFixed(1) + " " + (H - upTo(days[i], k) / max * H).toFixed(1); }
    function line(d, color, width) { return svg("path", { d: d, fill: "none", stroke: color, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke" }); }
    [0, H / 2].forEach(function (y) { s.appendChild(line("M0 " + y + "H" + W, "#ECEEF2", 1)); });
    var runs = [], run = null;
    days.forEach(function (d, i) { if (!has(d)) run = null; else if (run) run.push(i); else runs.push(run = [i]); });
    parts.forEach(function (p, k) {
      runs.forEach(function (r) {
        var over = r.map(function (i) { return at(i, k + 1); }), under = r.slice().reverse().map(function (i) { return at(i, k); });
        s.appendChild(svg("path", { d: "M" + over.concat(under).join("L") + "Z", fill: p[0], "fill-opacity": .1 }));
        s.appendChild(line("M" + over.join("L") + (r.length === 1 ? "h0" : ""), p[0], r.length === 1 ? 7 : 1.5));   // a day on its own is a dot
      });
    });
    s.appendChild(line("M0 " + H + "H" + W, "#C9CED8", 1));
    var mark = svg("g", {}); s.appendChild(mark);
    var last = end ? days.indexOf(end) : days.length - 1, picked = last, shown = -1;
    function arrow(label, by) {
      var b = el("button", null, "ad-step" + (by > 0 ? " next" : "")); b.type = "button"; b.setAttribute("aria-label", title + ": " + label);
      b.addEventListener("click", function () { pick(picked + by); });
      return b;
    }
    var prev = arrow("day before", -1), next = arrow("day after", 1);
    function show(i) {
      if (i === shown) return;
      shown = i; var d = days[i], x = (i * step).toFixed(1);
      tip.textContent = day(d.day) + ": " + (has(d) ? say(d) : "not counted yet"); mark.textContent = "";
      mark.appendChild(line("M" + x + " 0V" + H, "#9AA1AF", 1));
      if (has(d)) parts.forEach(function (p, k) { mark.appendChild(line("M" + at(i, k + 1) + "h0", "#fff", 11)); mark.appendChild(line("M" + at(i, k + 1) + "h0", p[0], 7)); });
    }
    function pick(i) {
      picked = Math.max(0, Math.min(days.length - 1, i)); show(picked);
      prev.setAttribute("aria-disabled", String(picked === 0)); next.setAttribute("aria-disabled", String(picked === days.length - 1));
    }
    pick(last);
    if (parts.length > 1) { var key = el("p", null, "ad-key"); parts.forEach(function (p) { var i = el("i"); i.style.background = p[0]; add(key, add(el("span"), i, document.createTextNode(p[2]))); }); add(fig, key); }
    var plot = add(el("div", null, "ad-plot"), s), mid = days[Math.floor((days.length - 1) / 2)];
    [max, max / 2, 0].forEach(function (n, i) { var y = el("span", num(n)); y.style.top = i * 50 + "%"; plot.appendChild(y); });
    var axis = add(el("div", null, "ad-x"), el("span", day(days[0].day)), el("span", day(mid.day)), el("span", days[days.length - 1].day === today ? "Today" : day(days[days.length - 1].day)));
    var touch = add(el("div", null, "ad-touch"), plot, axis);   // the numbers and dates around the lines can be touched too
    function near(e) { var r = s.getBoundingClientRect(); return Math.max(0, Math.min(days.length - 1, Math.round((e.clientX - r.left) / r.width * (days.length - 1)))); }
    var x0 = 0, y0 = 0;
    touch.addEventListener("pointerdown", function (e) { x0 = e.clientX; y0 = e.clientY; });
    touch.addEventListener("click", function (e) { pick(near(e)); });
    touch.addEventListener("pointermove", function (e) { if (e.pointerType === "mouse") show(near(e)); else if (Math.abs(e.clientX - x0) > Math.abs(e.clientY - y0)) pick(near(e)); });
    touch.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") show(picked); });
    tip.setAttribute("aria-live", "polite");
    return add(fig, add(el("div", null, "ad-read"), tip, prev, next), touch);
  }
  function count(f, one, many) { return function (d) { var n = f(d); return num(n) + " " + (n === 1 ? one : many); }; }
  // Bars, longest first, each with its name and number on it. rows: { name (text or a node), small, n }. The first few show; the rest fold away.
  function bars(title, rows, color, none, note) {
    var w = el("div", null, "ad-b"), max = Math.max.apply(null, rows.map(function (r) { return r.n; }).concat(1));
    function list(part) {
      var ol = el("ol");
      part.forEach(function (r) {
        var name = add(el("div"), r.name && r.name.nodeType ? r.name : el("span", r.name)), bar = el("div", null, "ad-bar" + (r.n ? "" : " ad-zero"));
        if (r.small) add(name, el("small", r.small, r.small.length > 34 ? "ad-long" : ""));
        bar.style.cssText = "width:" + r.n / max * 100 + "%;background:" + color;
        add(ol, add(el("li"), bar, add(el("div", null, "ad-r"), name, el("b", num(r.n)))));
      });
      return ol;
    }
    add(w, el("h3", title));
    if (note && rows.length) add(w, el("p", note, "muted ad-note"));
    if (!rows.length) return add(w, el("p", none || "Nothing yet.", "muted"));
    add(w, list(rows.slice(0, TOP)));
    if (rows.length > TOP) add(w, add(el("details", null, "ad-d2"), el("summary", "Show " + (rows.length - TOP) + " more"), list(rows.slice(TOP))));
    return w;
  }
  // The visitor maps: one hue, darker for more. A few busy places would leave the rest looking empty, so shade goes by the square root.
  var PALE = [237, 229, 253], DEEP = [124, 55, 239];
  function heat(t) { return "rgb(" + PALE.map(function (c, i) { return Math.round(c + (DEEP[i] - c) * t); }) + ")"; }
  function people(n) { return num(n) + (n === 1 ? " visitor" : " visitors"); }
  function scale(max) {
    var bar = el("i"); bar.style.background = "linear-gradient(90deg," + heat(0) + "," + heat(.5) + "," + heat(1) + ")";
    return add(el("div", null, "ad-scale"), el("span", "1"), bar, el("span", num(max) + (max === 1 ? " visitor" : " visitors")));
  }
  // Every state shaded by its visitors with the number on it. The small ones in the Northeast have theirs out at sea.
  var SEA = ["VT", "NH", "MA", "RI", "CT", "NJ", "DE", "MD", "DC"];
  function usMap(rows, all, wide) {
    var w = el("div", null, "ad-b ad-m"), tip = el("p", "", "ad-tip"), by = {}, max = 1, sum = 0, last = null;
    rows.forEach(function (r) { if (window.STATE_MAP[r.code]) { by[r.code] = r; max = Math.max(max, r.n); sum += r.n; } });
    var s = svg("svg", { "class": "us", viewBox: "20 0 1010 610", role: "img", "aria-label": "Map of the United States, each state shaded by its visitors. The list below has the same numbers." });
    function shade(n) { return max === 1 ? 1 : Math.sqrt((n - 1) / (max - 1)); }
    function put(text, x, y, fill) { var t = svg("text", { x: x, y: y, "font-size": size, fill: fill }); t.textContent = text; labels.appendChild(t); }
    var labels = svg("g", {}), row = 0, size = Math.max(28, Math.min(36, 11 * 1010 / wide));   // 11 px on a phone
    Object.keys(window.STATE_MAP).forEach(function (code) {
      var m = window.STATE_MAP[code], r = by[code], p = svg("path", { d: m[0], fill: r ? heat(shade(r.n)) : "#fff" });
      function show() { if (last) last.setAttribute("class", ""); last = p; p.setAttribute("class", "on"); s.insertBefore(p, labels); tip.textContent = (r ? r.name + ": " + people(r.n) : "No visitors from there") + "."; }
      p.addEventListener("pointerenter", show); p.addEventListener("click", show); s.appendChild(p);
      if (r && SEA.indexOf(code) < 0) put(num(r.n), m[1], m[2] + size * .36, shade(r.n) > .7 ? "#fff" : "#1D1F25");
    });
    s.appendChild(labels);
    SEA.forEach(function (code) { if (by[code]) put(code + " " + num(by[code].n), 970, 250 + (size + 4) * row++, "#1D1F25"); });
    var top = rows.filter(function (r) { return by[r.code]; })[0];
    tip.textContent = top ? "Most from " + top.name + ": " + people(top.n) + ". Tap a state for its number." : "Nobody from the US in these days.";
    add(w, el("h3", "Across the country"), tip, s); if (top) add(w, scale(max));
    if (all > sum) add(w, el("p", people(all - sum) + " from other countries or a state we couldn't tell. The list below has them.", "muted ad-top"));
    return w;
  }
  // Where a place lands in the 975 x 610 drawing of the country (Albers, as us-atlas draws it: parallels 29.5 and 45.5, centered on 96.6 W, 38.7 N).
  function albers(lon, lat) {
    var R = Math.PI / 180, a = Math.sin(29.5 * R), n = (a + Math.sin(45.5 * R)) / 2, c = 1 + a * (2 * n - a);
    function raw(x, y) { var r = Math.sqrt(c - 2 * n * Math.sin(y * R)) / n, t = n * (x + 96) * R; return [r * Math.sin(t), -r * Math.cos(t)]; }
    var p = raw(lon, lat), o = raw(-96.6, 38.7); return [487.5 + 1300 * (p[0] - o[0]), 305 - 1300 * (p[1] - o[1])];
  }
  // That drawing brought in on the Southeast and turned level: the box is AREA in lib/visitor-map.js, a little rounded off.
  function southeast(W) {
    var H = Math.round(W * .74), l = albers(-90.3, 35.3), r = albers(-78.3, 35.3), m = albers(-84.3, 35.3), turn = -Math.atan2(r[1] - l[1], r[0] - l[0]), k = W / Math.hypot(r[0] - l[0], r[1] - l[1]), cos = Math.cos(turn) * k, sin = Math.sin(turn) * k;
    var x = W / 2 - cos * m[0] + sin * m[1], y = H / 2 - sin * m[0] - cos * m[1];
    return { W: W, H: H, fit: "matrix(" + [cos, sin, -sin, cos, x, y].map(function (v) { return v.toFixed(5); }).join(" ") + ")",
      at: function (lon, lat) { var p = albers(lon, lat); return [cos * p[0] - sin * p[1] + x, sin * p[0] + cos * p[1] + y]; } };
  }
  // The Southeast, each town glowing by its visitors. Towns too close for a number each share one.
  function townMap(rows, all, wide) {
    var w = el("div", null, "ad-b ad-m"), tip = el("p", "", "ad-tip"), max = 1, sum = 0;
    var f = southeast(wide), pins = [], groups = [];
    rows.forEach(function (r) { if (r.at) { var p = f.at(r.at[1], r.at[0]); pins.push({ r: r, x: p[0], y: p[1] }); max = Math.max(max, r.n); sum += r.n; } });
    var s = svg("svg", { "class": "se", viewBox: "0 0 " + f.W + " " + f.H, role: "img", "aria-label": "Map of the Southeast, glowing where visitors are. The list of towns below has the same numbers." }), land = svg("g", { transform: f.fit });
    Object.keys(window.STATE_MAP).forEach(function (k) { land.appendChild(svg("path", { "class": "st", d: window.STATE_MAP[k][0] })); });
    land.appendChild(svg("path", { "class": "co", d: window.COUNTY_LINES }));
    ["TN", "NC", "GA"].forEach(function (k) { land.appendChild(svg("path", { "class": "ours", d: window.STATE_MAP[k][0] })); });
    var defs = svg("defs", {}), glow = svg("g", {}), over = svg("g", {});
    var d = svg("radialGradient", { id: "ad-glow" }); [[0, .7, heat(1)], [.35, .42, heat(.95)], [.7, .14, heat(.9)], [1, 0, heat(.9)]].forEach(function (c) { d.appendChild(svg("stop", { offset: c[0], "stop-color": c[2], "stop-opacity": c[1] })); }); defs.appendChild(d);
    pins.forEach(function (p) {   // busiest first, so a group is named for its biggest town
      var t = Math.sqrt(p.r.n / max); glow.appendChild(svg("circle", { cx: p.x, cy: p.y, r: 11 + 27 * t, fill: "url(#ad-glow)", opacity: .4 + .6 * t }));
      var g = groups.filter(function (g) { return Math.abs(g.x - p.x) < 30 && Math.abs(g.y - p.y) < 20; })[0];
      if (g) { g.n += p.r.n; g.towns.push(p.r); } else groups.push({ x: p.x, y: p.y, n: p.r.n, towns: [p.r] });
    });
    var taken = groups.map(function (g) { var half = num(g.n).length * 4.5 + 2; return [g.x - half, g.y - 8, g.x + half, g.y + 8]; }), named = 0;
    function put(text, x, y, size, cls) { var t = svg("text", { x: x, y: y, "font-size": size, "class": cls || "" }); t.textContent = text; over.appendChild(t); }
    groups.sort(function (a, b) { return b.n - a.n; }).forEach(function (g) {
      put(num(g.n), g.x, g.y + 5, 14);
      var name = g.towns[0].name.split(",")[0], half = name.length * 3.05 + 2;
      // Its name goes under the number, or over it, or a little to one side, wherever nothing is in the way.
      [[0, 20], [0, -11], [14, 20], [-14, 20], [14, -11], [-14, -11], [26, 20], [-26, 20]].some(function (o) {
        var x = g.x + o[0], y = g.y + o[1], b = [x - half, y - 9, x + half, y + 2];
        if (named > 7 || b[0] < 0 || b[2] > f.W || b[1] < 0 || b[3] > f.H || taken.some(function (t) { return b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]; })) return false;
        taken.push(b); named++; put(name, x, y, 11.5, "nm"); return true;
      });
      var hit = svg("circle", { "class": "hit", cx: g.x, cy: g.y, r: 20 });
      function show() { tip.textContent = g.towns.slice(0, 3).map(function (r) { return r.name + ": " + num(r.n); }).join("; ") + (g.towns.length > 3 ? "; and " + (g.towns.length - 3) + " more" : "") + "."; }
      hit.addEventListener("pointerenter", show); hit.addEventListener("click", show); over.appendChild(hit);
    });
    add(s, defs, land, glow, over);
    tip.textContent = groups.length ? "Most from " + groups[0].towns[0].name + ". Tap a number for its towns." : "Nobody from around here in these days.";
    add(w, el("h3", "Around here"), tip, s); if (pins.length) add(w, scale(max));
    if (all > sum) add(w, el("p", people(all - sum) + " from farther off, or a town the map doesn't know.", "muted ad-top"));
    return w;
  }
  function page(p) {
    if (p.path.indexOf("/club/") === 0) return p.name;   // a club's own address is never kept
    var a = el("a", p.name); a.href = p.path; a.title = p.path; return a;
  }
  // The button that leaves out whoever is on the connection this page was opened over.
  function home(j) {
    var h = j.home, w = el("div", null, "ad-h"), b = el("button", !h ? "Don't count my home internet" : h.here ? "Count it again" : "Use this connection instead", "cta ghost"), err = el("p", "", "si-err");
    b.type = "button"; err.setAttribute("role", "status");
    b.onclick = function () {
      b.disabled = true; err.textContent = "";
      fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + A.get().token }, body: JSON.stringify({ op: h && h.here ? "home-off" : "home" }) })
        .then(function (r) { return r.json().then(function (o) { if (!r.ok) throw new Error(o.error); j.home = o.home; w.replaceWith(home(j)); }); })
        .catch(function (e) { b.disabled = false; err.textContent = (e && e.message) || "That didn't save. Try again."; });
    };
    return add(w, el("p", !h ? "Tap this while you're on your home Wi-Fi. Nobody on it will be counted, signed in or not." : h.here ? "You're on your home internet. Nobody on it is counted." : "Your home internet isn't counted, but you're not on it now. If you are at home, its address has changed, so save it again."), b, err);
  }
  // Google Search Console: what people searched for, the pages Google sent them to and their countries. Google's own window
  // gives this browser a pass for an hour; the server uses it once and keeps only the numbers.
  var pass = "", passUntil = 0, gsi;
  function google() {
    return gsi = gsi || new Promise(function (ok, no) {
      if (window.google && window.google.accounts && window.google.accounts.oauth2) return ok();
      var s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
      s.onload = function () { ok(); }; s.onerror = function () { gsi = null; s.remove(); no(new Error("Google didn't load. Check your connection and try again.")); };
      document.head.appendChild(s);
    });
  }
  function allow(s) {
    if (pass && Date.now() < passUntil) return Promise.resolve();
    return google().then(function () {
      return new Promise(function (ok, no) {
        window.google.accounts.oauth2.initTokenClient({ client_id: s.client, scope: s.scope, prompt: "",
          callback: function (r) {
            if (!r || !r.access_token) return no(new Error("Google didn't give permission. Press the button again."));
            if (String(r.scope || "").split(" ").indexOf(s.scope) < 0) return no(new Error("The box for Search Console wasn't ticked in Google's window. Press the button again and tick it."));
            pass = r.access_token; passUntil = Date.now() + (Number(r.expires_in) - 120) * 1000; ok();
          },
          error_callback: function (e) { no(new Error(e && e.type === "popup_failed_to_open" ? "Your browser blocked Google's window. Allow pop-ups for this site and press the button again." : "Google's window closed before you finished. Press the button again.")); }
        }).requestAccessToken();
      });
    });
  }
  function searches(s) {
    var j = s.last, w = section("google", "Google searches"), note = el("p", "", "si-err"), b = el("button", j ? "Get the latest" : "Connect Google Search Console", "cta" + (j ? " ghost" : ""));
    function rows(title, list, first) {
      return bars(title, list.slice().sort(function (a, b) { return b.shown - a.shown; }).map(function (r) { return { name: first ? first(r) : r.name, n: r.shown, small: num(r.clicks) + (r.clicks === 1 ? " click" : " clicks") + (r.spot == null ? "" : ", spot " + r.spot.toFixed(1)) }; }), BLUE);
    }
    b.type = "button"; note.setAttribute("role", "status");
    if (s.client) google().catch(function () {});   // ahead of the press, or the browser takes Google's window for a pop-up ad
    b.onclick = function () {
      b.disabled = true; note.textContent = "";
      allow(s).then(function () {
        return fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + A.get().token }, body: JSON.stringify({ op: "search", pass: pass }) });
      }).then(function (r) { return r.json(); }).then(function (o) {
        if (o.search) return w.replaceWith(searches(o.search));
        if (!o.link) { pass = ""; throw new Error(o.error); }   // so the next press asks Google again, maybe with another account
        b.disabled = false; note.textContent = o.error + " ";
        var a = el("a", "Turn it on"); a.href = o.link; a.target = "_blank"; a.rel = "noopener"; note.appendChild(a);
      }).catch(function (e) { b.disabled = false; note.textContent = (e && e.message) || "That didn't work. Try again."; });
    };
    if (!s.client) return add(w, el("p", "Google sign-in isn't set up here, so this can't be read.", "muted"));
    if (!j) add(w, el("p", "See what people type into Google before they land here, the pages they find and the countries they're in. Use the Google account that has Search Console."));
    else {
      add(w, el("p", (j.last ? day(j.from) + " to " + day(j.last) : "The four weeks from " + day(j.from)) + ", read " + when(j.at) + ". Google runs two or three days behind." + " The day buttons don't change this part.", "muted"));
      if (!j.shown) add(w, el("p", "Google has nothing to show yet. A site new to Search Console takes a few days."));
      else {
        add(w, add(el("div", null, "ad-n"), tile("Times shown", j.shown), tile("Clicks", j.clicks), tile("Average spot", j.spot == null ? null : +j.spot.toFixed(1), "1 is the top")));
        if (j.days) add(w, add(el("div", null, "ad-duo"),
          chart("Shown on Google", j.days, [[BLUE, function (d) { return d.shown; }]], count(function (d) { return d.shown; }, "time", "times")),
          chart("Clicks from Google", j.days, [[GREEN, function (d) { return d.clicks; }]], count(function (d) { return d.clicks; }, "click", "clicks"))));
        add(w, rows("What people searched", j.searches), add(el("div", null, "ad-2"), rows("Pages Google showed", j.pages, page), rows("Countries", j.countries)));
        add(w, el("p", "The bars are times shown. Google keeps rare searches to itself, so the list won't add up to the total.", "muted"));
      }
    }
    return add(w, add(el("div", null, "ad-h"), b, note));
  }
  // What broke for visitors (public/errors.js). While this page is open and in view it asks again every half minute, so a new one shows by itself.
  var RED = "#C9372C", KINDS = {
    missing: ["Page not found"], server: ["Our server failed"], script: ["A script broke"], file: ["A photo or file didn't load"]
  };
  function clock(ms) { var mins = Math.round((Date.now() - ms) / 60000); return mins < 1 ? "just now" : mins < 60 ? mins + (mins === 1 ? " minute ago" : " minutes ago") : joined(ms); }
  function times(n) { return num(n) + (n === 1 ? " time" : " times"); }
  function warn(j) {
    var n = j.errors.open.length, a = el("a", n === 1 ? "1 error to look at" : num(n) + " errors to look at", "ad-warn");
    a.id = "ad-warn"; a.hidden = !n; if (!n) a.style.display = "none"; a.href = "#ad-errors";
    a.onclick = function () { document.getElementById("ad-errors").open = true; };
    return a;
  }
  function errors(j) {
    var f = j.errors, none = el("p", "", "si-err"), ol = el("ol"), b = el("div", null, "ad-b ad-f ad-e"); none.setAttribute("role", "status");
    f.open.forEach(function (r) {
      var row = el("div"), k = KINDS[r.kind] || [r.kind], a = el("a", r.name); a.href = r.path; a.target = "_blank"; a.rel = "noopener";
      function act(label, action) {
        var t = el("button", label); t.type = "button";
        t.onclick = function () {
          t.disabled = true; none.textContent = "";
          fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + A.get().token }, body: JSON.stringify({ op: "error", kind: r.kind, path: r.path, what: r.what, action: action }) })
            .then(function (x) { return x.json().then(function (o) { if (!x.ok) throw new Error(o.error); }); })
            .then(function () { f.open.splice(f.open.indexOf(r), 1); redraw(j); })
            .catch(function (e) { t.disabled = false; none.textContent = (e && e.message) || "That didn't save. Try again."; });
        };
        row.appendChild(t);
      }
      act("Fixed", "fixed"); act("Stop showing", "ignore");
      add(ol, add(el("li"), add(el("p"), a), el("small", [k[0] + (r.what ? ": " + r.what : ""), times(r.n) + ", last " + clock(r.last), r.came && "Came from " + r.came, r.device].filter(Boolean).join(". ") + "."), row));
    });
    add(b, el("h3", "Still open"), f.open.length ? ol : el("p", f.since ? "Nothing is broken that we know of." : "Nothing yet.", "muted"));
    var w = section("errors", "Errors",
      el("p", "Checking for new ones every half minute", "muted ad-live"),
      chart("Times someone hit an error", recent(f.days), [[BLUE, function (d) { return d.missing; }, "Page not found"], [RED, function (d) { return d.server; }, "Our server failed"], [PURPLE, function (d) { return d.broke; }, "A script, photo or file failed"]], function (d) { return num(d.missing) + " not found, " + num(d.server) + " server, " + num(d.broke) + " script or photo"; }),
      none, b, el("p", "Fixed takes one off the list, and it comes back if anyone hits it again. Stop showing takes it off for good, which suits old links on other sites. Robots are left out, and so are you, so an error you run into yourself won't show here.", "muted"));
    return w;
  }
  function redraw(j) {
    var was = document.getElementById("ad-errors"), top = document.getElementById("ad-warn");
    if (was) was.replaceWith(errors(j)); if (top) top.replaceWith(warn(j));
  }
  var now = null;   // the numbers on the page
  setInterval(function () {
    var me = A.get(), j = now;
    if (!j || !me || document.hidden) return;
    fetch("/api/admin?op=errors", { headers: { Authorization: "Bearer " + me.token } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (o) {
      if (!o || j !== now || !document.getElementById("ad-errors") || document.getElementById("ad-errors").contains(document.activeElement) && document.activeElement.tagName === "BUTTON") return;   // not while a button there is being used
      j.errors = o.errors; redraw(j);
    }).catch(function () {});
  }, 30000);

  // What visitors asked for (public/feedback.js), the ones not ticked off first.
  function ideas(j) {
    if (!j.feedback.list.length) return null;
    var f = j.feedback, err = el("p", "", "si-err"); err.setAttribute("role", "status");
    function list(rows) {
      var ol = el("ol");
      rows.forEach(function (r) {
        var row = el("div"), li = add(el("li"), el("p", r.body), el("small", [r.name && r.name + (r.email ? " (" + r.email + ")" : ""), when(r.at), r.page && "from " + r.page].filter(Boolean).join(", ")), row);
        function act(label, action) {
          var b = el("button", label); b.type = "button";
          b.onclick = function () {
            if (action === "delete" && !window.confirm("Delete this one for good?")) return;
            b.disabled = true; err.textContent = "";
            fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + A.get().token }, body: JSON.stringify({ op: "feedback", id: r.id, action: action }) })
              .then(function (x) { return x.json().then(function (o) { if (!x.ok) throw new Error(o.error); }); })
              .then(function () { if (action === "delete") f.list.splice(f.list.indexOf(r), 1); else r.done = action === "done"; var next = ideas(j); if (next) w.replaceWith(next); else { w.remove(); jumps(); } })
              .catch(function (e) { b.disabled = false; err.textContent = (e && e.message) || "That didn't save. Try again."; });
          };
          row.appendChild(b);
        }
        act(r.done ? "Not done" : "Done", r.done ? "undo" : "done"); act("Delete", "delete"); ol.appendChild(li);
      });
      return ol;
    }
    var w = section("ideas", "What people want built"), open = f.list.filter(function (r) { return !r.done; }), done = f.list.filter(function (r) { return r.done; }), b = el("div", null, "ad-b ad-f");
    add(b, open.length ? list(open) : el("p", f.list.length ? "All caught up." : "Nothing yet.", "muted"));
    if (done.length) add(b, add(el("details", null, "ad-d2"), el("summary", num(done.length) + " done"), list(done)));
    add(w, el("p", "The pop-up that asks is off for now. What people already sent stays here.", "muted"));
    if (f.days.some(function (d) { return d.n; })) add(w, chart("Suggestions", f.days, [[GREEN, function (d) { return d.n; }]], count(function (d) { return d.n; }, "suggestion", "suggestions")));
    return add(w, err, b);
  }

  // Who asks for the AI tools, in plain words. The names are the ones lib/mcp-count.js sorts callers into; any other is an assistant.
  var CALLER = {
    "Directories and checkers": ["Directories and checkers (robots)", "Websites that list AI tools, and robots that test whether ours is up. Not anglers."],
    "Didn't say": ["No name given", "Gave no name we know. Often someone's test program."],
    "Another AI app": ["Another AI app", "An assistant other than the big names, working for a person."]
  };
  function caller(c) {
    var k = CALLER[c.name], n = c.tools[span];
    return { name: k ? k[0] : c.name, small: (k ? k[1] : "An AI assistant, working for a person.") + (n ? " Used a tool " + num(n) + (n === 1 ? " time." : " times.") : " Looked around, didn't use a tool.") };
  }
  // The days a line chart shows: a single day is no line, so Today gets the week around it.
  function recent(days) { return span === "month" ? days : days.slice(-7); }
  // The headline numbers, each with the days before it to compare, once there were that many days of counting.
  function overview(j) {
    var len = span === "today" ? 1 : span === "week" ? 7 : 30, v = function (d) { return d.visitors; }, n = function (d) { return d.n; };
    var label = span === "today" ? " today" : ", " + len + " days", was = span === "today" ? " yesterday" : " the 7 days before";
    function big(title, days, f) {
      var before = len < 30 ? days.slice(-2 * len, -len) : [];
      return tile(title + label, sum(days.slice(-len), f), before.length && before.every(function (d) { return f(d) != null; }) ? num(sum(before, f)) + was : "");
    }
    return section("days", "Overview", warn(j),
      add(el("div", null, "ad-n ad-4"), big("Visitors", j.days, v), big("Pages opened", j.pageDays, n), big("Signups", j.days, signups), tile("Signed up in all", j.totals.all, num(j.totals.google) + " with Google")),
      add(el("div", null, "ad-duo"),
        chart("Visitors", recent(j.days), [[BLUE, v]], count(v, "visitor", "visitors")),
        chart("Signups", recent(j.days), [[GREEN, signups]], count(signups, "signup", "signups"))),
      newest(j),
      el("p", j.since ? "Visitors are counted since " + day(j.since) + ", each device once a day, so someone who comes back tomorrow counts again. This device is never counted." : "Counting starts with the next visitor. This device is never counted.", "muted"),
      home(j));
  }
  // Who signed up last, with the email Google gave, where the eye lands first. The whole list is the last section.
  function newest(j) {
    var w = el("div", null, "ad-b ad-new"), ol = el("ol"), more = el("a", j.totals.all > NEW ? "See all " + num(j.totals.all) : "See what each has added");
    add(w, el("h3", "Newest signups"));
    if (!j.users.length) return add(w, el("p", "No one yet.", "muted"));
    j.users.slice(0, NEW).forEach(function (u) {
      add(ol, add(el("li"), add(el("div", null, "ad-r"), add(el("div"), el("span", u.name || "No name"), el("small", u.email || "Name only, no email", "ad-long")), el("b", joined(u.at)))));
    });
    more.href = "#ad-people";
    more.addEventListener("click", function () { var d = document.getElementById("ad-people"); if (d) d.open = true; });
    return add(w, ol, add(el("p", null, "ad-note ad-more"), more));
  }
  // The parts that follow the Today / 7 days / 30 days buttons, in two halves: Google searches, which doesn't follow them, sits between.
  function ranked(j) {
    var w = el("div"), low = el("div"), m = j.mcp;
    function rows(list, name, small) { return list.map(function (r) { return { name: name ? name(r) : r.name, n: r[span], small: small && small(r), code: r.code, at: r.at, quiet: r.quiet, arrival: r.arrival }; }).filter(function (r) { return r.n; }).sort(function (a, b) { return b.n - a.n; }); }
    function maps(states, towns) {
      var all = states.reduce(function (t, r) { return t + r.n; }, 0), full = box.clientWidth - (window.matchMedia("(min-width:900px)").matches ? 204 : 0), two = full >= 654;   // two across from where .ad-2 fits them
      var wide = (two ? (full - 14) / 2 : full) - 34;
      return all ? add(el("div", null, "ad-2 ad-ms"), townMap(towns, all, wide), usMap(states, all, wide)) : el("div");
    }
    var none = span === "today" ? "Nothing yet today." : "Nothing in these days.", over = span === "today" ? "today" : span === "week" ? "in 7 days" : "in 30 days";
    function each(d) { return d.n; }
    var did = rows(j.actions, null, function (a) { return a.event; });
    function posts(title, key, one, many) { var p = key === "chat" ? j.chat : j.posted[key]; return chart(title + ": " + num(p[span]), recent(p.days), [[PURPLE, each]], count(each, one, many)); }
    add(w,
      section("ai", "AI assistants",
        el("p", "The site has tools that Claude, ChatGPT and other assistants can use to answer someone's fishing question, such as finding stocking dates. " + (m.since ? "This is who asked for them, counted since " + day(m.since) + "." : "Counting starts the next time one is asked for."), "muted"),
        el("p", m.byAssistants[span] ? "Assistants used a tool " + num(m.byAssistants[span]) + (m.byAssistants[span] === 1 ? " time " : " times ") + over + ", and " + num(m.used[span]) + " counting robots. The first is the number to watch. It includes any time you ask one yourself." : "No assistant has used a tool yet " + (span === "today" ? "today" : "in these days") + ". That isn't a fault: the tools are new, and robots find them before people do."),
        chart("Requests for the AI tools", recent(m.days), [[TEAL, function (d) { return d.assistants; }, "AI assistants"], [GRAY, function (d) { return d.others; }, "Robots and callers with no name"]], function (d) { return num(d.assistants) + " from assistants, " + num(d.others) + " from the rest"; }),
        add(el("div", null, "ad-2"), bars("Who asked", rows(m.callers).map(function (r) { var c = caller(m.callers.filter(function (x) { return x.name === r.name; })[0]); return { name: c.name, small: c.small, n: r.n }; }), TEAL, none, "The number is requests, not people. One visit can make several: say hello, read the list of tools, use one."), bars("Tools used", rows(m.tools), TEAL, "No tool used " + (span === "today" ? "today." : "in these days.")))),
      section("actions", "What people did",
        el("p", j.actionsSince ? "Every tracked action, counted since " + day(j.actionsSince) + ". The small name is the event in Google Analytics. Yours are left out." : "Every tracked action shows here, starting with the next one. New features show up by themselves.", "muted"),
        add(el("div", null, "ad-2"), chart("Actions", recent(j.actionDays), [[PURPLE, each]], count(each, "action", "actions")), bars("Which ones", did.filter(function (a) { return !a.quiet && !a.arrival; }), PURPLE, none)),
        bars("Visits sent by search and AI", did.filter(function (a) { return a.arrival; }), TEAL, none, "The least there were: some apps don't say they sent someone. These aren't in the chart above."),
        did.some(function (a) { return a.quiet; }) ? bars("Shown to people, and errors", did.filter(function (a) { return a.quiet; }), GRAY, none, "Nobody tapped anything for these, so they aren't in the chart above.") : null));
    add(low,
      section("places", "Where visitors are",
        el("p", j.placesSince ? "Counted since " + day(j.placesSince) + ". A guess from each visitor's internet connection, so the town can be off, mostly on phones." : "Counting starts with the next visitor.", "muted"),
        maps(rows(j.states), rows(j.towns)),
        add(el("div", null, "ad-2"), bars("States and countries", rows(j.states), HEAT, none), bars("Towns", rows(j.towns), HEAT, none))),
      section("pages", "Top pages",
        el("p", j.pagesSince ? "Times each page was opened, counted since " + day(j.pagesSince) + ". Yours are left out." : "Counting starts with the next page someone opens.", "muted"),
        add(el("div", null, "ad-2"), chart("Pages opened", recent(j.pageDays), [[BLUE, each]], count(each, "page", "pages")), bars("Pages", rows(j.pages, page), BLUE, none))),
      section("posts", "What people added",
        add(el("div", null, "ad-six"), posts("Forum posts", "forum", "post", "posts"), posts("Fly Board posts", "board", "post", "posts"), posts("Trout logged", "trout", "trout", "trout"), posts("Chat messages", "chat", "message", "messages"), posts("Clubs started", "clubs", "club", "clubs"), posts("Club dates", "dates", "date", "dates")),
        el("p", "Since the start: " + num(j.posted.forum.all) + " forum posts, " + num(j.posted.board.all) + " on the Fly Board, " + num(j.posted.trout.all) + " trout, " + num(j.posted.clubs.all) + " clubs and " + num(j.posted.dates.all) + " club dates. " + (j.casting === 1 ? "1 person is" : num(j.casting) + " people are") + " on the Cast Map now. Forum posts include replies, and Fly Board posts include flyers. Canceled dates don't count.", "muted")));
    return [w, low];
  }

  function draw(j) {
    today = j.today; now = j;
    var fault = errors(j), top = overview(j), body = ranked(j), pick = el("div", null, "ad-pick");
    pick.setAttribute("role", "group"); pick.setAttribute("aria-label", "Days to count");
    [["today", "Today"], ["week", "7 days"], ["month", "30 days"]].forEach(function (o) {
      var b = el("button", o[1]); b.type = "button"; b.setAttribute("aria-pressed", String(o[0] === span));
      b.onclick = function () {
        span = o[0]; [].forEach.call(pick.children, function (c) { c.setAttribute("aria-pressed", String(c === b)); });
        var a = overview(j), c = ranked(j); top.replaceWith(a); body[0].replaceWith(c[0]); body[1].replaceWith(c[1]); top = a; body = c; redraw(j); foldAll();
      };
      pick.appendChild(b);
    });
    function posted(u) { return [[u.forum, "forum"], [u.board, "Fly Board"], [u.trout, "trout"], [u.clubs, u.clubs === 1 ? "club" : "clubs"], [u.dates, u.dates === 1 ? "date" : "dates"]].filter(function (p) { return p[0]; }); }
    box.textContent = ""; box.className = "ad-grid";
    add(box, side, add(el("div", null, "ad-main"), add(el("div", null, "ad-top2"), pick), top, body[0], searches(j.search), fault, body[1], ideas(j) || document.createTextNode(""),
      section("people", "Everyone who has signed up",
        bars("Newest first", j.users.map(function (u) {
          var p = posted(u);
          return { name: u.name || "No name", n: p.reduce(function (t, x) { return t + x[0]; }, 0), small: [u.email || "Name only", "joined " + when(u.at), "last here " + when(u.seen)].concat(p.map(function (x) { return num(x[0]) + " " + x[1]; })).join(", ") };
        }), GRAY, "No one yet.", "The number is everything each person has added: posts, trout, clubs and dates." + (j.users.length < j.totals.all ? " These are the newest " + num(j.users.length) + " of " + num(j.totals.all) + "." : "")))));
    jumps(); foldAll(); mark();
  }
  function gate(text) {
    box.className = ""; box.textContent = ""; var b = el("button", "Sign in with Google", "cta"); b.type = "button"; b.style.cssText = "border:0;cursor:pointer;min-height:44px";
    b.onclick = function () { A.ask("Sign in with the Google account that runs the site.", true); };
    add(box, el("p", text), b);
  }
  function load() {
    var me = A.get(), t = ++turn;
    if (!me) return gate("Sign in to see this page.");
    fetch("/api/admin", { headers: { Authorization: "Bearer " + me.token } }).then(function (r) {
      return r.json().then(function (j) {
        if (t !== turn) return;
        if (r.ok) { try { localStorage.setItem("tv-mine", "1"); } catch (e) {} return draw(j); }   // so visit.js leaves this device out from now on
        if (r.status === 401 || (r.status === 403 && !(me.user && me.user.google))) return gate(j.error);
        box.className = ""; box.textContent = ""; box.appendChild(el("p", j.error));
      });
    }).catch(function () { if (t === turn) { box.className = ""; box.textContent = ""; box.appendChild(el("p", "The page didn't load. Refresh to try again.")); } });
  }
  A.ready.then(function () { load(); A.on(load); });
})();

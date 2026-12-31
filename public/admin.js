// The admin page: draws what /api/admin sends (lib/admin.js). Names are typed by visitors, so everything goes in as text.
(function () {
  "use strict";
  var box = document.getElementById("ad"), A = window.FlyAuth, turn = 0, today = "", span = "month";
  var BLUE = "#1D5C63", RED = "#A8321F", GREEN = "#0F6B4F", GRAY = "#A9B8B0", HEAT = "#8F2415";
  function el(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function add(p) { for (var i = 1; i < arguments.length; i++) p.appendChild(arguments[i]); return p; }
  function svg(tag, at) { var n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (var k in at) n.setAttribute(k, at[k]); return n; }
  function num(n) { return n.toLocaleString("en-US"); }
  function day(s, long) { return new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: long ? "short" : undefined, month: "short", day: "numeric" }); }
  function when(ms) { return new Date(ms).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric" }); }
  function signups(d) { return d.google + d.name; }
  function sum(days, f) { return days.reduce(function (t, d) { return t + (f(d) || 0); }, 0); }

  function tile(label, n) { return add(el("div"), el("span", label), el("b", n == null ? "–" : num(n))); }
  // Lines with the space under them shaded, one point for each day. parts: [color, number of a day, what it's called], stacked
  // from the bottom; say(day) is the line of text above. Days with no number (not counted yet) leave a gap.
  function chart(title, days, parts, say) {
    var W = 720, H = 150, step = W / Math.max(1, days.length - 1), has = function (d) { return parts[0][1](d) != null; };
    var upTo = function (d, k) { return parts.slice(0, k).reduce(function (t, p) { return t + (p[1](d) || 0); }, 0); }, top = Math.max.apply(null, days.map(function (d) { return upTo(d, parts.length); })), max = Math.max(1, top);
    var end = days.filter(has).pop();   // the newest day with a number
    var fig = el("div", null, "ad-c"), tip = el("p", "", "ad-tip"), s = svg("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none", role: "img", "aria-label": title + ", " + days.length + " days. Busiest day: " + num(top) + "." + (end ? " Latest: " + say(end) + "." : "") });
    function at(i, k) { return (i * step).toFixed(1) + " " + (H - upTo(days[i], k) / max * (H - 8)).toFixed(1); }
    function line(d, color, width) { return svg("path", { d: d, fill: "none", stroke: color, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke" }); }
    var runs = [], run = null;
    days.forEach(function (d, i) { if (!has(d)) run = null; else if (run) run.push(i); else runs.push(run = [i]); });
    parts.forEach(function (p, k) {
      runs.forEach(function (r) {
        var over = r.map(function (i) { return at(i, k + 1); }), under = r.slice().reverse().map(function (i) { return at(i, k); });
        s.appendChild(svg("path", { d: "M" + over.concat(under).join("L") + "Z", fill: p[0], "fill-opacity": .2 }));
        s.appendChild(line("M" + over.join("L") + (r.length === 1 ? "h0" : ""), p[0], r.length === 1 ? 8 : 2));   // a day on its own is a dot
      });
    });
    s.appendChild(line("M0 " + H + "H" + W, "#B9C7BF", 1));
    var mark = svg("g", {}); s.appendChild(mark);
    function show(d) {
      tip.textContent = day(d.day, true) + ": " + (has(d) ? say(d) : "not counted yet"); mark.textContent = "";
      var i = days.indexOf(d), x = (i * step).toFixed(1); mark.appendChild(line("M" + x + " 0V" + H, "#8DA096", 1));
      if (has(d)) parts.forEach(function (p, k) { mark.appendChild(line("M" + at(i, k + 1) + "h0", "#fff", 12)); mark.appendChild(line("M" + at(i, k + 1) + "h0", p[0], 8)); });
    }
    days.forEach(function (d, i) {
      var hit = svg("rect", { "class": "hit", x: (i - .5) * step, y: 0, width: step, height: H });
      hit.addEventListener("pointerenter", function () { show(d); }); hit.addEventListener("click", function () { show(d); }); s.appendChild(hit);
    });
    s.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") show(end || days[days.length - 1]); });
    show(end || days[days.length - 1]);
    if (parts.length > 1) { var key = el("p", null, "ad-key"); parts.forEach(function (p) { var i = el("i"); i.style.background = p[0]; add(key, add(el("span"), i, document.createTextNode(p[2]))); }); add(fig, key); }
    return add(fig, tip, el("p", "Busiest day: " + num(top), "ad-top"), s, add(el("div", null, "ad-x"), el("span", day(days[0].day)), el("span", days[days.length - 1].day === today ? "Today" : day(days[days.length - 1].day))));
  }
  function count(f, one, many) { return function (d) { var n = f(d); return num(n) + " " + (n === 1 ? one : many); }; }
  // Bars, longest first. rows: { name (text or a node), small, n }. The first ten show; the rest fold away.
  function bars(title, rows, color, none, note) {
    var w = el("div", null, "ad-b"), max = Math.max.apply(null, rows.map(function (r) { return r.n; }).concat(1));
    function list(part) {
      var ol = el("ol");
      part.forEach(function (r) {
        var name = add(el("div"), r.name && r.name.nodeType ? r.name : el("span", r.name)), bar = el("div", null, "ad-bar" + (r.n ? "" : " ad-zero"));
        if (r.small) add(name, el("small", r.small));
        bar.style.cssText = "width:" + r.n / max * 100 + "%;background:" + color;
        add(ol, add(el("li"), add(el("div", null, "ad-r"), name, el("b", num(r.n))), bar));
      });
      return ol;
    }
    add(w, el("h3", title));
    if (note && rows.length) add(w, el("p", note, "muted ad-note"));
    if (!rows.length) return add(w, el("p", none || "Nothing yet.", "muted"));
    add(w, list(rows.slice(0, 10)));
    if (rows.length > 10) add(w, add(el("details", null, "ad-d2"), el("summary", "Show " + (rows.length - 10) + " more"), list(rows.slice(10))));
    return w;
  }
  // The visitor maps: one hue, darker for more. A few busy places would leave the rest looking empty, so shade goes by the square root.
  var PALE = [248, 224, 205], DEEP = [143, 36, 21];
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
      var m = window.STATE_MAP[code], r = by[code], p = svg("path", { d: m[0], fill: r ? heat(shade(r.n)) : "#E9E5D6" });
      function show() { if (last) last.setAttribute("class", ""); last = p; p.setAttribute("class", "on"); s.insertBefore(p, labels); tip.textContent = (r ? r.name + ": " + people(r.n) : "No visitors from there") + "."; }
      p.addEventListener("pointerenter", show); p.addEventListener("click", show); s.appendChild(p);
      if (r && SEA.indexOf(code) < 0) put(num(r.n), m[1], m[2] + size * .36, shade(r.n) > .45 ? "#fff" : "#26332B");
    });
    s.appendChild(labels);
    SEA.forEach(function (code) { if (by[code]) put(code + " " + num(by[code].n), 970, 250 + (size + 4) * row++, "#26332B"); });
    var top = rows.filter(function (r) { return by[r.code]; })[0];
    tip.textContent = top ? "Most from " + top.name + ": " + people(top.n) + ". Tap a state for its number." : "Nobody from the US in these days.";
    add(w, el("h3", "Across the country"), tip, s); if (top) add(w, scale(max));
    if (all > sum) add(w, el("p", people(all - sum) + " from other countries or a state we couldn't tell. The list below has them.", "muted ad-top"));
    return w;
  }
  // The Southeast, each town glowing by its visitors. Towns too close for a number each share one.
  function townMap(rows, all, wide) {
    var w = el("div", null, "ad-b ad-m"), tip = el("p", "", "ad-tip"), max = 1, sum = 0;
    var f = window.DrawnMap.frame({ x0: -90.3, x1: -78.3, y0: 31.7, y1: 38.9 }, wide), pins = [], groups = [];   // the same box as AREA in lib/visitor-map.js
    rows.forEach(function (r) { if (r.at) { var p = f.proj(r.at[1], r.at[0]); pins.push({ r: r, x: p[0], y: p[1] }); max = Math.max(max, r.n); sum += r.n; } });
    var holder = el("div"); holder.innerHTML = window.DrawnMap.markup("ad-map", f, ["TN", "NC", "GA"], "Map of the Southeast, glowing where visitors are. The list of towns below has the same numbers.", "");
    var s = holder.firstChild, defs = svg("defs", {}), glow = svg("g", {}), over = svg("g", {});
    var d = svg("radialGradient", { id: "ad-glow" }); [[0, .95, heat(1)], [.35, .6, heat(.8)], [.7, .22, heat(.6)], [1, 0, heat(.5)]].forEach(function (c) { d.appendChild(svg("stop", { offset: c[0], "stop-color": c[2], "stop-opacity": c[1] })); }); defs.appendChild(d);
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
    s.querySelector(".z").appendChild(defs); s.querySelector(".z").appendChild(glow); s.querySelector(".z").appendChild(over);
    tip.textContent = groups.length ? "Most from " + groups[0].towns[0].name + ". Tap a number for its towns." : "Nobody from around here in these days.";
    add(w, el("h3", "Around here"), tip, s); if (pins.length) add(w, scale(max));
    if (all > sum) add(w, el("p", people(all - sum) + " from farther off, or a town the map doesn't know.", "muted ad-top"));
    return w;
  }
  // Cells from `right` up to `end` are numbers, set to the right.
  function table(heads, rows, right, end) {
    function side(i) { return i >= right && i < (end || 99) ? "r" : ""; }
    var t = el("table"), tr = el("tr"), b = el("tbody");
    heads.forEach(function (h, i) { var c = el("th", h, side(i)); c.scope = "col"; tr.appendChild(c); });
    rows.forEach(function (r) { var x = el("tr"); r.forEach(function (c, i) { x.appendChild(c && c.nodeType ? add(el("td", null, side(i)), c) : el("td", c, side(i))); }); b.appendChild(x); });
    var w = el("div", null, "ad-t"); w.tabIndex = 0; w.setAttribute("role", "region"); w.setAttribute("aria-label", heads.join(", "));
    return add(w, add(t, add(el("thead"), tr), b));
  }

  function page(p) {
    if (p.path.indexOf("/club/") === 0) return p.name;   // a club's own address is never kept
    var a = el("a", p.name); a.href = p.path; a.title = p.path; return a;
  }
  // The button that leaves out whoever is on the connection this page was opened over.
  function home(h) {
    var w = el("div", null, "ad-h"), b = el("button", !h ? "Don't count my home internet" : h.here ? "Count it again" : "Use this connection instead", "cta ghost"), err = el("p", "", "si-err");
    b.type = "button"; err.setAttribute("role", "status");
    b.onclick = function () {
      b.disabled = true; err.textContent = "";
      fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + A.get().token }, body: JSON.stringify({ op: h && h.here ? "home-off" : "home" }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); w.replaceWith(home(j.home)); }); })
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
    var w = el("div"), j = s.last, note = el("p", "", "si-err"), b = el("button", j ? "Get the latest" : "Connect Google Search Console", "cta" + (j ? " ghost" : ""));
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
    add(w, el("h2", "Google searches"));
    if (!s.client) return add(w, el("p", "Google sign-in isn't set up here, so this can't be read.", "muted"));
    if (!j) add(w, el("p", "See what people type into Google before they land here, the pages they find and the countries they're in. Use the Google account that has Search Console."));
    else {
      add(w, el("p", (j.last ? day(j.from) + " to " + day(j.last) : "The four weeks from " + day(j.from)) + ", read " + when(j.at) + ". Google runs two or three days behind.", "muted"));
      if (!j.shown) add(w, el("p", "Google has nothing to show yet. A site new to Search Console takes a few days."));
      else {
        add(w, add(el("div", null, "ad-n"), tile("Clicks from Google", j.clicks), tile("Times shown", j.shown), add(el("div"), el("span", "Average spot"), el("b", j.spot == null ? "–" : j.spot.toFixed(1)))));
        if (j.days) add(w, add(el("div", null, "ad-2"),
          add(el("div"), el("h3", "Times shown each day"), chart("Times shown on Google", j.days, [[BLUE, function (d) { return d.shown; }]], count(function (d) { return d.shown; }, "time shown", "times shown"))),
          add(el("div"), el("h3", "Clicks each day"), chart("Clicks from Google", j.days, [[GREEN, function (d) { return d.clicks; }]], count(function (d) { return d.clicks; }, "click", "clicks")))));
        add(w, rows("What people searched", j.searches), add(el("div", null, "ad-2"), rows("Pages Google showed", j.pages, page), rows("Countries", j.countries)));
        add(w, el("p", "The bars are times shown. Spot is where the site sat in the results; 1 is the top. Google keeps rare searches to itself, so the list won't add up to the total.", "muted"));
      }
    }
    return add(w, add(el("div", null, "ad-h"), b, note));
  }
  // What visitors asked for (public/feedback.js), the ones not ticked off first.
  function ideas(j) {
    var w = el("div"), f = j.feedback, shown = j.actions.filter(function (a) { return a.event === "feedback_shown"; })[0], err = el("p", "", "si-err"); err.setAttribute("role", "status");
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
              .then(function () { if (action === "delete") f.list.splice(f.list.indexOf(r), 1); else r.done = action === "done"; w.replaceWith(ideas(j)); })
              .catch(function (e) { b.disabled = false; err.textContent = (e && e.message) || "That didn't save. Try again."; });
          };
          row.appendChild(b);
        }
        act(r.done ? "Not done" : "Done", r.done ? "undo" : "done"); act("Delete", "delete"); ol.appendChild(li);
      });
      return ol;
    }
    var open = f.list.filter(function (r) { return !r.done; }), done = f.list.filter(function (r) { return r.done; }), b = el("div", null, "ad-b ad-f");
    add(b, open.length ? list(open) : el("p", f.list.length ? "All caught up." : "Nothing yet.", "muted"));
    if (done.length) add(b, add(el("details", null, "ad-d2"), el("summary", num(done.length) + " done"), list(done)));
    return add(w, el("h2", "What people want built"), el("p", "Each visitor is asked after about a minute on the site, then not again for three months.", "muted"),
      add(el("div", null, "ad-n"), tile("Suggestions in all", f.all), tile("People asked, last 30 days", shown ? shown.month : 0)),
      chart("Suggestions", f.days, [[GREEN, function (d) { return d.n; }]], count(function (d) { return d.n; }, "suggestion", "suggestions")), err, b);
  }
  function some(n) { return n ? num(n) : "–"; }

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
  // The bars that follow the Today / 7 days / 30 days buttons.
  function ranked(j) {
    var w = el("div"), m = j.mcp;
    function rows(list, name, small) { return list.map(function (r) { return { name: name ? name(r) : r.name, n: r[span], small: small && small(r), code: r.code, at: r.at }; }).filter(function (r) { return r.n; }).sort(function (a, b) { return b.n - a.n; }); }
    function maps(states, towns) {
      var all = states.reduce(function (t, r) { return t + r.n; }, 0), full = box.clientWidth, two = full >= 654;   // two across from where .ad-2 fits them
      var wide = (two ? (full - 14) / 2 : full) - 34;
      return all ? add(el("div", null, "ad-2 ad-ms"), townMap(towns, all, wide), usMap(states, all, wide)) : el("div");
    }
    var none = span === "today" ? "Nothing yet today." : "Nothing in these days.";
    add(w,
      el("h2", "Top pages"),
      el("p", j.pagesSince ? "Times each page was opened, counted since " + day(j.pagesSince) + ". Yours are left out." : "Counting starts with the next page someone opens.", "muted"),
      bars("Pages", rows(j.pages, page), BLUE, none),
      el("h2", "Where visitors are"),
      el("p", j.placesSince ? "Counted since " + day(j.placesSince) + ". A guess from each visitor's internet connection, so the town can be off, mostly on phones." : "Counting starts with the next visitor.", "muted"),
      maps(rows(j.states), rows(j.towns)),
      add(el("div", null, "ad-2"), bars("States and countries", rows(j.states), HEAT, none), bars("Towns", rows(j.towns), HEAT, none)),
      el("h2", "AI assistants"),
      el("p", "The site has tools that Claude, ChatGPT and other assistants can use to answer someone's fishing question, such as finding stocking dates. " + (m.since ? "This is who asked for them, counted since " + day(m.since) + "." : "Counting starts the next time one is asked for."), "muted"),
      el("p", m.byAssistants[span] ? "Assistants used a tool " + num(m.byAssistants[span]) + (m.byAssistants[span] === 1 ? " time" : " times") + (span === "today" ? " today." : " in these days.") + " That's the number to watch. It includes any time you ask one yourself." : "No assistant has used a tool yet " + (span === "today" ? "today" : "in these days") + ". That isn't a fault: the tools are new, and robots find them before people do."),
      add(el("div", null, "ad-n"), tile("Times an assistant used a tool", m.byAssistants[span]), tile("Times anyone used one, robots too", m.used[span])),
      chart("Requests for the AI tools", m.days, [[GREEN, function (d) { return d.assistants; }, "AI assistants"], [GRAY, function (d) { return d.others; }, "Robots and callers with no name"]], function (d) { return num(d.assistants) + " from assistants, " + num(d.others) + " from the rest"; }),
      add(el("div", null, "ad-2"), bars("Who asked", rows(m.callers).map(function (r) { var c = caller(m.callers.filter(function (x) { return x.name === r.name; })[0]); return { name: c.name, small: c.small, n: r.n }; }), GREEN, none, "The number is requests, not people. One visit can make several: say hello, read the list of tools, use one."), bars("Tools used", rows(m.tools), GREEN, "No tool used " + (span === "today" ? "today." : "in these days."))),
      el("h2", "What people added"),
      bars("Posts and more", [["Forum posts", j.posted.forum], ["Fly Board posts", j.posted.board], ["Trout logged", j.posted.trout], ["Clubs started", j.posted.clubs], ["Club calendar dates", j.posted.dates]].map(function (r) { return { name: r[0], n: r[1][span], small: num(r[1].all) + " in all" }; }).sort(function (a, b) { return b.n - a.n; }), RED),
      el("p", "Forum posts are threads and replies. Fly Board posts are photos and flyers. Calendar dates count on the day they were added, and canceled ones don't.", "muted"),
      el("h2", "What people did"),
      el("p", j.actionsSince ? "Every tracked action, counted since " + day(j.actionsSince) + ". The small name is the event in Google Analytics. Yours are left out." : "Every tracked action shows here, starting with the next one. New features show up by themselves.", "muted"),
      bars("Actions", rows(j.actions, null, function (a) { return a.event; }), RED, none));
    return w;
  }

  function draw(j) {
    today = j.today;
    var now = j.days[j.days.length - 1], week = j.days.slice(-7), v = function (d) { return d.visitors; }, body = ranked(j), pick = el("div", null, "ad-pick");
    pick.setAttribute("role", "group"); pick.setAttribute("aria-label", "Days to count");
    [["today", "Today"], ["week", "7 days"], ["month", "30 days"]].forEach(function (o) {
      var b = el("button", o[1]); b.type = "button"; b.setAttribute("aria-pressed", String(o[0] === span));
      b.onclick = function () { span = o[0]; [].forEach.call(pick.children, function (c) { c.setAttribute("aria-pressed", String(c === b)); }); var next = ranked(j); body.replaceWith(next); body = next; };
      pick.appendChild(b);
    });
    box.textContent = "";
    add(box,
      add(el("div", null, "ad-n"), tile("Visitors today", now.visitors), tile("Signups today", signups(now)), tile("Signups, last 7 days", sum(week, signups)), tile("Signed up in all", j.totals.all)),
      el("h2", "Daily visitors"),
      el("p", j.since ? "Counted since " + day(j.since) + ". Each device counts once a day, and this one is never counted." : "Counting starts with the next visitor. This device is never counted.", "muted"),
      chart("Daily visitors", j.days, [[BLUE, v]], count(v, "visitor", "visitors")), home(j.home),
      el("h2", "Daily signups"),
      el("p", num(j.totals.google) + " with Google and " + num(j.totals.name) + " with just a name so far.", "muted"),
      chart("Daily signups", j.days, [[RED, signups]], count(signups, "signup", "signups")),
      ideas(j), searches(j.search), pick, body);
    var det = el("details", null, "ad-d2");
    add(box, add(det, el("summary", "Show the numbers by day"), table(["Day", "Visitors", "Signups", "Google", "Name only"], j.days.slice().reverse().map(function (d) { return [day(d.day, true), d.visitors == null ? "–" : num(d.visitors), num(signups(d)), num(d.google), num(d.name)]; }), 1)));
    add(box, el("h2", "Everyone who has signed up"));
    if (j.users.length < j.totals.all) add(box, el("p", "The newest " + num(j.users.length) + " of " + num(j.totals.all) + ".", "muted"));
    add(box, j.users.length ? table(["Name", "Forum", "Board", "Trout", "Clubs", "Dates", "Email", "Signed up", "Last here"], j.users.map(function (u) { return [u.name || "No name", some(u.forum), some(u.board), some(u.trout), some(u.clubs), some(u.dates), u.email || "Name only", when(u.at), when(u.seen)]; }), 1, 6) : el("p", "No one yet."));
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
        if (r.ok) { try { localStorage.setItem("tv-mine", "1"); } catch (e) {} return draw(j); }   // so visit.js leaves this device out from now on
        if (r.status === 401 || (r.status === 403 && !(me.user && me.user.google))) return gate(j.error);
        box.textContent = ""; box.appendChild(el("p", j.error));
      });
    }).catch(function () { if (t === turn) { box.textContent = ""; box.appendChild(el("p", "The page didn't load. Refresh to try again.")); } });
  }
  A.ready.then(function () { load(); A.on(load); });
})();

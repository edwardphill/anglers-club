// The Cast Map in the browser (lib/castmap.js): the map with a casting figure for everyone who said they're going, the form to
// put yourself on it, and the page a friend gets. The map itself is public/drawn-map.js. On the home page only the card runs:
// window.FlyCastMap.card(box) puts the figures over its picture.
//   Two ways to say where: tap a river (or the button) and pick from a short list, or drag the figure onto the map.
//   What this device remembers, and the server doesn't: the last river picked, and the last trip, to ask how it went.
(function () {
  "use strict";
  var CLUB = "#26332B", calm = matchMedia("(prefers-reduced-motion: reduce)");
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  function track(n, p) { if (window.flyTrack) window.flyTrack(n, p || {}); }

  /* ---------- the figure: the home page header's angler (public/cast.js), the same size, but with its own timing: the line comes off the water quickly and goes out slowly (Edward, 2026-12-30) ---------- */
  var ROD = 43, LINE = 190, STOP = Math.PI / 3, SWINGS = [{ t: .04, d: .46, side: -1 }, { t: .86, d: .95, side: 1 }], ROLLS = [{ t: 0, d: 1, side: 1, from: 1 }, { t: .28, d: .66, side: -1, from: 0 }, { t: 1.4, d: 1.5, side: 1, from: 0 }], TOTAL = 2.9;
  var SMALL = .358;   // its size on the map: exactly the header's person, 12 pixels tall, with 68 pixels of line
  var cl = function (p) { return p < 0 ? 0 : p > 1 ? 1 : p; }, ez = function (p) { return p * p * p * (p * (6 * p - 15) + 10); }, f2 = function (n) { return n.toFixed(2); };
  // Steady through the middle, soft at both ends.
  var glide = function (p, o) { var i = .3, v = 1 / (1 - (i + o) / 2); return p < i ? v * p * p / (2 * i) : p > 1 - o ? 1 - v * (1 - p) * (1 - p) / (2 * o) : v * (p - i / 2); };
  function pose(t) {
    var side = 1, bend = 0;
    SWINGS.forEach(function (s) {
      var u = t - s.t, p = Math.pow(cl(u / s.d), 1.15); if (u <= 0) return;
      side = s.side * (2 * ez(p) - 1); bend = s.side * 16 * p * p * (1 - p) * (1 - p); u -= s.d * .9;
      if (u > 0) bend -= s.side * .13 * (1 - Math.exp(-14 * u)) * Math.exp(-5.5 * u) * Math.cos(15 * u);
    });
    var a = side * STOP, lag = a - bend * .42, lean = side * .04, hx = 22 + side * 2.5 + lean * 27, hy = 32.5 - (1 - side * side) * 1.5 + side * .8;
    return { side: side, lean: lean, a: a, hx: hx, hy: hy, x: hx + Math.sin(lag) * ROD * .97, y: hy - Math.cos(lag) * ROD * .97 };
  }
  // The line never hangs still out front: it starts to fall as it straightens, and the next pickup lifts it (Edward, 2026-12-30).
  var FALL = 2.45, LIFT = TOTAL + .34, fall = function (t) { if (t < .34) t += TOTAL; return t <= FALL ? 0 : 24 * Math.pow(Math.sin(Math.PI * cl((t - FALL) / (LIFT - FALL))), 2); };
  // The moving parts at one moment: how far the body leans, then the arm, the rod and the line.
  function parts(t) {
    var o = pose(t), q = ROLLS[0]; ROLLS.forEach(function (x) { if (t >= x.t) q = x; });
    var roll = q.from + (1 - q.from) * glide(cl((t - q.t) / q.d), q.t > 1 ? .08 : .22), n = LINE * roll, h = 15 * Math.pow(Math.sin(Math.PI * cl(roll)), .8), c = Math.min(h * .75, n, LINE - n), sag = 6 * Math.pow(Math.cos(Math.PI * cl(roll)), 2), p = [[o.x, o.y]], down = fall(t), k, u, v;
    var high = function (v) { return pose(t - v / LINE * .28).y + sag * v * v / LINE / LINE + down * Math.pow(v / LINE, 1.6); }, x = function (v) { return o.x + q.side * (v < n ? v : 2 * n - v); };
    for (k = 1; k <= 6 && n - c > .5; k++) { v = (n - c) * k / 6; p.push([x(v), high(v)]); }
    for (k = 1; k < 8 && c > .05; k++) { u = Math.PI * k / 8; v = n - c + 2 * c * k / 8; p.push([o.x + q.side * (n - c + Math.sin(u) * c * 1.3), high(v) - h * (1 - Math.cos(u)) / 2]); }
    for (k = 0; k <= 12; k++) { v = n + c + (LINE - n - c) * k / 12; p.push([x(v), high(v) - h * (1 - .25 * k * k / 144)]); if (LINE - n - c < .05) break; }
    var d = "M" + f2(o.x) + " " + f2(o.y);
    for (k = 1; k < p.length - 1; k++) d += "Q" + f2(p[k][0]) + " " + f2(p[k][1]) + " " + f2((p[k][0] + p[k + 1][0]) / 2) + " " + f2((p[k][1] + p[k + 1][1]) / 2);
    return ["rotate(" + f2(o.lean * 57.3) + " 15 60)", "M" + f2(15.5 + o.lean * 23) + " 36.5L" + f2(18.5 + o.side * 1.2 + o.lean * 20) + " " + f2(39.5 - o.side * .3) + "L" + f2(o.hx) + " " + f2(o.hy),
      "M" + f2(o.hx - Math.sin(o.a) * 2) + " " + f2(o.hy + Math.cos(o.a) * 2) + "Q" + f2(o.hx + Math.sin(o.a) * ROD * .55) + " " + f2(o.hy - Math.cos(o.a) * ROD * .55) + " " + f2(o.x) + " " + f2(o.y), d + "L" + f2(p[k][0]) + " " + f2(p[k][1])];
  }
  var REST = parts(TOTAL), BODY = ["M12.6 33.6Q15 32.4 17.4 33.8Q19 36 18.4 40L17.8 45.5L20.6 60.5H17.6L15.2 49.5L12.9 60.5H9.8L12 46Q10.8 38 12.6 33.6Z", "M18.7 29.8A2.7 2.7 0 1 1 13.3 29.8A2.7 2.7 0 1 1 18.7 29.8Z", "M12.9 28.9Q13.2 25.6 16 25.6Q18.6 25.6 19 28.3L22 29.1Q17.5 29.9 11.4 29.5Z"];
  // Standing still with the line out, feet at 0, 60.5. dir -1 faces left. halo: a light edge, to read over the map.
  function figure(c, dir, halo) {
    var one = function (color, w) {
      var st = "vector-effect:none;stroke:" + color + ";stroke-width:";
      return '<g data-b transform="' + REST[0] + '">' + BODY.map(function (d) { return '<path style="fill:' + color + ";" + st + w + '" d="' + d + '"/>'; }).join("") + "</g>" + [2.6, 2.3, 2].map(function (n, i) { return '<path data-p="' + (i + 1) + '" style="fill:none;' + st + (n + w) + '" d="' + REST[i + 1] + '"/>'; }).join("");
    };
    return '<g transform="scale(' + (dir || 1) + ' 1) translate(-15 0)" stroke-linecap="round" stroke-linejoin="round">' + (halo ? one("#FCFAF2", 4) : "") + one(c, 0) + "</g>";
  }
  var small = function (c) { return '<svg viewBox="-10 8 250 56" aria-hidden="true">' + figure(c, 1) + "</svg>"; };
  // One cast, then still again. `busy` keeps it to one at a time. Only the moving parts are touched, so it stays smooth on a phone.
  var busy = false;
  function cast(g) {
    if (!g || busy || calm.matches || document.hidden) return;
    var bodies = g.querySelectorAll("[data-b]"), paths = g.querySelectorAll("[data-p]"), t0 = performance.now(); busy = true;
    requestAnimationFrame(function step(now) {
      var t = Math.min(TOTAL, Math.max(0, now - t0) / 1000), p = parts(t), i;
      if (!g.isConnected) { busy = false; return; }
      for (i = 0; i < bodies.length; i++) bodies[i].setAttribute("transform", p[0]);
      for (i = 0; i < paths.length; i++) paths[i].setAttribute("d", p[+paths[i].getAttribute("data-p")]);
      if (t < TOTAL) requestAnimationFrame(step); else busy = false;
    });
  }
  // Someone is always casting: the first starts as soon as the map is up, and each cast runs into the next (Edward, 2026-12-30:
  // no wait with the line lying out front). It rests while the map is off the screen or being moved.
  function takeTurns(root, idle) {
    var n = 0, seen = true;
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; }).observe(root);
    return setInterval(function () { if (busy || !root.isConnected || !seen || (idle && idle())) return; var all = root.querySelectorAll("[data-c]"); if (all.length) cast(all[n++ % all.length]); }, 80);
  }

  /* ---------- the home page map ---------- */
  // Its pictures are scripts/home-map.mjs's, one for a phone and one wider; the box is the part of the drawn map each one shows.
  // The US Cast Map's card further down is the same with its own picture (public/us-map-base.svg).
  function usCard(box) {
    if (!box || box.firstChild) return;
    (usKept || (usKept = fetch("/api/cast?op=home&us=1").then(function (r) { if (!r.ok) throw 0; return r.json(); }))).then(function (d) {
      if (!box.isConnected || box.firstChild) return;
      var size = SMALL * 1018 / (box.parentNode.clientWidth || 354);
      box.innerHTML = '<svg viewBox="0 -7 1018 660" aria-hidden="true"><g fill="#EBB95E" stroke="#5E6F64" stroke-width="1.4" style="mix-blend-mode:multiply">' + d.lit.map(function (x) { return '<path d="' + x[1] + '"/>'; }).join("") + "</g>" + d.trips.map(function (t) { return '<g transform="translate(' + t.at[0] + " " + t.at[1] + ") scale(" + size.toFixed(4) + ') translate(0 -61)"><g data-c="' + t.color + '">' + figure(t.color, t.at[0] > 620 ? -1 : 1, true) + "</g></g>"; }).join("") + "</svg>";
      var n = document.getElementById("us-n"); if (n && d.lit.length) n.textContent = d.lit.length + " of 50 states lit. Light up yours";
      clearInterval(usTurns); usTurns = takeTurns(box);
    }).catch(function () { usKept = null; });
  }
  var usKept = null, usTurns = 0;
  var kept = null, turns = 0, phone = window.matchMedia("(max-width:640px)");
  function card(box) {
    usCard(document.getElementById("us-figs"));
    if (!box || box.firstChild) return;
    (kept || (kept = fetch("/api/cast?op=home").then(function (r) { if (!r.ok) throw 0; return r.json(); }))).then(function (d) {
      if (!box.isConnected || box.firstChild) return;
      var B = phone.matches ? [36, 62, 536, 272] : [-60, 62, 720, 272], size = SMALL * B[2] / (box.parentNode.clientWidth || (phone.matches ? 354 : 964));
      var at = {}, list = d.trips.map(function (t) { return { at: t.at, c: t.color }; }).concat(d.clubs.map(function (t) { return { at: t.at, c: CLUB }; }));
      box.innerHTML = '<svg viewBox="' + B.join(" ") + '" aria-hidden="true">' + list.map(function (t) {
        var x = (t.at[0] + 88) * 81.3101, y = (37.6 - t.at[1]) * 100, n = at[t.at] = (at[t.at] || 0) + 1;
        if (n > 3 || x < B[0] || x > B[0] + B[2] || y < B[1] + 20 || y > B[1] + B[3]) return "";
        var dir = x > 420 ? -1 : 1; if (n === 2) dir = -dir;
        return '<g transform="translate(' + f2(x + [0, 4, -4][n - 1] * size / SMALL) + " " + f2(y) + ") scale(" + size.toFixed(4) + ') translate(0 -61)"><g data-c="' + t.c + '">' + figure(t.c, dir, true) + "</g></g>";
      }).join("") + "</svg>";
      clearInterval(turns); turns = takeTurns(box);
    }).catch(function () { kept = null; });   // the map still opens the Cast Map without them
  }
  if (phone.addEventListener) phone.addEventListener("change", function () { var b = document.getElementById("cast-figs"); if (b) { b.textContent = ""; card(b); } });
  window.FlyCastMap = { card: card };
  card(document.getElementById("cast-figs"));

  var src = document.getElementById("cm-data"), mapBox = document.getElementById("cm-map");
  if (!src || !mapBox || !window.DrawnMap) return;

  /* ---------- the page ---------- */
  var D = JSON.parse(src.textContent), ONE = D.one, A = window.FlyAuth, R = {}, LAST = "tv-cast-last", WENT = "tv-cast-went", NAMED = "tv-cast-named", $ = function (id) { return document.getElementById(id); };
  function add(r) { return R[r[0]] || (R[r[0]] = { id: r[0], name: r[1], where: r[2], lat: r[3], lon: r[4], main: r[5], st: r[6] }); }
  var rivers = D.rivers.map(add), US = D.us && window.USMap, HERE = US ? "/us-cast-map" : "/cast-map", FAR = US ? 24 : 12;
  var S = { day: "", d: null, today: new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()), fresh: "" };
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function keep(k, v) { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (e) {} }
  var plus = function (d, n) { return new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10); };
  var say = function (d, o) { o.timeZone = "UTC"; return new Date(d + "T12:00:00Z").toLocaleDateString("en-US", o); };
  var wk = function (d) { return d === S.today ? "Today" : say(d, { weekday: "short" }); }, md = function (d) { return say(d, { month: "short", day: "numeric" }); };
  var full = function (d) { return d === S.today ? "Today, " + md(d) : say(d, { weekday: "long", month: "short", day: "numeric" }); };
  var the = function (n) { return (/ (Creek|Run|Brook|Kill|Falls)$/.test(n) ? "" : "the ") + n; };
  var brief = function (r) { return r.name.replace(/ River( below.*)?$/, ""); };
  function call(body) {
    var a = A && A.get(), h = {}; if (a) h.Authorization = "Bearer " + a.token; if (body) h["Content-Type"] = "application/json";
    return fetch("/api/cast" + (body ? "" : "?" + (US ? "us=1&" : "") + (a ? "me=1" : "")).replace(/[?&]$/, ""), { method: body ? "POST" : "GET", headers: h, body: body ? JSON.stringify(body) : undefined }).catch(function () { track("request_failed", { endpoint: "cast", status: "offline" }); throw new Error("The connection dropped. Try again."); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { track("request_failed", { endpoint: "cast", status: String(r.status) }); throw new Error(j.error || "Something went wrong. Try again."); } return j; });
    });
  }
  var mine = function () { return S.d ? S.d.trips.filter(function (t) { return t.you; }) : []; };
  // Who shows for the day picked: people first, then clubs.
  function going() {
    var on = function (t) { return !S.day || t.day === S.day; };
    return S.d ? S.d.trips.filter(on).concat(S.d.clubs.filter(on)) : [];
  }

  /* ---------- the map ---------- */
  var svg, map, figs, tapped = "", tapAt = [0, 0, 0], opening = 0, touch = false, pinned = null, wideNow = null, OPEN = { x0: -87.5, x1: -81.02, y0: 34.3, y1: 36.95 }, WHOLE = { x0: -88.2, x1: -80.3, y0: 33.6, y1: 37 };
  function build(list) {
    // The part of the country most trips are in, or all of it when someone is going further out.
    var out = list.some(function (t) { var r = R[t.river]; return r && (r.lon < OPEN.x0 + .1 || r.lon > OPEN.x1 - .1 || r.lat < OPEN.y0 || r.lat > OPEN.y1); });
    if (svg && (US || out === wideNow)) return;
    wideNow = out; pinned = null;
    var w = mapBox.clientWidth || 390, h = mapBox.clientHeight || 350, B = out ? WHOLE : OPEN;
    if (ONE) { var r = R[ONE.river]; B = { x0: r.lon - 1, x1: r.lon + 1, y0: r.lat - .7, y1: r.lat + .7 }; }
    var mid = (B.y0 + B.y1) / 2, tall = (B.x1 - B.x0) * .813 * h / w / 2; B = { x0: B.x0, x1: B.x1, y0: mid - tall, y1: mid + tall };   // fills the frame
    var f = US ? US.frame(w, h) : window.DrawnMap.frame(B, w, h), old = mapBox.querySelector("svg.dm"); if (old) old.remove();
    mapBox.insertAdjacentHTML("afterbegin", US ? US.markup("cm-svg", f, "Map of the United States and who is going fishing where") : window.DrawnMap.markup("cm-svg", f, ["TN", "NC", "GA"], "Map of trout rivers and who is going to them", ""));
    svg = mapBox.querySelector("svg.dm");
    // The area we cover, drawn as on the home page: what is outside it fades back.
    if (!US) svg.querySelector(".names").insertAdjacentHTML("beforebegin", '<g transform="translate(' + f.tx.toFixed(3) + " " + f.ty.toFixed(3) + ") scale(" + f.s.toFixed(5) + ')"><path class="cm-out" fill-rule="evenodd" d="M-3000-3000H6000V6000H-3000Z' + D.zone + '"/><path class="cm-zone" d="' + D.zone + '"/></g>');
    figs = document.createElementNS("http://www.w3.org/2000/svg", "g"); svg.querySelector(".z").appendChild(figs);
    map = window.DrawnMap.start(svg, f, { group: false, maxK: FAR, labelPins: true, base: US && US.base, show: US && US.show, focus: !ONE, onPin: function (id) { tapRiver(id); }, onDraw: place, blocks: held,
      onTapAt: function (e) { var two, g = e.target.closest && e.target.closest(".fg"), m = g || map.at(e.clientX, e.clientY, e.pointerType === "mouse" ? 6 : 18); two = Date.now() - tapAt[0] < 320 && Math.hypot(e.clientX - tapAt[1], e.clientY - tapAt[2]) < 32; clearTimeout(opening);
        tapAt = two ? [0, 0, 0] : [Date.now(), e.clientX, e.clientY]; tapped = two ? "" : g ? g.getAttribute("data-river") : m ? m.ids[0] : US && !ONE ? stateAt(e.clientX, e.clientY) : ""; touch = e.pointerType !== "mouse"; if (two) closer(e.clientX, e.clientY); } });
    // The sheet opens on the click that ends a tap, not before it: on a phone that click would land on the sheet and close it.
    // On a touch screen it waits a moment more, in case a second tap is coming to zoom in.
    svg.addEventListener("click", function () { var id = tapped; tapped = ""; if (!id) return; clearTimeout(opening); if (touch) opening = setTimeout(function () { tap(id); }, 280); else tap(id); });
    map.proj = f.proj; map.per = f.perDeg; map.f = f;
    if (US && ONE) { var o = f.proj(r.lon, r.lat); map.pz.set({ k: 6, x: w / 2 - o[0] * 6, y: h * .55 - o[1] * 6 }); }
  }
  function tap(id) { if (id.charAt(0) === "@") { var st = id.slice(1), g = figs.querySelector('[data-river="' + id + '"]'); if (g) toState(st); else tapState(st, map.pz.mapOf(tapAt[1], tapAt[2])); } else tapRiver(id); }

  /* ---------- the country: states that light up ---------- */
  // Which state is under a spot on the screen, or right beside it, for a finger on a coast or a small state. "@MT", or "".
  function stateAt(cx, cy) {
    var p = map.pz.mapOf(cx, cy), u = map.pz.unit(), land = svg.querySelectorAll(".us-land path"), hit = "", t = svg.createSVGPoint();
    [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8], [14, 0], [-14, 0], [0, 14], [0, -14]].some(function (o) {
      t.x = (p[0] + o[0] * u - map.f.tx) / map.f.s; t.y = (p[1] + o[1] * u - map.f.ty) / map.f.s;
      for (var i = 0; i < land.length; i++) if (land[i].isPointInFill(t)) { hit = "@" + land[i].getAttribute("data-st"); return true; }
      return false;
    });
    return hit;
  }
  var stateBox = function (st) { return svg.querySelector('.us-land [data-st="' + st + '"]').getBBox(); };
  function toState(st) {
    var b = stateBox(st), f = map.f, z = map.pz.fitZ(f.tx + b.x * f.s, f.ty + b.y * f.s, f.tx + (b.x + b.width) * f.s, f.ty + (b.y + b.height) * f.s), k = Math.max(3, Math.min(9, z.k * .8));
    map.pz.centerOn(f.tx + (b.x + b.width / 2) * f.s, f.ty + (b.y + b.height / 2) * f.s, k);
  }
  function lit() { var n = {}; if (S.d) S.d.trips.concat(S.d.clubs).forEach(function (t) { var r = R[t.river]; if (r) n[r.st] = (n[r.st] || 0) + 1; }); return n; }
  function light() {
    var n = lit(), g = svg.querySelector(".us-lit"), html = "";
    Object.keys(n).forEach(function (st) { html += '<path data-st="' + st + '" style="fill-opacity:' + (n[st] > 3 ? 1 : n[st] > 1 ? .85 : .68) + '" d="' + svg.querySelector('.us-land [data-st="' + st + '"]').getAttribute("d") + '"/>'; });
    g.innerHTML = html;
  }
  // You're on: the map goes to your state and the light spreads out from your river.
  function celebrate(t, first) {
    var r = R[t.river], n = lit(), all = Object.keys(n).length, name = US.names[r.st], f = map.f, p = f.proj(r.lon, r.lat), b = stateBox(r.st), path = svg.querySelector('.us-lit [data-st="' + r.st + '"]'), old = mapBox.querySelector(".cm-yay"); if (old) old.remove();
    mapBox.insertAdjacentHTML("beforeend", '<div class="cm-yay" role="status"><b>' + (first ? "You lit up " + esc(name) : n[r.st] + " going in " + esc(name)) + "</b><span>" + (first ? all + " of 50 states lit" : "You're one of them") + "</span></div>");
    var yay = mapBox.lastChild; setTimeout(function () { yay.classList.add("gone"); setTimeout(function () { yay.remove(); }, 500); }, 6000);
    toState(r.st); if (calm.matches || !path) return;
    var clip = document.createElementNS("http://www.w3.org/2000/svg", "clipPath"), c = document.createElementNS("http://www.w3.org/2000/svg", "circle"), far = Math.hypot(b.width, b.height) * 1.05, t0 = 0;
    clip.id = "cm-spread"; c.setAttribute("cx", (p[0] - f.tx) / f.s); c.setAttribute("cy", (p[1] - f.ty) / f.s); c.setAttribute("r", 0); clip.appendChild(c); path.parentNode.appendChild(clip); path.setAttribute("clip-path", "url(#cm-spread)");
    requestAnimationFrame(function step(now) { t0 = t0 || now + 450; var k = cl((now - t0) / 1300); c.setAttribute("r", (far * (1 - Math.pow(1 - k, 3))).toFixed(1)); if (k < 1 && path.isConnected) requestAnimationFrame(step); else path.removeAttribute("clip-path"); });
  }
  // How many states are lit, and a few that are waiting for someone. The well-known fishing states come up first, in a new order each day.
  var FISHY = "MT CO WY ID PA NY MI WI OR WA UT AR VT ME VA WV MO CA NM MN AK NH MA CT MD TN NC GA TX FL SC KY AL NJ AZ NV IA OH IL IN OK LA SD NE KS ND MS RI DE HI".split(" ");
  function meter() {
    var n = lit(), k = Object.keys(n).length, day = Date.parse(S.today) / 864e5, dark = FISHY.filter(function (s) { return !n[s]; }), top = dark.slice(0, 12), from = top.length ? day * 3 % top.length : 0, pick = top.slice(from).concat(top.slice(0, from)).slice(0, 3);
    $("cm-lit").innerHTML = "<p><b>" + k + " of 50</b> states lit</p>" + '<div class="cm-ticks" aria-hidden="true">' + FISHY.map(function (x, i) { return "<i" + (i < k ? ' class="on"' : "") + "></i>"; }).join("") + "</div>" + (pick.length ? '<div class="cm-dark">' + pick.map(function (s) { return '<button type="button" class="cm-b" data-light="' + s + '">' + "Light up " + esc(US.names[s]) + "</button>"; }).join("") + "</div>" : "<p>All 50. Every state has someone going fishing.</p>");
  }
  var lists = {};
  function stateRivers(st) { return lists[st] || (lists[st] = fetch("/api/cast?op=rivers&st=" + st).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) { return d.rivers.map(add); }).catch(function () { delete lists[st]; throw new Error("The rivers didn't load. Try again."); })); }
  function nearest(list, p, n) { return list.map(function (r) { var q = map.proj(r.lon, r.lat); return [r, Math.hypot(q[0] - p[0], q[1] - p[1])]; }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, n).map(function (x) { return x[0]; }); }
  var opts = function (l) { return l.map(function (r) { return '<button type="button" class="cm-opt" data-r="' + r.id + '">' + esc(r.name) + "<small>" + esc(r.where) + "</small></button>"; }).join(""); };
  // A state: who's going there, and its best-known rivers, or the ones nearest the tap (p, in map units) once the map is close enough for that to mean something.
  function tapState(st, p) {
    var name = US.names[st], here = going().filter(function (t) { return R[t.river].st === st; }), exact = p && apart();
    var d = sheet('<h2 tabindex="-1" autofocus>' + esc(name) + "</h2>" + (here.length ? '<ul class="cm-list">' + here.slice(0, 4).map(function (t) { return row(t); }).join("") + "</ul>" : '<p class="cm-first">' + (lit()[st] ? "Nobody that day yet." : "Nobody yet. Go first and light it up.") + "</p>") +
      '<div class="cm-pick"><p class="cm-ask">Which river?</p><div class="cm-opts"><p class="muted">Finding rivers…</p></div><div class="cm-find"><input type="search" placeholder="Another river in ' + esc(name) + '" aria-label="Another river in ' + esc(name) + '" autocomplete="off" enterkeyhint="search"></div></div>', name), box = d.querySelector(".cm-opts"), inp = d.querySelector("input");
    stateRivers(st).then(function (all) {
      var four = exact ? nearest(all, p, 5) : all.filter(function (r) { return r.main; }).sort(function (a, b) { return a.main - b.main; }); box.innerHTML = opts(four);
      inp.oninput = function () { var q = inp.value.toLowerCase().trim(); box.innerHTML = !q ? opts(four) : opts(all.map(function (r) { return [r, r.name.toLowerCase().indexOf(q)]; }).filter(function (x) { return x[1] >= 0; }).sort(function (a, b) { return !!a[1] - !!b[1] || a[0].name.length - b[0].name.length; }).slice(0, 5).map(function (x) { return x[0]; })) || '<p class="muted">That one isn\'t on the list.</p>'; };
      if (inp.value) inp.oninput();
    }).catch(function (e) { box.innerHTML = '<p class="cm-err">' + esc(e.message) + "</p>"; });
    d.addEventListener("click", function (e) { var b = e.target.closest("[data-r]"); if (b) { close(); tapRiver(b.getAttribute("data-r")); } else act(e); });
    track("form_open", { form: "cast", origin: "state" });
  }
  // From far off the people in one state stand together; closer in, each is on their own river.
  var apart = function () { var u = map.pz.unit(); return !US || !!ONE || (!!u && map.per / u > 24); }, wasApart = null;

  // Two quick taps zoom in on that spot.
  function closer(cx, cy) { var pz = map.pz, z = pz.Z, b = svg.getBoundingClientRect(), x = (cx - b.left) * pz.W / b.width, y = (cy - b.top) * pz.H / b.height, k = Math.min(FAR, z.k * 2.4); pz.animateTo({ k: k, x: x - (x - z.x) * k / z.k, y: y - (y - z.y) * k / z.k }); }
  var stands = [];   // the rivers with someone on them: { r, at, who }
  // Pins for the best-known rivers until there's room for all of them. A river with someone on it always has one.
  function pins() {
    if (US) { usPins(); return; }
    var u = map.pz.unit(), close = !!u && map.per / u > 150, on = {}, key;
    stands.forEach(function (s) { on[s.r.id] = 1; }); key = close + Object.keys(on).join();
    if (key === pinned) return; pinned = key;
    map.pins(rivers.filter(function (r) { return r.main || close || on[r.id]; }).map(function (r) { return { id: r.id, lon: r.lon, lat: r.lat, color: on[r.id] ? "#0F3D2E" : "#1D5C63", hollow: !on[r.id], label: r.name }; }));
  }
  // On the country's map: a pin for each river someone is on, and close in, the rivers around the middle of the view.
  function usPins() {
    var u = map.pz.unit(), on = {}, z = map.pz.Z, key, pin = function (r) { return { id: r.id, lon: r.lon, lat: r.lat, color: on[r.id] ? "#0F3D2E" : "#1D5C63", hollow: !on[r.id], label: r.name }; };
    if (apart()) stands.forEach(function (s) { on[s.r.id] = 1; });
    var list = stands.filter(function (s) { return on[s.r.id]; }).map(function (s) { return s.r; }), show = function (l) { key = l.map(function (r) { return r.id; }).join(); if (key !== pinned) { pinned = key; map.pins(l.map(pin)); } };
    if (ONE || !u || map.per / u < 55) { show(list); return; }
    var b = svg.getBoundingClientRect(), st = stateAt(b.left + b.width / 2, b.top + b.height / 2), mid = map.pz.mapOf(b.left + b.width / 2, b.top + b.height / 2); if (!st) { show(list); return; }
    stateRivers(st.slice(1)).then(function (all) { if (map.pz.Z.k === z.k) show(list.concat(nearest(all, mid, 40).filter(function (r) { return !on[r.id]; }))); }).catch(function () {});
  }
  var later = 0;
  function place(u) {
    if (!map) return;
    stands.forEach(function (s) { if (s.el) s.el.setAttribute("transform", "translate(" + s.at[0].toFixed(2) + " " + s.at[1].toFixed(2) + ") scale(" + u.toFixed(5) + ")"); });
    clearTimeout(later); later = setTimeout(function () { if (US && apart() !== wasApart) drawFigures(); else { names(); pins(); } }, 120);
  }
  // Room the figures and their names take, so the map's own names stay out of it.
  function held(u) {
    var b = []; stands.forEach(function (s) { var w = s.w || 0; b.push([s.at[0] + (s.dir > 0 ? 8 : -86) * u, s.at[1] - 25 * u, s.at[0] + (s.dir > 0 ? 86 : -8) * u, s.at[1] - 17 * u], [s.at[0] - 12 * u, s.at[1] - 20 * u, s.at[0] + 12 * u, s.at[1] + 20 * u], nameBox(s, s.side, w, u)); });
    return b;
  }
  function nameBox(s, side, w, u) { return [s.at[0] + (side > 0 ? 8 : -8 - w) * u, s.at[1] - 16 * u, s.at[0] + (side > 0 ? 8 + w : -8) * u, s.at[1] - u]; }
  // Each name goes on whichever side is clear of the other figures and names. With no room on either, it waits for a closer look.
  function names() {
    var u = map.pz.unit(), put = []; if (!u) return;
    var hits = function (b, s) { return stands.some(function (o) { return o !== s && b[0] < o.at[0] + 9 * u && b[2] > o.at[0] - 9 * u && b[1] < o.at[1] && b[3] > o.at[1] - 19 * u; }) || put.some(function (p) { return b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1]; }); };
    stands.forEach(function (s) {
      var t = s.el && s.el.querySelector(".nm"); s.w = 0; if (!t) return;
      var side = [s.dir, -s.dir].filter(function (d) { var b = nameBox(s, d, s.wide, u); return b[0] > 0 && b[2] < map.pz.W && !hits(b, s); })[0];
      t.style.display = side ? "" : "none"; if (!side) return;
      s.side = side; s.w = s.wide; put.push(nameBox(s, side, s.w, u)); t.setAttribute("x", side * 9); t.style.textAnchor = side > 0 ? "start" : "end";
    });
  }
  function drawFigures() {
    var by = {}, split = (wasApart = apart()); stands = [];
    (ONE ? [ONE] : going()).forEach(function (t) { var r = R[t.river], k = r && (split ? r.id : "@" + r.st); if (r) (by[k] = by[k] || []).push(t); });
    Object.keys(by).forEach(function (id) { var r = R[by[id][0].river]; stands.push({ id: by[id].every(function (t) { return t.river === r.id; }) ? r.id : id, r: r, who: by[id], at: map.proj(r.lon, r.lat) }); });
    if (US) svg.classList.toggle("far", !split);
    figs.textContent = "";
    stands.sort(function (a, b) { return a.at[1] - b.at[1]; }).forEach(function (s) {
      var you = s.who.filter(function (t) { return t.you; }), shown = you.concat(s.who.filter(function (t) { return !t.you; })).slice(0, 3), n = s.who.length, g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      // Face inward, away from the edge; two people cast away from each other.
      s.dir = s.at[0] > map.pz.W * .62 ? -1 : 1;
      var label = n > 1 ? n + " going" : s.who[0].you ? "You" : s.who[0].club ? "Club trip" : s.who[0].name || ""; if (label.length > 13) label = label.slice(0, 12) + "…";
      s.side = s.dir; s.wide = label.length * 7.6 + 6;
      g.setAttribute("class", "fg"); g.setAttribute("data-river", s.id);
      g.innerHTML = (split ? '<rect x="-20" y="-30" width="40" height="44" fill="transparent"/>' : '<rect x="-11" y="-24" width="22" height="26" fill="transparent"/>') + shown.map(function (t, i) { var dir = i === 1 ? -s.dir : s.dir, c = t.club ? CLUB : t.color; return '<g transform="translate(' + (n > 1 ? [4, -4, 0][i] * s.dir : 0) + ' -4) scale(' + SMALL + ') translate(0 -61)"><g data-c="' + c + '"' + (t.you ? " data-you" : "") + ">" + figure(c, dir, true) + "</g></g>"; }).reverse().join("") +
        (label ? '<text class="nm" x="' + s.dir * 9 + '" y="-5" style="fill:' + (n > 1 ? "#0F3D2E" : s.who[0].club ? CLUB : s.who[0].color) + ";text-anchor:" + (s.dir > 0 ? "start" : "end") + '">' + esc(label) + "</text>" : "") + '<text class="rn" y="17">' + (split ? esc(brief(s.r)) : "") + "</text>";
      figs.appendChild(g); s.el = g;
      // Your own figure can be picked up and put on another river; the day stays the same.
      if (you.length && !ONE) { g.classList.add("own"); draggable(g, you[0]); }
    });
    names(); pinned = null; pins(); map.redraw();
  }

  if (ONE) { build([]); drawFigures(); takeTurns(mapBox); friend(); return; }

  /* ---------- the days, and who is going ---------- */
  function days() {
    var has = {}; if (S.d) S.d.trips.concat(S.d.clubs).forEach(function (t) { has[t.day] = 1; });
    var list = [0, 1, 2, 3, 4, 5, 6].map(function (n) { return plus(S.today, n); }); Object.keys(has).sort().forEach(function (d) { if (list.indexOf(d) < 0) list.push(d); });
    $("cm-days").innerHTML = '<button type="button" class="cm-day" data-day="" aria-pressed="' + !S.day + '">All<small>days</small></button>' + list.slice(0, 21).map(function (d) { return '<button type="button" class="cm-day' + (has[d] ? " has" : "") + '" data-day="' + d + '" aria-pressed="' + (S.day === d) + '" aria-label="' + full(d) + (has[d] ? ", someone is going" : "") + '">' + wk(d) + "<small>" + md(d) + "</small></button>"; }).join("");
  }
  $("cm-days").addEventListener("click", function (e) { var b = e.target.closest("[data-day]"); if (!b) return; S.day = b.getAttribute("data-day"); var x = $("cm-days").scrollLeft; draw(); $("cm-days").scrollLeft = x; track("cast_day"); });
  function face(t) {
    if (t.club) return '<span class="cm-av" style="background:' + CLUB + '" aria-hidden="true">' + esc(Array.from(t.club)[0].toUpperCase()) + "</span>";
    var inside = t.member && t.member.photo ? '<img src="' + esc(t.member.photo) + '" alt="">' : esc(t.name ? Array.from(t.name)[0].toUpperCase() : "?");
    return t.member ? '<button type="button" class="cm-av" style="background:' + t.color + '" data-member="' + esc(t.member.id) + '" aria-label="' + esc(t.name) + "'s profile\">" + inside + "</button>" : '<span class="cm-av" style="background:' + t.color + '" aria-hidden="true">' + inside + "</span>";
  }
  function row(t, noRiver) {
    var r = R[t.river], who = t.club ? '<a href="' + esc(t.url) + '">' + esc(t.club) + "</a>" : esc(t.you ? "You" : t.name || "Someone"), at = mine().some(function (m) { return m.day === t.day && m.river === t.river; });
    var act = t.club ? '<a class="cm-b" style="display:grid;place-items:center;text-decoration:none" href="' + esc(t.url) + '">Open</a>' : t.you ? "" : t.company && !at ? '<button type="button" class="cm-b" data-in="' + esc(t.river + "|" + t.day) + '">I\'m in</button>' : "";
    return '<li class="cm-row">' + face(t) + "<span><b>" + (noRiver ? who : esc(r ? r.name : t.water)) + '</b><span class="muted">' + (noRiver ? full(t.day) : who + ", " + full(t.day)) + "</span></span>" + act + (t.id && !t.you ? '<button type="button" class="cm-b" data-off="' + esc(t.id) + '">Take off</button>' : "") + "</li>";
  }
  function dots(on) { return '<fieldset class="cm-cols" aria-label="Your color">' + D.colors.map(function (c, i) { return '<label><input type="radio" name="c" value="' + c + '" aria-label="Color ' + (i + 1) + '"' + (c === on ? " checked" : "") + '><i style="background:' + c + '"></i></label>'; }).join("") + "</fieldset>"; }
  function below() {
    var my = mine(), rest = going().filter(function (t) { return !t.you; }), html = "", went = read(WENT);
    if (went && went.day < S.today && plus(went.day, 8) > S.today && R[went.river]) html += '<div class="cm-how"><span>How was ' + esc(the(R[went.river].name)) + '? <a href="/forum?new=1&amp;cat=rivers&amp;title=' + encodeURIComponent(R[went.river].name + ", " + md(went.day)) + '" data-went="1">Tell people</a></span><button type="button" data-went="0" aria-label="Close">×</button></div>';
    // Once you're on: where and when, one button, and everything else behind Change (Edward: "too much info should be simpler").
    html += my.map(function (t, i) {
      var r = R[t.river], n = S.d.trips.filter(function (x) { return !x.you && x.river === t.river && x.day === t.day; }), other = n.length > 1 ? ", with " + n.length + " others" : n.length ? ", with " + esc(n[0].name || "someone else") : "", won = US && lit()[r.st] === 1;
      if (i) return '<div class="cm-row cm-more"><span><b>' + esc(r.name) + '</b><span class="muted">' + full(t.day) + other + '</span></span><button type="button" class="cm-b" data-edit="' + esc(t.id) + '">Change</button></div>';
      return '<section class="cm-mine"><div><h2>' + (won ? "You lit up " + esc(US.names[r.st]) : "You're going to " + esc(the(r.name))) + '</h2><p class="muted">' + (won ? esc(r.name) + ", " : "") + full(t.day) + other + '</p></div><button type="button" class="cta" data-send="' + esc(t.id) + '">Text it to a friend</button><p class="cm-two"><button type="button" data-edit="' + esc(t.id) + '">Change</button><button type="button" data-more="1">Add another day</button></p></section>';
    }).join("");
    html += '<ul class="cm-list">' + (rest.length ? (my.length ? "<li><h2>Also going out</h2></li>" : "") + rest.map(function (t) { return row(t); }).join("") : my.length || !S.d ? "" : '<li class="cm-row"><span></span><span class="muted">' + (S.day ? "Nobody has said yet for " + full(S.day) + "." : "Nobody has said yet.") + " Go first, and text it to a friend.</span></li>") + "</ul>";
    $("cm-below").innerHTML = html;
    $("cm-go").hidden = !!my.length;
  }
  function tray() {
    var t = mapBox.querySelector(".cm-tray"), want = S.d && !mine().length;
    if (!want) { if (t) t.remove(); return; }
    if (t) return;
    t = document.createElement("button"); t.type = "button"; t.className = "cm-tray"; t.innerHTML = small(color()) + (US ? "<span>Drag me to your state,<br>or tap it</span>" : "<span>Drag me to a river,<br>or tap one</span>"); mapBox.appendChild(t); draggable(t);
  }
  // Your color is picked for you the first time; the dots behind Change set another.
  var luck = D.colors[Math.floor(Math.random() * D.colors.length)];
  function color() { return (S.d && S.d.me && S.d.me.color) || read("tv-cast-color") || luck; }
  function draw() { days(); build(going()); if (US) { light(); meter(); } drawFigures(); below(); tray(); }
  function load() {
    return call().then(function (d) { var was = US && S.fresh ? lit() : null, r; (d.rivers || []).forEach(add); S.d = d; S.today = d.today; if (S.day && S.day < d.today) S.day = ""; draw(); r = was && mine().filter(function (t) { return t.river === S.fresh; })[0]; if (r) celebrate(r, !was[R[r.river].st]); var y = S.fresh && mapBox.querySelector("[data-you]"); S.fresh = ""; if (y) { busy = false; cast(y); } });
  }

  $("cm-below").addEventListener("click", act);
  if (US) $("cm-lit").addEventListener("click", function (e) { var b = e.target.closest("[data-light]"); if (b) tapState(b.getAttribute("data-light")); });
  function act(e) {
    var b = e.target.closest("button,a"); if (!b) return; var v = function (k) { return b.getAttribute("data-" + k); };
    if (v("in")) { var p = v("in").split("|"); track("cast_join", { origin: "map" }); b.disabled = true; save({ river: p[0], day: p[1], color: color(), company: true, named: read(NAMED) !== "no" }).then(function (ok) { b.disabled = false; if (ok) placed(); }).catch(function (x) { b.disabled = false; window.alert(x.message); }); }
    else if (v("member")) { var t = S.d.trips.filter(function (x) { return x.member && x.member.id === v("member"); })[0]; close(); A.profile().then(function (P) { P.card(t.member, { origin: "cast", admin: S.d.me && S.d.me.admin }); }); }
    else if (v("send")) send(v("send"));
    else if (v("more")) form();
    else if (v("edit")) { var m = mine().filter(function (x) { return x.id === v("edit"); })[0]; form(m.river, m.day, m); }
    else if (v("off")) { b.disabled = true; call({ op: "remove", id: v("off") }).then(function () { var w = read(WENT); if (w && w.id === v("off")) keep(WENT, null); track("cast_remove"); close(); return load(); }).catch(function (x) { b.disabled = false; window.alert(x.message); }); }
    else if (v("went")) { keep(WENT, null); if (v("went") === "0") below(); else track("cast_report"); }
  }
  function send(id) {
    var t = mine().filter(function (x) { return x.id === id; })[0], url = location.origin + "/cast-map/" + id, text = (US && lit()[R[t.river].st] === 1 ? "I lit up " + US.names[R[t.river].st] + " on the US Cast Map. " : "") + "I'm going to " + the(R[t.river].name) + " " + (t.day === S.today ? "today" : say(t.day, { weekday: "long" }) + ", " + md(t.day)) + ". Want to come?";
    if (navigator.share) { navigator.share({ text: text, url: url }).then(function () { track("share", { method: "sheet", content_type: "cast" }); }).catch(function () {}); return; }
    var done = function (ok) { var b = document.querySelector((dlg ? ".cm-d " : "") + '[data-send="' + id + '"]'); if (b) b.textContent = ok ? "Link copied" : url; };
    if (navigator.clipboard) navigator.clipboard.writeText(text + " " + url).then(function () { track("share", { method: "copy", content_type: "cast" }); done(true); }, function () { done(false); }); else done(false);
  }

  /* ---------- the form ---------- */
  var dlg = null;
  function close() { if (dlg) dlg.close(); }
  function sheet(html, label) {
    close(); var d = document.createElement("dialog"); d.className = "cm-d"; d.setAttribute("aria-label", label); d.innerHTML = '<button type="button" class="x" aria-label="Close">×</button>' + html; document.body.appendChild(d); dlg = d;
    d.addEventListener("close", function () { d.remove(); if (dlg === d) dlg = null; }); d.querySelector(".x").onclick = close; d.addEventListener("click", function (e) { if (e.target === d) close(); });
    d.showModal(); return d;
  }
  function placed() { close(); scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" }); }
  var last5 = null;
  // Today, tomorrow, and the weekend coming; any other day is one more tap.
  function nearDays() {
    if (last5 && last5[0] === S.today) return last5;
    var near = [0, 1]; for (var i = 2; i < 9 && near.length < 4; i++) if ([0, 6].indexOf(new Date(plus(S.today, i) + "T12:00:00Z").getUTCDay()) >= 0) near.push(i);
    return (last5 = near.map(function (n) { return plus(S.today, n); }));
  }
  var DATE = function () { return '<div class="cm-date" hidden><input type="date" id="cm-date" aria-label="Day" min="' + S.today + '" max="' + plus(S.today, D.ahead) + '"></div>'; };
  function openDate(i) { i.parentNode.hidden = false; i.focus(); try { i.showPicker(); } catch (x) {} }
  // A river: who's going, and the days. The tap on a day puts you on the map; everything else can wait until after.
  function tapRiver(id) {
    var here = going().filter(function (t) { return t.river === id; }), on = {}; mine().forEach(function (t) { if (t.river === id) on[t.day] = 1; });
    var d = sheet('<h2 tabindex="-1" autofocus>' + esc(R[id].name) + "</h2>" + (here.length ? '<ul class="cm-list">' + here.map(function (t) { return row(t, true); }).join("") + "</ul>" : "") +
      '<div class="cm-pick"><p class="cm-ask">When are you going?</p><div class="cm-when" id="cm-when">' + nearDays().map(function (x) { return '<button type="button" class="cm-day" data-w="' + x + '" aria-pressed="' + !!on[x] + '">' + wk(x) + "<small>" + md(x) + "</small></button>"; }).join("") + '<button type="button" class="cm-day" data-w="">Other<small>day</small></button></div>' + DATE() + '<button type="button" class="cta" id="cm-dgo" hidden></button>' +
      '<p class="cm-err" role="alert"></p><label class="cm-sw"><input type="checkbox" id="cm-nm"' + (read(NAMED) !== "no" ? " checked" : "") + '> Show my first name</label><p class="muted" id="cm-say"></p></div>', R[id].name);
    var el = function (q) { return d.querySelector(q); }, i = el("#cm-date"), nm = el("#cm-nm");
    function go(day, b) {
      if (d.busy) return; d.busy = true; el(".cm-err").textContent = ""; if (b) b.setAttribute("aria-pressed", "true");
      save({ river: id, day: day, color: color(), company: true, named: nm.checked }).then(function (ok) { d.busy = false; if (ok) placed(); else if (b) b.setAttribute("aria-pressed", "false"); }).catch(function (x) { d.busy = false; if (b) b.setAttribute("aria-pressed", "false"); el(".cm-err").textContent = x.message; });
    }
    function say() { promise(el("#cm-say"), nm.checked); } say(); nm.onchange = function () { keep(NAMED, nm.checked ? "yes" : "no"); say(); };
    d.addEventListener("click", function (e) { var b = e.target.closest("[data-w]"); if (!b) { act(e); return; } if (b.getAttribute("data-w")) go(b.getAttribute("data-w"), b); else openDate(i); });
    var dgo = el("#cm-dgo"); i.onchange = function () { var ok = this.value >= S.today && this.value <= this.max; dgo.hidden = !ok; if (ok) dgo.textContent = "I'm going " + full(this.value); }; dgo.onclick = function () { go(i.value); };
    track("form_open", { form: "cast", origin: "river" });
  }
  function promise(p, named) { p.innerHTML = (named ? "Anyone can see your first name, the river and the day." : "Anyone can see the river and the day.") + "<br>It comes off when the day is over."; }
  var spot = null, asking = 0;
  function form(river, day, old, near3) {
    if (!old && river && !near3) { tapRiver(river); return; }
    var s = { river: river || "", day: day || S.day || "", color: color(), company: old ? old.company : true, named: old ? old.named : true, q: "" }, last = read(LAST);
    var near = nearDays();
    if (!s.day) s.day = near.filter(function (d) { return new Date(d + "T12:00:00Z").getUTCDay() === 6; })[0] || near[0]; if (!old) s.river = "";
    function choices() {
      var q = s.q.toLowerCase().trim(), seen = {}, out = [], add = function (id, why) { if (R[id] && !seen[id]) { seen[id] = 1; out.push([R[id], why]); } };
      if (q && US) return s.hits || [];
      if (q) { rivers.map(function (r) { var n = r.name.toLowerCase(), i = n.indexOf(q); return [r, i === 0 ? 0 : i > 0 && n[i - 1] === " " ? 1 : i > 0 ? 2 : r.where.toLowerCase().indexOf(q) === 0 ? 3 : 9]; }).filter(function (x) { return x[1] < 9; }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, 5).forEach(function (x) { add(x[0].id, x[0].where); }); return out; }
      (near3 || []).forEach(function (id) { add(id, R[id].where); });
      if (s.river) add(s.river, last === s.river ? "Last time" : R[s.river].where);
      if (spot && US) return s.spots || [];
      if (spot) { rivers.map(function (r) { return [r, Math.hypot((r.lon - spot[0]) * .813, r.lat - spot[1]) * 69]; }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, 5).forEach(function (x) { add(x[0].id, Math.round(x[1]) + " miles"); }); return out.slice(0, 5); }
      if (last) add(last, "Last time");
      S.d && S.d.trips.forEach(function (t) { if (out.length < 3 && !t.you) add(t.river, "Someone's going"); });
      (US ? ["mt.madison-river", "tellico", "pa.penns-creek"] : ["tellico", "hiwassee", "clinch"]).forEach(function (id) { if (out.length < 3) add(id, R[id].where); });
      return out.slice(0, 3);
    }
    var d = sheet('<form novalidate><h2 tabindex="-1" autofocus>Where to?</h2><div class="cm-opts" id="cm-opts"></div><div class="cm-find"><input id="cm-q" type="search" placeholder="Another river" aria-label="Another river" autocomplete="off" enterkeyhint="search"><button type="button" class="cm-b" id="cm-near">Near me</button></div><p class="cm-err" role="alert"></p>' + (!old ? "" : '<h2>When?</h2><div class="cm-when" id="cm-when"></div>' + DATE() + dots(s.color) +
      '<div><label class="cm-sw"><input type="checkbox" id="cm-co"' + (s.company ? " checked" : "") + '> Happy to have company</label><label class="cm-sw"><input type="checkbox" id="cm-nm"' + (s.named ? " checked" : "") + '> Show my first name</label></div><button class="cta" type="submit">Save</button><p class="cm-two"><button type="button" data-send="' + esc(old.id) + '">Text it to a friend</button><button type="button" data-off="' + esc(old.id) + '">Take me off</button></p><p class="muted" id="cm-say"></p>') + "</form>", "I'm going fishing");
    var el = function (q) { return d.querySelector(q); }, err = el(".cm-err");
    function rows() { var l = choices(); el("#cm-opts").innerHTML = l.map(function (x) { return '<button type="button" class="cm-opt" data-r="' + x[0].id + '" aria-pressed="' + (x[0].id === s.river) + '">' + esc(x[0].name) + "<small>" + esc(x[1]) + "</small></button>"; }).join("") || '<p class="muted">That one isn\'t on the map.</p>'; }
    function when() {
      var other = near.indexOf(s.day) < 0;
      el("#cm-when").innerHTML = near.map(function (x) { return '<button type="button" class="cm-day" data-w="' + x + '" aria-pressed="' + (x === s.day) + '">' + wk(x) + "<small>" + md(x) + "</small></button>"; }).join("") + '<button type="button" class="cm-day" data-w="" aria-pressed="' + other + '">' + (other ? wk(s.day) + "<small>" + md(s.day) + "</small>" : "Other<small>day</small>") + "</button>";
    }
    rows();
    el("#cm-opts").onclick = function (e) { var b = e.target.closest("[data-r]"); if (b && !old) { close(); tapRiver(b.getAttribute("data-r")); } else if (b) { s.river = b.getAttribute("data-r"); s.q = el("#cm-q").value = ""; if (US) spot = null; err.textContent = ""; rows(); } };
    el("#cm-q").oninput = function () {
      s.q = this.value; if (!US || s.q.trim().length < 2) { s.hits = []; if (!US || !s.q.trim()) rows(); return; }
      var q = s.q; clearTimeout(asking); asking = setTimeout(function () { fetch("/api/cast?op=rivers&q=" + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(function (x) { if (s.q !== q) return; s.hits = x.rivers.map(add).map(function (r) { return [r, r.where]; }); rows(); }).catch(function () { err.textContent = "The search didn't go through. Try again."; }); }, 160);
    };
    el("#cm-q").onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); var b = s.q && el("[data-r]"); if (b) b.click(); } };
    el("#cm-near").onclick = function () {
      if (!navigator.geolocation) { err.textContent = "This browser can't share your location."; return; }
      var b = this; b.textContent = "Finding…";   // used here to sort the list, and sent nowhere
      navigator.geolocation.getCurrentPosition(function (p) { spot = [p.coords.longitude, p.coords.latitude]; b.textContent = "Near me"; s.q = el("#cm-q").value = ""; if (US) usNear(); else rows(); }, function () { b.textContent = "Near me"; err.textContent = "Your location didn't come through. Search for the river instead."; }, { timeout: 8000, maximumAge: 6e5 });
    };
    // The state is worked out here from the map, so where you are stays on your phone on the country's map too.
    function usNear() {
      var p = map.proj(spot[0], spot[1]), c = map.pz.screenOf(p[0], p[1]), st = stateAt(c[0], c[1]); if (!st) { spot = null; err.textContent = "That's outside the 50 states. Search for a river instead."; return; }
      stateRivers(st.slice(1)).then(function (all) { s.spots = all.map(function (r) { return [r, Math.hypot((r.lon - spot[0]) * Math.cos(spot[1] / 57.3), r.lat - spot[1]) * 69]; }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, 5).map(function (x) { return [x[0], Math.round(x[1]) + " miles"]; }); rows(); }).catch(function (e) { err.textContent = e.message; });
    }
    track("form_open", { form: "cast", origin: old ? "change" : "button" });
    if (!old) { el("form").onsubmit = function (e) { e.preventDefault(); }; return; }
    d.querySelector(".cm-two").onclick = act;
    var say = function () { promise(el("#cm-say"), el("#cm-nm").checked); }; when(); say(); el("#cm-nm").onchange = say;
    el("#cm-when").onclick = function (e) {
      var b = e.target.closest("[data-w]"), i = el("#cm-date"); if (!b) return;
      if (b.getAttribute("data-w")) { s.day = b.getAttribute("data-w"); i.parentNode.hidden = true; when(); return; }
      openDate(i);
    };
    el("#cm-date").onchange = function () { if (this.value >= S.today) { s.day = this.value; when(); } };
    el("form").onsubmit = function (e) {
      e.preventDefault(); err.textContent = "";
      if (!s.river) { err.textContent = "Pick a river first."; return; }
      s.color = el("[name=c]:checked").value; s.company = el("#cm-co").checked; s.named = el("#cm-nm").checked;
      var go = el("[type=submit]"), was = go.textContent; go.disabled = true;
      save(s, old).then(function (ok) { go.disabled = false; if (ok) placed(); }).catch(function (x) { go.disabled = false; go.textContent = was; err.textContent = x.message; });
    };
  }
  // Signing in comes last, after the river and the day are picked, and nothing picked is lost. Changing the day of a trip moves it.
  function save(s, old) {
    return A.ask("Sign in with Google to put yourself on the map. Anyone can see " + (s.named ? "your first name, " : "") + "the river and the day.", true).then(function (ok) {
      var a = A.get(); if (!ok || !a || !a.user || !a.user.google) return false;
      return call({ op: "save", river: s.river, day: s.day, color: s.color, company: s.company, named: s.named }).then(function (r) {
        keep(LAST, s.river); keep("tv-cast-color", s.color); keep(WENT, { id: r.id, river: s.river, day: s.day });
        track("cast_save", { kind: old ? "edit" : "new", named: s.named ? "yes" : "no" });
        return (old && old.day !== s.day ? call({ op: "remove", id: old.id }) : Promise.resolve()).then(function () { if (S.d) { S.day = ""; S.fresh = s.river; return load(); } }).then(function () { return true; });
      });
    });
  }
  $("cm-add").onclick = function () { form(); };

  /* ---------- dragging the figure on, or from one river to another ---------- */
  // trip: the one being moved, when `t` is your own figure on the map. A drop between rivers offers the three nearest.
  function draggable(t, trip) {
    var ghost = null, aim = null, from = null, ring = null, tag = null, over = "", dragged = 0, own = trip ? t.querySelector("[data-you]").parentNode : t, hue = function () { return trip ? trip.color : color(); };
    function move(e) {
      var y = e.clientY - 30, best = null, bd = 34;   // the figure stands above the finger, so it isn't hidden
      ghost.style.transform = "translate(" + (e.clientX - 46) + "px," + (y - 65) + "px)";
      map.marks().forEach(function (m) { var p = map.pz.screenOf(m.x, m.y), d = Math.hypot(p[0] - e.clientX, p[1] - y); if (d < bd) { bd = d; best = m; } });
      if (US && !best) {   // over the country: the state under the figure
        var at = stateAt(e.clientX, y), was = svg.querySelector(".us-land .aim"); if (at !== over) { over = at; if (was) was.classList.remove("aim"); if (at) svg.querySelector('.us-land [data-st="' + at.slice(1) + '"]').classList.add("aim"); tag.textContent = at ? US.names[at.slice(1)] : ""; tag.hidden = !at; }
      }
      if (best === aim) return; aim = best; if (ring) ring.remove(); ring = null;
      if (aim || !US) { tag.textContent = aim ? R[aim.ids[0]].name : ""; tag.hidden = !aim; } over = "";
      if (aim) { ring = document.createElementNS("http://www.w3.org/2000/svg", "circle"); ring.setAttribute("class", "aim"); ring.setAttribute("r", 13); aim.el.appendChild(ring); }
    }
    t.onpointerdown = function (e) { if (e.button || !e.isPrimary) return; e.stopPropagation(); from = [e.clientX, e.clientY]; t.setPointerCapture(e.pointerId); };
    t.onpointermove = function (e) {
      if (!from || (!ghost && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 8)) return;
      if (!ghost) {
        ghost = document.createElementNS("http://www.w3.org/2000/svg", "svg"); ghost.id = "cm-ghost"; ghost.setAttribute("viewBox", "-46 -4 190 96"); ghost.innerHTML = '<g transform="translate(0 61) scale(.5) translate(0 -61)">' + figure(hue(), 1, true) + "</g>"; document.body.appendChild(ghost); own.style.visibility = "hidden";
        tag = document.createElement("div"); tag.className = "cm-aim"; tag.hidden = true; mapBox.appendChild(tag);
      }
      move(e);
    };
    function drop(e) {
      var hit = aim, was = ghost, b = mapBox.getBoundingClientRect(), y = e.clientY - 30; from = null; [ghost, ring, tag].forEach(function (x) { if (x) x.remove(); }); ghost = aim = ring = tag = null; own.style.visibility = "";
      if (!was) return; dragged = Date.now(); if (US) svg.querySelectorAll(".us-land .aim").forEach(function (x) { x.classList.remove("aim"); }); over = ""; if (e.type !== "pointerup") return;
      if (hit && trip) { if (hit.ids[0] !== trip.river) { track("cast_drag"); save({ river: hit.ids[0], day: trip.day, color: trip.color, company: trip.company, named: trip.named }, trip).catch(function (x) { window.alert(x.message); }); } return; }
      if (!hit && (e.clientX < b.left || e.clientX > b.right || y < b.top || y > b.bottom)) return;
      if (US && !hit) {
        var st = stateAt(e.clientX, y), q = map.pz.mapOf(e.clientX, y); if (!st) return; track("cast_drag"); st = st.slice(1);
        if (!trip) { setTimeout(function () { tapState(st, q); }, 30); return; }
        stateRivers(st).then(function (all) { var l = nearest(all, q, 3).map(function (r) { return r.id; }); form(l[0], trip.day, trip, l); }).catch(function (x) { window.alert(x.message); }); return;
      }
      var p = map.pz.mapOf(e.clientX, y), near = hit ? null : rivers.map(function (r) { var q = map.proj(r.lon, r.lat); return [r.id, Math.hypot(q[0] - p[0], q[1] - p[1])]; }).sort(function (a, c) { return a[1] - c[1]; }).slice(0, 3).map(function (x) { return x[0]; });
      track("cast_drag"); setTimeout(function () { if (trip) form(near[0], trip.day, trip, near); else form(hit && hit.ids[0], "", null, near); }, 30);
    }
    t.onpointerup = drop; t.onpointercancel = drop; t.onclick = function (e) { e.stopPropagation(); if (Date.now() - dragged > 400) { if (trip) tapRiver(trip.river); else form(); } };
    t.addEventListener("touchmove", function (e) { if (from) e.preventDefault(); }, { passive: false });   // the page stays put while the figure moves
  }

  mapBox.insertAdjacentHTML("beforeend", '<div class="cm-zoom"><button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button></div>');
  mapBox.querySelector(".cm-zoom").onclick = function (e) { var b = e.target.closest("button"); if (b) map.pz.zoomStep(b.nextSibling ? 1.8 : 1 / 1.8); };
  draw();
  takeTurns(mapBox, function () { return dlg; });
  (A ? A.ready : Promise.resolve()).then(load).catch(function (e) { $("cm-below").innerHTML = '<p class="cm-err" role="alert">' + esc(e.message) + "</p>"; });
  // Signing in or out on this page changes which trips are yours.
  if (A) A.on(function () { if (!dlg) load().catch(function () {}); });

  /* ---------- the page a friend gets ---------- */
  function friend() {
    var b = $("cm-in"), err = $("cm-err");
    track("cast_invite_view");
    b.onclick = function () {
      err.textContent = ""; b.disabled = true; track("cast_join", { origin: "invite" });
      save({ river: ONE.river, day: ONE.day, color: read("tv-cast-color") || D.colors.filter(function (c) { return c !== ONE.color; })[Math.floor(Math.random() * (D.colors.length - 1))], company: true, named: read(NAMED) !== "no" }).then(function (ok) { if (ok) location.href = HERE; else b.disabled = false; }).catch(function (e) { b.disabled = false; err.textContent = e.message; });
    };
  }
})();

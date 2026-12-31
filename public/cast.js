// The little angler by the live count (public/live.js): a silhouette whose rod swings between 10 and 2 o'clock while the
// line rolls out ahead and behind. The rod and line are worked out for each frame; the body is drawn in src/club.html.
// window.flyCast(n) shows the angler, plays a cast whose last unfurling uncovers "n online", and fades it all out;
// window.flyCast.at(seconds) draws one moment.
(function () {
  "use strict";
  var arm = document.getElementById("cast-arm"), rod = document.getElementById("cast-rod"), line = document.getElementById("cast-line"), body = document.getElementById("cast-body"),
    box = document.getElementById("live"), label = document.getElementById("live-n");
  // When the angler is there: "join" only for a cast each time someone comes on, "always" all the time, "off" never.
  var SHOW = "join";
  if (!arm || SHOW === "off") return;
  var HOLD = 2400;   // how long the number stays once it is out, in milliseconds
  // The angler is 33 units tall. The rod is near true to scale (9 ft to 6 ft would be 50); the line is long so the loop shows at this size and reaches out over the menu.
  var ROD = 43, LINE = 230, STOP = Math.PI / 3;   // STOP: an hour hand at 10 or 2 is 60 degrees off straight up
  // Each swing eases in and out. The line starts to roll out before the rod has stopped, and the next swing starts before the
  // line is quite straight, so nothing ever halts. Sides: -1 is 10 o'clock (behind), 1 is 2 o'clock (ahead).
  var SWING = .68, ROLL = 1, LEAD = .34, OVERLAP = .16;
  var swings = [], rolls = [{ t: 0, d: 1, side: 1, from: 1, to: 1 }], t0 = .3;
  [-1, 1].forEach(function (side, i, all) {
    var last = i === all.length - 1;
    swings.push({ t: t0, side: side });
    rolls.push({ t: t0 + SWING - LEAD, d: last ? 1.35 : ROLL, side: side, from: 0, to: 1 });
    t0 += SWING - LEAD + ROLL - OVERLAP;
  });
  var end = rolls[rolls.length - 1], TOTAL = end.t + end.d;
  var clamp = function (p) { return p < 0 ? 0 : p > 1 ? 1 : p; };
  var ease = function (p) { return p * p * p * (p * (6 * p - 15) + 10); };
  // Steady through the middle, soft at both ends.
  var glide = function (p) { var i = .3, o = .22, v = 1 / (1 - (i + o) / 2); return p < i ? v * p * p / (2 * i) : p > 1 - o ? 1 - v * (1 - p) * (1 - p) / (2 * o) : v * (p - i / 2); };
  function pose(t) {   // the rod at one moment
    var side = 1, bend = 0;
    swings.forEach(function (s) {
      var u = t - s.t, p = Math.pow(clamp(u / SWING), 1.15);   // a touch slower to load than to stop
      if (u <= 0) return;
      side = s.side * (2 * ease(p) - 1); bend = s.side * 16 * p * p * (1 - p) * (1 - p);
      // Once stopped, the tip runs on a little and settles.
      u -= SWING * .9;
      if (u > 0) bend -= s.side * .13 * (1 - Math.exp(-14 * u)) * Math.exp(-5.5 * u) * Math.cos(15 * u);
    });
    // The hand stays in front of the face, the loaded rod's tip trails it, and the whole body leans into the cast.
    var a = side * STOP, lag = a - bend * .42, lean = side * .04, hx = 22 + side * 2.5 + lean * 27, hy = 32.5 - (1 - side * side) * 1.5 + side * .8;
    return { side: side, lean: lean, a: a, hx: hx, hy: hy, x: hx + Math.sin(lag) * ROD * .97, y: hy - Math.cos(lag) * ROD * .97 };
  }
  var f = function (n) { return n.toFixed(2); };
  function at(t) {
    if (!(t >= 0 && t < TOTAL)) t = TOTAL;
    var o = pose(t), r = rolls[0], i;
    for (i = 1; i < rolls.length; i++) if (t >= rolls[i].t) r = rolls[i];
    // During the first half of a swing the line is still straight out on the other side, which is this roll at zero.
    var roll = r.from + (r.to - r.from) * glide(clamp((t - r.t) / r.d)), n = LINE * roll, h = 15 * Math.pow(Math.sin(Math.PI * clamp(roll)), .8), c = Math.min(h * .75, n, LINE - n);
    body.setAttribute("transform", "rotate(" + f(o.lean * 57.3) + " 15 60)");
    arm.setAttribute("d", "M" + f(15.5 + o.lean * 23) + " 36.5L" + f(18.5 + o.side * 1.2 + o.lean * 20) + " " + f(39.5 - o.side * .3) + "L" + f(o.hx) + " " + f(o.hy));
    rod.setAttribute("d", "M" + f(o.hx - Math.sin(o.a) * 2) + " " + f(o.hy + Math.cos(o.a) * 2) + "Q" + f(o.hx + Math.sin(o.a) * ROD * .55) + " " + f(o.hy - Math.cos(o.a) * ROD * .55) + " " + f(o.x) + " " + f(o.y));
    // A lift of the tip travels down the line like a wave: a point further out is where the tip was a moment ago.
    // Straight out it sags a little toward the end; a rolling loop pulls it tight.
    var sag = 6 * Math.pow(Math.cos(Math.PI * clamp(roll)), 2);
    var height = function (s) { return pose(t - s / LINE * .28).y + sag * s * s / LINE / LINE; };
    var x = function (s) { return o.x + r.side * (s < n ? s : 2 * n - s); };
    var pts = [[o.x, o.y]], s, k, u, d;
    for (k = 1; k <= 6 && n - c > .5; k++) { s = (n - c) * k / 6; pts.push([x(s), height(s)]); }
    for (k = 1; k < 8 && c > .05; k++) {   // the nose of the loop: half an oval, blending the two legs' heights
      u = Math.PI * k / 8; s = n - c + 2 * c * k / 8;
      pts.push([o.x + r.side * (n - c + Math.sin(u) * c * 1.3), height(s) - h * (1 - Math.cos(u)) / 2]);
    }
    for (k = 0; k <= 14; k++) { s = n + c + (LINE - n - c) * k / 14; pts.push([x(s), height(s) - h * (1 - .25 * k * k / 196)]); }
    // Drawn through the midpoints, so there are no corners.
    d = "M" + f(o.x) + " " + f(o.y);
    for (k = 1; k < pts.length - 1; k++) d += "Q" + f(pts[k][0]) + " " + f(pts[k][1]) + " " + f((pts[k][0] + pts[k + 1][0]) / 2) + " " + f((pts[k][1] + pts[k + 1][1]) / 2);
    d += "L" + f(pts[k][0]) + " " + f(pts[k][1]);
    line.setAttribute("d", d);
    // On the last cast the fly's end of the line passes over the number, which starts a little under halfway out, and leaves it standing on the line.
    label.style.clipPath = "inset(-4px " + (r === end ? 100 * (1 - clamp((2 * roll - 1.45) / .55)) : 100).toFixed(1) + "% -4px 0)";
  }
  var from = 0, away = 0, again = false;
  function done() {
    from = 0;
    if (again) { again = false; return play(); }
    if (SHOW !== "always") away = setTimeout(function () { box.classList.remove("on"); }, HOLD);
  }
  function tick(now) { var t = Math.max(0, now - from) / 1000; at(t); if (t < TOTAL) requestAnimationFrame(tick); else done(); }
  function play() {
    clearTimeout(away); box.classList.add("on");
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { at(-1); return done(); }   // no cast: the angler and the number just appear
    from = performance.now(); requestAnimationFrame(tick);
  }
  function say(n) { label.textContent = n.toLocaleString("en-US") + " online"; box.setAttribute("aria-label", "People online: " + n); }
  window.flyCast = function (n) { say(n); if (from) again = true; else play(); };
  window.flyCast.say = say; window.flyCast.at = at; window.flyCast.seconds = TOTAL;
  at(-1);
})();

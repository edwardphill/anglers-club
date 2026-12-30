// The little angler by the live count (public/live.js): a silhouette whose rod swings between 10 and 2 o'clock while the
// line rolls out ahead and behind. The rod and line are worked out for each frame; the body is drawn in src/club.html.
// window.flyCast() plays one cast and comes back to the resting pose; window.flyCast.at(seconds) draws one moment.
(function () {
  "use strict";
  var arm = document.getElementById("cast-arm"), rod = document.getElementById("cast-rod"), line = document.getElementById("cast-line");
  if (!arm) return;
  var ROD = 27, LINE = 40, STOP = Math.PI / 3, REST = .5;   // STOP: an hour hand at 10 or 2 is 60 degrees off straight up
  // [seconds, what, from, to]: "swing" moves the rod (-1 is 10 o'clock, 1 is 2), "roll" unrolls the line on the side it was thrown to.
  var STEPS = [[.34, "roll", REST, 1, 1], [.4, "swing", 1, -1], [.52, "roll", 0, 1, -1], [.4, "swing", -1, 1], [.52, "roll", 0, 1, 1],
    [.4, "swing", 1, -1], [.52, "roll", 0, 1, -1], [.42, "swing", -1, 1], [.7, "roll", 0, REST, 1]];
  var TOTAL = STEPS.reduce(function (t, s) { return t + s[0]; }, 0);
  var f = function (n) { return n.toFixed(1); };
  function draw(side, bend, roll, dir) {   // side: where the rod is, -1 to 1; bend: how hard it is loaded; roll: how far the line has unrolled toward dir
    var a = side * STOP, hx = 22 + side * 2.5, hy = 32.5 - (1 - side * side) * 1.5 + side * .8;
    var lag = a - bend * .5, tx = hx + Math.sin(lag) * ROD * .96, ty = hy - Math.cos(lag) * ROD * .96;   // a loaded rod's tip trails the hand
    arm.setAttribute("d", "M15.5 36.5L" + f(18.5 + side * 1.2) + " " + f(39.5 - side * .3) + "L" + f(hx) + " " + f(hy));
    rod.setAttribute("d", "M" + f(hx - Math.sin(a) * 2) + " " + f(hy + Math.cos(a) * 2) + "Q" + f(hx + Math.sin(a) * ROD * .55) + " " + f(hy - Math.cos(a) * ROD * .55) + " " + f(tx) + " " + f(ty));
    var n = LINE * roll, h = 9 * Math.sin(Math.PI * Math.min(1, roll * .92 + .04)) * (roll > 0 ? 1 : 0), nose = tx + dir * n, fly = nose - dir * (LINE - n), r = Math.min(h * .75, n);
    if (h < .4) { fly = roll > 0 ? tx + dir * LINE : tx - dir * LINE; line.setAttribute("d", "M" + f(tx) + " " + f(ty) + "Q" + f((tx + fly) / 2) + " " + f(ty - 1.5) + " " + f(fly) + " " + f(ty)); return; }
    line.setAttribute("d", "M" + f(tx) + " " + f(ty) + "L" + f(nose - dir * r) + " " + f(ty) + "C" + f(nose + dir * r * .4) + " " + f(ty) + " " + f(nose + dir * r * .4) + " " + f(ty - h) + " " + f(nose - dir * r) + " " + f(ty - h)
      + "Q" + f((nose + fly) / 2) + " " + f(ty - h) + " " + f(fly) + " " + f(ty - h * .8));
  }
  function at(t) {
    if (!(t >= 0 && t < TOTAL)) return draw(1, 0, REST, 1);
    for (var i = 0; t >= STEPS[i][0]; i++) t -= STEPS[i][0];
    var s = STEPS[i], p = t / s[0], e;
    if (s[1] === "swing") { e = p * p * (3 - 2 * p); draw(s[2] + (s[3] - s[2]) * e, (s[3] - s[2]) / 2 * Math.sin(Math.PI * p), 0, s[3]); }
    else { e = i === STEPS.length - 1 ? 1 - Math.pow(1 - p, 2) : p; draw(s[4], 0, s[2] + (s[3] - s[2]) * e, s[4]); }
  }
  var from = 0;
  function tick(now) { at((now - from) / 1000); if (now - from < TOTAL * 1000) requestAnimationFrame(tick); else from = 0; }
  window.flyCast = function () {
    if (from || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    from = performance.now(); requestAnimationFrame(tick);
  };
  window.flyCast.at = at; window.flyCast.seconds = TOTAL;
  at(-1);
})();

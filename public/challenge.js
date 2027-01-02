// The three-state challenge page and a finisher's badge page (lib/challenge.js): the visitor's own states, photos missing a
// line, and the pictures to share. Pinning is public/board.js and signing in public/signin.js. Everything else reads without this.
(function () {
  "use strict";
  var A = window.FlyAuth, call = window.FlyBoard.call, NAMES = { TN: "Tennessee", NC: "North Carolina", GA: "Georgia" }, KEYS = ["TN", "NC", "GA"];
  var me = document.getElementById("tc-me"), own = document.getElementById("tc-own"), year = (document.title.match(/20\d\d/) || [""])[0], turn = 0;
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function nice(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }); }
  function photo(id) { return "/fly-board/photo/" + id + ".jpg"; }

  function load() {
    var t = ++turn; if (!A.get()) return;
    call("/api/board?op=challenge", "GET").then(function (j) { if (t !== turn) return; if (me) { show(j); fill(j); } if (own && j.done && j.done.id === own.getAttribute("data-id")) { own.textContent = ""; own.appendChild(share(j)); } }).catch(function () {});
  }
  function show(j) {
    var n = Object.keys(j.have).length, s = document.getElementById("tc-sign");
    if (s) s.hidden = true;
    if (n || j.phase === "on") document.getElementById("tc-badge").innerHTML = j.badge;   // drawn by our own server
    KEYS.forEach(function (k) {
      var li = me.querySelector('[data-st="' + k + '"]'), p = j.have[k], b = li.querySelector(".cta"), sp = li.querySelector("span"), old = li.querySelector("small"), im = li.querySelector("img");
      if (old) old.remove(); if (im) im.remove();
      if (b) b.hidden = !!p;
      if (p) { im = el("img"); im.src = photo(p.id); im.alt = ""; li.insertBefore(im, sp); sp.appendChild(el("small", [p.fish, p.river, nice(p.date)].filter(Boolean).join(", "))); }
      else if (j.waiting.indexOf(k) > -1) sp.appendChild(el("small", "Your photo is waiting to be looked at. It counts once it's up."));
    });
    var m = document.getElementById("tc-mine"); if (m) m.remove();
    if (!n) return;
    m = el("div"); m.id = "tc-mine"; me.appendChild(m);
    if (!j.done) { var left = KEYS.filter(function (k) { return !j.have[k]; }).map(function (k) { return NAMES[k]; }); if (j.phase === "on") m.appendChild(el("p", left.join(" and ") + " to go.", "tc-msg")); return; }
    m.appendChild(el("p", (j.done.no === 1 ? "You were the first to finish" : "You did it. All three states") + ", " + j.done.on + ".", "tc-msg"));
    m.appendChild(share(j));
  }

  /* photos that would count but for a blank line */
  function fill(j) {
    var box = document.getElementById("tc-fill"); box.textContent = ""; box.className = "";
    if (!j.fill.length) return;
    box.className = "tc-fill"; box.appendChild(el("h2", j.fill.length === 1 ? "This photo could count" : "These photos could count")); box.appendChild(el("p", "Fill in what's missing if it's a trout from one of the three states.", "muted"));
    j.fill.forEach(function (p) {
      var f = el("form"), im = el("img"), err = el("p", "", "tc-err"), go = el("button", "Save", "cta"); err.setAttribute("role", "status"); im.src = photo(p.id); im.alt = [p.fish, p.river].filter(Boolean).join(", ") || "Your photo"; f.appendChild(im);
      function pick(name, label, opts) { var l = el("label", label), s = el("select"); s.name = name; [["", "Pick one"]].concat(opts).forEach(function (o) { var x = el("option", o[1]); x.value = o[0]; s.appendChild(x); }); l.appendChild(s); f.appendChild(l); }
      if (p.need.indexOf("fish") > -1) pick("fish", "Fish", [["Rainbow trout", "Rainbow trout"], ["Brown trout", "Brown trout"], ["Brook trout", "Brook trout"]]);
      if (p.need.indexOf("state") > -1) pick("state", "State", KEYS.map(function (k) { return [k, NAMES[k]]; }));
      if (p.need.indexOf("date") > -1) { var l = el("label", "Day caught"), d = el("input"); d.type = "date"; d.name = "date"; d.min = year + "-01-01"; d.max = year + "-12-31"; l.appendChild(d); f.appendChild(l); }
      go.type = "submit"; f.appendChild(go); f.appendChild(err);
      f.onsubmit = function (ev) {
        ev.preventDefault(); err.textContent = ""; go.disabled = true;
        var b = { op: "fill", id: p.id }; [].forEach.call(f.elements, function (x) { if (x.name) b[x.name] = x.value; });
        call("/api/board", "POST", b).then(function (k) { window.FlyBoard.counted(k.added, "fill_in"); show(k); fill(k); }).catch(function (e) { err.textContent = e.message; go.disabled = false; });
      };
      box.appendChild(f);
    });
  }

  /* the picture to share: the badge, the name and the three fish, in the Trout Map card's colors */
  function share(j) {
    var w = el("div", null, "tc-share");
    [["post", "Share as a post"], ["story", "Share as a story"]].forEach(function (x) {
      var b = el("button", x[1], "cta" + (x[0] === "story" ? " ghost" : "")); b.type = "button";
      b.onclick = function () { b.disabled = true; card(j, x[0] === "story").then(function (cv) { return give(cv, x[0]); }).catch(function () { window.alert("This browser couldn't make the picture. Try another one."); }).then(function () { b.disabled = false; }); };
      w.appendChild(b);
    });
    if (!own) { var a = el("a", "Your badge page", "cta ghost"); a.href = "/three-state-trout/" + j.done.id; w.appendChild(a); }
    return w;
  }
  function pic(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = src; }); }
  function give(cv, kind) {
    return new Promise(function (ok) { cv.toBlob(ok, "image/png"); }).then(function (blob) {
      var f = new File([blob], "three-state-trout-" + year + ".png", { type: "image/png" }), touch = navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia("(pointer: coarse)").matches;
      flyTrack("share", { content_type: "challenge_badge", method: "image", kind: kind });
      if (touch) return navigator.share({ files: [f] }).catch(function () {});
      var a = el("a"), u = URL.createObjectURL(blob); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    });
  }
  var TV = '"Anton TV", Impact, sans-serif', SANS = "Source Sans, system-ui, sans-serif";
  function spaced(g, t, x, y, sp, align) {
    var w = 0, i; for (i = 0; i < t.length; i++) w += g.measureText(t[i]).width + sp; w -= sp;
    x -= align === 1 ? w : align ? w / 2 : 0; g.textAlign = "left";
    for (i = 0; i < t.length; i++) { g.fillText(t[i], x, y); x += g.measureText(t[i]).width + sp; }
    return w;
  }
  function fit(g, t, w) { if (g.measureText(t).width <= w) return t; while (t && g.measureText(t + "…").width > w) t = t.slice(0, -1); return t.trim() + "…"; }
  function card(j, story) {
    var W = 1080, H = story ? 1920 : 1350, M = 48, cv = el("canvas"), g = cv.getContext("2d"); cv.width = W; cv.height = H;
    var svg = URL.createObjectURL(new Blob([j.badge], { type: "image/svg+xml" }));
    var plain = (j.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();   // the font has no accents
    return Promise.all([pic(svg), pic("/ridge.svg")].concat(KEYS.map(function (k) { return pic(photo(j.have[k].id)); }), [document.fonts.load('40px "Anton TV"'), document.fonts.load("600 24px Source Sans")])).then(function (r) {
      var y = story ? 170 : 44, strip = story ? 200 : 118, rh = story ? 170 : 84;   // a story keeps its top clear for the app's own buttons
      g.fillStyle = "#FAF8F1"; g.fillRect(0, 0, W, H);
      g.fillStyle = "#A8321F"; g.font = "400 26px " + TV; spaced(g, "TENNESSEE VALLEY", W / 2, y + 22, 1.04, 0.5); g.font = "400 65px " + TV; spaced(g, "ANGLER", W / 2, y + 84, 2.6, 0.5);
      y += story ? 130 : 108;
      var bw = story ? 570 : 440, bh = bw * r[0].height / r[0].width; g.drawImage(r[0], (W - bw) / 2, y, bw, bh); y += bh + (story ? 112 : 92);
      var size = story ? 92 : 78, name = plain + " CAUGHT TROUT", w; g.fillStyle = "#0F3D2E";
      do { g.font = "400 " + size + "px " + TV; w = g.measureText(name).width + name.length * 2; size -= 2; } while (w > W - M * 2 && size > 40);
      spaced(g, name, W / 2, y, 2, 0.5); y += story ? 96 : 80; g.fillStyle = "#1F7A57"; spaced(g, "IN ALL THREE STATES", W / 2, y, 2, 0.5);
      y += story ? 56 : 36;
      var gap = 20, pw = (W - M * 2 - gap * 2) / 3, ph = Math.min(330, H - strip - rh - y - (story ? 124 : 104));
      KEYS.forEach(function (k, i) {
        var im = r[2 + i], x = M + i * (pw + gap), s = Math.max(pw / im.width, ph / im.height), p = j.have[k];
        g.save(); g.beginPath(); g.rect(x, y, pw, ph); g.clip(); g.drawImage(im, x + (pw - im.width * s) / 2, y + (ph - im.height * s) / 2, im.width * s, im.height * s); g.restore();
        g.textAlign = "left"; g.fillStyle = "#0F3D2E"; g.font = "600 25px " + SANS; g.fillText(NAMES[k], x, y + ph + 34);
        g.fillStyle = "#4A6B5D"; g.font = "400 22px " + SANS; g.fillText(fit(g, p.fish, pw), x, y + ph + 63); if (p.river) g.fillText(fit(g, p.river, pw), x, y + ph + 91);
      });
      g.fillStyle = "#0F3D2E"; g.fillRect(0, H - strip, W, strip); g.drawImage(r[1], 0, H - strip - rh, W, rh + 1);
      g.textAlign = "left"; g.fillStyle = "#EBC07A"; g.font = "600 26px " + SANS; g.fillText(j.done.no === 1 ? "First to finish in " + year : "Catch a trout in TN, NC and GA", M, H - strip + 66);
      g.fillStyle = "#FAF8F1"; g.font = "400 36px " + TV; spaced(g, "TVANGLER.COM/THREE-STATE-TROUT", W - M, H - strip + 70, 1.5, 1);
      URL.revokeObjectURL(svg); return cv;
    });
  }

  document.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest("[data-sign]")) A.ask("Sign in to see your states."); });
  A.on(function (a) { if (a) load(); else if (me && turn) location.reload(); });
  A.ready.then(load);
})();

// The Fly Board's form and buttons. The board reads fine without this. A name is saved on this device the same way as in
// the Fly AI app (localStorage "nac-auth", a session from /api/auth).
(function () {
  "use strict";
  var KEY = "nac-auth", $ = function (s, r) { return (r || document).querySelector(s); };
  function auth() { try { var a = JSON.parse(localStorage.getItem(KEY) || "null"); return a && a.token ? a : null; } catch (e) { return null; } }
  function keep(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} mem = a; }
  var mem = auth();
  function call(url, method, body) {
    var h = { "Content-Type": "application/json" };
    if (mem) h.Authorization = "Bearer " + mem.token;
    return fetch(url, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) { mem = null; try { localStorage.removeItem(KEY); } catch (e) {} }
        if (!r.ok) throw new Error(j.error || (r.status === 413 ? "That photo is too large. Try another one." : "Something went wrong. Try again."));
        return j;
      });
    });
  }
  function named() {
    if (mem) return Promise.resolve(true);
    var n = window.prompt("Your name");
    if (!n || !n.trim()) return Promise.resolve(false);
    return call("/api/auth", "POST", { type: "guest", name: n }).then(function (j) { keep({ token: j.token, user: j.user }); return true; });
  }
  function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }

  // Redrawn on a canvas, which turns it upright, shrinks it and leaves the location and camera details behind.
  function toJpeg(file) {
    return new Promise(function (ok, no) {
      var i = new Image(), u = URL.createObjectURL(file);
      i.onload = function () { ok(i); }; i.onerror = function () { URL.revokeObjectURL(u); no(new Error("This browser can't open that photo. Try a JPEG, or pin it from your phone.")); }; i.src = u;
    }).then(function (i) {
      var k = Math.min(1, 1200 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
      c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(i.src);
      var url; [0.82, 0.7, 0.55].some(function (q) { url = c.toDataURL("image/jpeg", q); return url.length < 1300000; });
      return { url: url, b64: url.split(",")[1], w: c.width, h: c.height };
    });
  }

  var dlg, photo = null;
  function build() {
    dlg = document.createElement("dialog"); dlg.className = "fb"; dlg.setAttribute("aria-labelledby", "fb-t");
    dlg.innerHTML = '<form class="fb-form" novalidate><h2 id="fb-t">Pin a photo</h2>' +
      '<div class="fb-prev"><div class="print"><span class="tack" style="--pin:#C8322B"></span><input type="file" id="fb-file" accept="image/*"><label class="fb-pick" for="fb-file" id="fb-pick">Choose a photo</label><img id="fb-img" alt="Your photo" hidden><span class="ink h0" id="fb-ink"></span></div></div>' +
      '<label class="cta ghost" for="fb-file" id="fb-again" style="justify-self:center;margin:0" hidden>Choose a different photo</label>' +
      '<label id="fb-namerow">Your name<input name="name" maxlength="30" autocomplete="nickname"></label>' +
      '<div class="two"><label>Fish<input name="fish" maxlength="40" list="fb-fish" placeholder="Brown trout"></label><label>Inches (optional)<input name="inches" inputmode="decimal" maxlength="5"></label></div>' +
      '<div class="two"><label>River<input name="river" maxlength="50" list="fb-rivers" placeholder="Caney Fork"></label><label>Date caught<input name="date" type="date"></label></div>' +
      '<label>Fly<input name="fly" maxlength="50" list="fb-flies" placeholder="Zebra midge, #18"></label>' +
      '<fieldset class="hands"><legend>Handwriting</legend>' + [0, 1, 2, 3].map(function (i) { return '<label class="h' + i + '" aria-label="Style ' + (i + 1) + '"><input type="radio" name="hand" value="' + i + '"' + (i ? "" : " checked") + '>Trout</label>'; }).join("") + "</fieldset>" +
      '<div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>' +
      '<p class="hint">Everyone can see the board. The photo\'s location is removed, so only the river you type is shown. Photos are screened before they go up.</p>' +
      '<p class="fb-msg" role="status"></p><div class="fb-row"><button class="cta" type="submit">Pin it</button><button class="cta ghost" type="button" data-close>Cancel</button></div></form>';
    document.body.appendChild(dlg);
    var f = $("form", dlg), msg = $(".fb-msg", dlg), go = $('[type="submit"]', f), done = false;
    f.date.value = f.date.max = today();
    $("#fb-namerow").hidden = !!mem;
    function ink() {
      var el = $("#fb-ink"), d = f.date.value.split("-"), n = mem && mem.user ? mem.user.name : f.elements.name.value.trim(), inch = f.inches.value.trim();
      el.className = "ink h" + f.hand.value; el.textContent = "";
      [["b", n || "Your name"], ["span", (inch ? inch + '" ' : "") + (f.fish.value.trim() || "What it was")], ["span", (f.river.value.trim() || "The river") + (d.length === 3 ? ", " + (+d[1]) + "/" + (+d[2]) + "/" + d[0].slice(2) : "")], ["span", f.fly.value.trim() || "The fly"]]
        .forEach(function (x) { var s = document.createElement(x[0]); s.textContent = x[1]; el.appendChild(s); });
    }
    f.addEventListener("input", ink); ink();
    $("#fb-file").addEventListener("change", function () {
      var file = this.files && this.files[0]; if (!file) return;
      msg.textContent = "";
      toJpeg(file).then(function (p) {
        photo = p; var im = $("#fb-img");
        im.src = p.url; im.hidden = false; $("#fb-pick").hidden = true; $("#fb-again").hidden = false;
        im.parentNode.className = "print " + (p.w > p.h * 1.15 ? "wide" : p.h > p.w * 1.15 ? "tall" : "");
      }).catch(function (e) { msg.textContent = e.message; });
    });
    $("[data-close]", dlg).onclick = function () { dlg.close(); if (done) location.reload(); };
    f.onsubmit = function (ev) {
      ev.preventDefault(); msg.textContent = "";
      var miss = !photo ? "Choose a photo first." : !mem && !f.elements.name.value.trim() ? "Add your name." : !f.fish.value.trim() ? "What kind of fish is it?" : !f.river.value.trim() ? "Which river was it?" : !f.date.value ? "Pick the day you caught it." : !f.fly.value.trim() ? "What fly did it eat?" : "";
      if (miss) { msg.textContent = miss; return; }
      go.disabled = true; go.textContent = "Pinning…";
      (mem ? Promise.resolve() : call("/api/auth", "POST", { type: "guest", name: f.elements.name.value }).then(function (j) { keep({ token: j.token, user: j.user }); $("#fb-namerow").hidden = true; }))
        .then(function () { return call("/api/board", "POST", { op: "pin", photo: photo.b64, fish: f.fish.value, inches: f.inches.value, river: f.river.value, date: f.date.value, fly: f.fly.value, hand: +f.hand.value, website: f.website.value }); })
        .then(function (j) {
          flyTrack("photo_submit");
          if (j.status !== "held") { location.href = "/fly-board?n=" + Date.now(); return; }
          done = true; go.hidden = true; msg.className = "fb-msg good"; msg.textContent = "Got it. Your photo goes up once someone has looked at it."; $("[data-close]", dlg).textContent = "Close";
        })
        .catch(function (e) { msg.textContent = e.message; go.disabled = false; go.textContent = "Pin it"; if (!mem) $("#fb-namerow").hidden = false; });
    };
  }

  function heldBox(j) {
    var box = $("#fb-held"); if (!box) return;
    var mine = j.own.filter(function (p) { return p.status === "held"; }), rows = j.admin ? j.held : mine;
    if (!rows.length) return;
    box.className = "fb-held";
    var h = document.createElement("h2"); h.textContent = j.admin ? "Waiting for you (" + rows.length + ")" : "Waiting to go up"; box.appendChild(h);
    var ul = document.createElement("ul"); box.appendChild(ul);
    rows.forEach(function (p) {
      var li = document.createElement("li"), im = document.createElement("img"), t = document.createElement("div");
      im.alt = p.fish + ", " + p.river; t.textContent = p.name + ": " + p.fish + ", " + p.river + ", " + p.fly;
      // A waiting photo is private, so it is fetched with the sign-in and not by its address alone.
      fetch("/api/board?photo=" + p.id, { headers: { Authorization: "Bearer " + mem.token } }).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) { if (b) im.src = URL.createObjectURL(b); });
      li.appendChild(im); li.appendChild(t);
      (j.admin ? [["approve", "Put it up"], ["remove", "Delete"]] : [["remove", "Take down"]]).forEach(function (a) {
        var b = document.createElement("button"); b.type = "button"; b.textContent = a[1];
        b.onclick = function () {
          if (a[0] === "remove" && !window.confirm("Delete this photo for good?")) return;
          b.disabled = true; call("/api/board", "POST", { op: a[0], id: p.id }).then(function () { li.remove(); }).catch(function (e) { b.disabled = false; window.alert(e.message); });
        };
        li.appendChild(b);
      });
      ul.appendChild(li);
    });
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("[data-pin-open],[data-share],[data-report],[data-remove]"); if (!t) return;
    if (t.hasAttribute("data-pin-open")) { if (!dlg) build(); dlg.showModal(); return; }
    var id = t.closest("[data-pin]").getAttribute("data-pin");
    if (t.hasAttribute("data-share")) {
      var u = location.origin + "/fly-board/" + id;
      if (navigator.share) navigator.share({ title: document.title, url: u }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { t.textContent = "Link copied"; }, function () { window.prompt("Copy this link", u); });
      else window.prompt("Copy this link", u);
    } else if (t.hasAttribute("data-report")) {
      if (!window.confirm("Report this photo?")) return;
      named().then(function (ok) { if (ok) return call("/api/board", "POST", { op: "report", id: id }).then(function () { t.textContent = "Reported"; t.disabled = true; }); }).catch(function (e) { window.alert(e.message); });
    } else {
      if (!window.confirm("Delete this photo for good?")) return;
      call("/api/board", "POST", { op: "remove", id: id }).then(function () { location.href = "/fly-board?n=" + Date.now(); }).catch(function (e) { window.alert(e.message); });
    }
  });
  if (mem) call("/api/board?op=me", "GET").then(function (j) {
    heldBox(j);
    var a = $("[data-pin]"); if (a && (j.admin || j.own.some(function (p) { return p.id === a.getAttribute("data-pin"); }))) $("[data-remove]", a).hidden = false;
  }).catch(function () {});
})();

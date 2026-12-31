// The Fly Board's and the US Fly Board's form and buttons. The board reads fine without this. Signing in is public/signin.js.
(function () {
  "use strict";
  var A = window.FlyAuth, $ = function (s, r) { return (r || document).querySelector(s); };
  var mem = A.get();
  A.on(function (a) { mem = a; if (dlg) { var n = $('[name="name"]', dlg); if (!n.value.trim()) n.value = savedName(); } mine(); });
  function call(url, method, body) {
    var h = { "Content-Type": "application/json" };
    if (mem) h.Authorization = "Bearer " + mem.token;
    return fetch(url, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).catch(function () { flyTrack("request_failed", { endpoint: url.split("?")[0].slice(5), status: "offline" }); throw new Error("The connection dropped. Nothing you typed was lost. Try again."); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) A.set(null);
        if (!r.ok && r.status !== 401) flyTrack("request_failed", { endpoint: url.split("?")[0].slice(5), status: String(r.status) });
        if (!r.ok) throw new Error(j.error || (r.status === 413 ? "That photo is too large. Try another one." : "Something went wrong. Try again."));
        return j;
      });
    });
  }
  // A photo that added a state to someone's three-state challenge, and the one that finished it (lib/challenge.js).
  function counted(a, origin) {
    if (!a) return;
    flyTrack("challenge_state", { state: a.state, step: a.step, origin: origin });
    if (a.finish) flyTrack("challenge_finish", { result: a.finish, state: a.state });
  }
  window.FlyBoard = { call: call, counted: counted, toJpeg: function (f) { return toJpeg(f); }, refresh: function () { mine(); }, usStates: usStates, keepState: keepState };   // for public/flyers.js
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

  // The day the photo was taken, from the camera's own note in the file (EXIF), or "" when there isn't one.
  function takenOn(file) {
    return file.slice(0, 262144).arrayBuffer().then(function (buf) {
      var v = new DataView(buf), p = 2;
      if (v.getUint16(0) !== 0xffd8) return "";
      while (v.getUint16(p) !== 0xffe1 || v.getUint32(p + 4) !== 0x45786966) { if (v.getUint8(p) !== 0xff) return ""; p += 2 + v.getUint16(p + 2); }
      var t = p + 10, le = v.getUint16(t) === 0x4949, u16 = function (o) { return v.getUint16(o, le); }, u32 = function (o) { return v.getUint32(o, le); };
      function find(dir, tag) { for (var n = u16(dir), i = 0; i < n; i++) if (u16(dir + 2 + i * 12) === tag) return u32(dir + 10 + i * 12); return 0; }
      var sub = find(t + u32(t + 4), 0x8769), at = sub && find(t + sub, 0x9003); if (!at) return "";
      var s = ""; for (var k = 0; k < 10; k++) s += String.fromCharCode(v.getUint8(t + at + k));
      s = s.replace(/:/g, "-"); return /^(19|20)\d\d-\d\d-\d\d$/.test(s) && s <= today() ? s : "";
    }).catch(function () { return ""; });
  }

  // Choosing the photo comes first, straight from the "Pin a photo" button. Then the print itself is the form: write on it
  // or don't, and pin it. Nothing but the photo is required.
  var FISH = ["Rainbow trout", "Brown trout", "Brook trout", "Smallmouth bass", "Redfish"];
  var dlg, photo = null, pick = document.createElement("input"), dated = false, turn = 0, state = "", picked = false, forIt = false, us = null, showState = function () {};
  pick.type = "file"; pick.accept = "image/*"; pick.id = "fb-file"; pick.hidden = true; document.body.appendChild(pick);
  function choose() { flyTrack("form_open", { form: "photo", origin: from() }); pick.value = ""; pick.click(); }
  function from() { return forIt ? "challenge" : us ? "us_fly_board" : "fly_board"; }
  // The US board's forms: a list of the 50 states, starting on the one picked last time on this device.
  function usStates(sel) {
    var t = $("#fb-us"); if (!t || sel.options.length) return;
    sel.appendChild(t.content.cloneNode(true));
    try { sel.value = localStorage.getItem("tv-us-state") || ""; } catch (e) {}
    if (sel.selectedIndex < 0) sel.value = "";
  }
  function keepState(v) { try { if (v) localStorage.setItem("tv-us-state", v); } catch (e) {} }
  // Back to the board the thing just pinned is on: another state's is on the second one, further down the Fly Board's page.
  function boardUrl(away) { var whole = location.pathname === "/us-fly-board"; return (whole ? "/us-fly-board" : "/fly-board") + "?n=" + Date.now() + (away && !whole ? "#us" : ""); }
  function savedName() { return A.known(); }
  function line(name, label, more) { return '<label><span>' + label + '</span><input name="' + name + '" ' + more + '></label>'; }
  function build() {
    dlg = document.createElement("dialog"); dlg.className = "fb"; dlg.setAttribute("aria-label", "Pin a photo");
    dlg.innerHTML = '<form class="fb-form" novalidate><div class="fb-in"><div class="print"><span class="tack" style="--pin:#C8322B"></span><div class="fb-wait">Getting your photo ready…</div><img id="fb-img" alt="Your photo" hidden>' +
      '<div class="fb-w h0">' + line("name", "Name", 'maxlength="30" autocomplete="given-name" autocapitalize="words" enterkeyhint="next"') +
      '<div class="pair">' + line("fish", "Fish", 'maxlength="40" list="fb-fish" autocomplete="off" enterkeyhint="next"') + '<label><input name="inches" inputmode="decimal" maxlength="5" aria-label="Length in inches" enterkeyhint="next"><span>inches</span></label></div>' +
      '<div class="fb-chips" role="group" aria-label="Common fish">' + FISH.map(function (x) { return '<button type="button" aria-pressed="false">' + x + "</button>"; }).join("") + "</div>" +
      line("river", "Water", 'maxlength="50" list="fb-rivers" autocomplete="off" autocapitalize="words" enterkeyhint="next"') +
      '<div class="fb-st" role="group" aria-label="State"><span>State</span><div class="fb-chips">' + [["TN", "Tennessee"], ["NC", "North Carolina"], ["GA", "Georgia"]].map(function (x) { return '<button type="button" data-st="' + x[0] + '" aria-label="' + x[1] + '" aria-pressed="false">' + x[0] + "</button>"; }).join("") + "</div></div>" +
      '<label class="fb-us-st" hidden><span>State</span><select name="usstate"></select></label>' +
      line("fly", "Fly", 'maxlength="50" list="fb-flies" autocomplete="off" enterkeyhint="done"') + line("date", "Date", 'type="date"') + "</div></div>" +
      '<fieldset class="hands"><legend>Handwriting</legend>' + [0, 1, 2, 3].map(function (i) { return '<label class="h' + i + '"><input type="radio" name="hand" value="' + i + '" aria-label="Handwriting ' + (i + 1) + '"' + (i ? "" : " checked") + '>Trout</label>'; }).join("") + "</fieldset>" +
      '<div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div></div>' +
      '<div class="fb-foot"><p class="fb-msg" role="status"></p><p class="hint">Write what you like, or just pin it. Everyone can see the board. The photo\'s location is removed.</p>' +
      '<div class="fb-row"><button class="cta ghost" type="button" data-close>Cancel</button><button class="cta ghost" type="button" data-swap>New photo</button><button class="cta" type="submit" autofocus>Pin it</button></div></div></form>';
    document.body.appendChild(dlg);
    var f = $("form", dlg), msg = $(".fb-msg", dlg), go = $('[type="submit"]', f), chips = [].slice.call(dlg.querySelectorAll(".fb-chips button:not([data-st])")), sts = [].slice.call(dlg.querySelectorAll("[data-st]"));
    f.date.max = today(); f.elements.name.value = savedName();
    f.date.addEventListener("input", function () { dated = true; });
    f.addEventListener("input", function () {
      msg.textContent = "";
      $(".fb-w", dlg).className = "fb-w h" + f.hand.value;
      chips.forEach(function (c) { c.setAttribute("aria-pressed", String(c.textContent.toLowerCase() === f.fish.value.trim().toLowerCase())); });
    });
    // The river fills in its own state, until someone picks one.
    showState = function () { sts.forEach(function (c) { c.setAttribute("aria-pressed", String(c.getAttribute("data-st") === state)); }); };
    sts.forEach(function (c) { c.onclick = function () { var v = c.getAttribute("data-st"); state = state === v ? "" : v; picked = true; showState(); }; });
    f.river.addEventListener("input", function () {
      if (picked || us) return;
      var v = f.river.value.trim().toLowerCase(), o = [].filter.call(document.querySelectorAll("#fb-rivers option"), function (x) { return x.value.toLowerCase() === v; })[0];
      state = (o && o.getAttribute("data-state")) || ""; showState();
    });
    showState();
    chips.forEach(function (c) { c.onclick = function () { f.fish.value = c.getAttribute("aria-pressed") === "true" ? "" : c.textContent; f.dispatchEvent(new Event("input")); }; });
    // The keyboard's Next moves down the print instead of posting it half written.
    f.addEventListener("keydown", function (ev) {
      if (ev.key !== "Enter" || ev.target.tagName !== "INPUT" || ev.target.type === "radio") return;
      ev.preventDefault(); var o = ["name", "fish", "inches", "river", "fly"], i = o.indexOf(ev.target.name);
      if (i > -1 && i < o.length - 1) f.elements[o[i + 1]].focus(); else ev.target.blur();
    });
    $("[data-swap]", dlg).onclick = choose;
    $("[data-close]", dlg).onclick = function () { dlg.close(); };
    f.onsubmit = function (ev) {
      ev.preventDefault(); msg.textContent = "";
      if (!photo) { msg.textContent = "Choose a photo first."; return; }
      if (forIt && !(f.fish.value.trim() && f.date.value && state)) { msg.textContent = "For the challenge, add the fish, the state and the day you caught it."; (f.fish.value.trim() ? f.date.value ? sts[0] : f.date : f.fish).focus(); return; }
      var name = f.elements.name.value.trim(), inch = f.inches.value.replace(/[^0-9.]/g, "");
      go.disabled = true; go.textContent = "Pinning…";
      var ready = !mem ? A.enter({ type: "guest", name: name || A.NONAME })
        : name && !savedName() ? A.post({ type: "rename", name: name }).then(function (j) { A.set({ token: mem.token, user: j.user }); }) : Promise.resolve();
      ready.then(function () { return call("/api/board", "POST", { op: "pin", photo: photo.b64, name: name, fish: f.fish.value, inches: inch, river: f.river.value, state: us ? f.usstate.value : state, us: !!us, date: f.date.value, fly: f.fly.value, hand: +f.hand.value, website: f.website.value }); })
        .then(function (j) {
          flyTrack("photo_submit", { result: j.status === "held" ? "waiting" : "posted", origin: from(), filled: ["name", "fish", "inches", "river", "fly", "date"].filter(function (k) { return f.elements[k].value.trim(); }).concat((us ? f.usstate.value : state) ? "state" : []).join(",") || "none" });
          if (us) keepState(f.usstate.value);
          counted(j.added, from());
          if (j.challenge && !us) { location.href = "/three-state-trout?n=" + Date.now(); return; }
          if (j.status !== "held") { location.href = boardUrl(us && !/^(TN|NC|GA)$/.test(f.usstate.value)); return; }
          msg.className = "fb-msg good"; msg.textContent = "Got it. Your photo goes up once someone has looked at it.";
          [go, $("[data-swap]", dlg), $(".fb-foot .hint", dlg)].forEach(function (x) { x.hidden = true; }); $("[data-close]", dlg).textContent = "Close"; $("[data-close]", dlg).onclick = function () { location.reload(); };
        })
        .catch(function (e) { msg.textContent = e.message; go.disabled = false; go.textContent = "Pin it"; });
    };
  }
  pick.addEventListener("change", function () {
    var file = pick.files && pick.files[0]; if (!file) return;
    flyTrack("photo_chosen");
    if (!dlg) build();
    var f = $("form", dlg), im = $("#fb-img"), wait = $(".fb-wait", dlg), msg = $(".fb-msg", dlg), go = $('[type="submit"]', f), mine = ++turn;
    $(".fb-st", dlg).hidden = !!us; $(".fb-us-st", dlg).hidden = !us; if (us) usStates(f.usstate);
    photo = null; msg.textContent = ""; im.hidden = true; wait.hidden = false; wait.textContent = "Getting your photo ready…"; go.disabled = true;
    if (!dlg.open) dlg.showModal();
    takenOn(file).then(function (d) { if (mine === turn && !dated) f.date.value = d; });
    toJpeg(file).then(function (p) {
      if (mine !== turn) return;
      photo = p; im.src = p.url; im.hidden = false; wait.hidden = true; go.disabled = false; go.focus({ preventScroll: true });
    }).catch(function (e) { if (mine !== turn) return; wait.textContent = "No photo"; msg.textContent = e.message; });
  });

  function heldBox(j) {
    var box = $("#fb-held"); if (!box) return;
    var mine = j.own.filter(function (p) { return p.status === "held"; }), rows = j.admin ? j.held : mine;
    if (!rows.length) return;
    box.className = "fb-held";
    var h = document.createElement("h2"); h.textContent = j.admin ? "Waiting for you (" + rows.length + ")" : "Waiting to go up"; box.appendChild(h);
    var ul = document.createElement("ul"); box.appendChild(ul);
    rows.forEach(function (p) {
      var li = document.createElement("li"), im = document.createElement("img"), t = document.createElement("div");
      im.alt = p.fish || p.title || "Waiting photo"; im.hidden = !p.w; t.textContent = (p.kind === "photo" ? [p.name, p.fish, p.river, p.fly] : [p.kind === "sale" ? "For sale" : "Event", p.title, p.price, p.starts, p.ends, p.time, p.place, p.body, p.name]).filter(Boolean).join(", ") || "No caption";
      // A waiting photo is private, so it is fetched with the sign-in and not by its address alone.
      if (p.w) fetch("/api/board?photo=" + p.id, { headers: { Authorization: "Bearer " + mem.token } }).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) { if (b) im.src = URL.createObjectURL(b); });
      li.appendChild(im); li.appendChild(t);
      (j.admin ? [["approve", "Put it up"], ["remove", "Delete"]] : [["remove", "Take down"]]).forEach(function (a) {
        var b = document.createElement("button"); b.type = "button"; b.textContent = a[1];
        b.onclick = function () {
          if (a[0] === "remove" && !window.confirm("Delete this for good?")) return;
          b.disabled = true; call("/api/board", "POST", { op: a[0], id: p.id }).then(function () { li.remove(); }).catch(function (e) { b.disabled = false; window.alert(e.message); });
        };
        li.appendChild(b);
      });
      ul.appendChild(li);
    });
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target.closest && ev.target.closest("[data-pin-open],[data-share],[data-report],[data-remove]"); if (!t) return;
    if (t.hasAttribute("data-pin-open")) { var st = t.getAttribute("data-pin-open"); forIt = !!st; us = t.closest("[data-us]"); if (st) { state = st; picked = true; showState(); } choose(); return; }
    var id = t.closest("[data-pin]").getAttribute("data-pin");
    if (t.hasAttribute("data-share")) {
      var u = location.origin + "/fly-board/" + id;
      flyTrack("share", { content_type: t.closest("[data-kind]") ? "board_flyer" : "board_photo", method: navigator.share ? "share_sheet" : "copy" });
      if (navigator.share) navigator.share({ title: document.title, url: u }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { t.textContent = "Link copied"; }, function () { window.prompt("Copy this link", u); });
      else window.prompt("Copy this link", u);
    } else if (t.hasAttribute("data-report")) {
      if (!window.confirm("Report this to the site?")) return;
      A.ask("Sign in to report this.").then(function (ok) { if (ok) return call("/api/board", "POST", { op: "report", id: id }).then(function () { t.textContent = "Reported"; t.disabled = true; }); }).catch(function (e) { window.alert(e.message); });
    } else {
      if (!window.confirm("Delete this for good?")) return;
      call("/api/board", "POST", { op: "remove", id: id }).then(function () { location.href = t.closest("[data-pin]").getAttribute("data-home") + "?n=" + Date.now(); }).catch(function (e) { window.alert(e.message); });
    }
  });
  // On a photo's own page: whoever put their name on it, if they have a profile. Asked for here, so it isn't in the page search engines read.
  var pin = $(".fb-act[data-pin]");
  if (pin) call("/api/profile?op=pin&id=" + encodeURIComponent(pin.getAttribute("data-pin")), "GET").then(function (j) {
    if (!j.html) return; pin.insertAdjacentHTML("beforebegin", j.html); var b = pin.previousElementSibling;
    b.onclick = function () { A.profile().then(function (P) { P.card(JSON.parse(b.getAttribute("data-member")), { origin: "fly_board" }); }).catch(function (e) { window.alert(e.message); }); };
  }).catch(function () {});
  // What this person can do here: take down their own photos, and for the admin, approve the ones waiting.
  function mine() {
    var box = $("#fb-held"), a = $("[data-pin]"); if (box) { box.textContent = ""; box.className = ""; } if (a) $("[data-remove]", a).hidden = true;
    if (!mem && window.FlyBoard.me) window.FlyBoard.me({ own: [], asks: [] });
    if (mem) call("/api/board?op=me", "GET").then(function (j) {
      if (box) { box.textContent = ""; box.className = ""; } heldBox(j);
      if (window.FlyBoard.me) window.FlyBoard.me(j);
      if (a && (j.admin || j.own.some(function (p) { return p.id === a.getAttribute("data-pin"); }))) $("[data-remove]", a).hidden = false;
    }).catch(function () {});
  }
  A.ready.then(function () { if (mem) mine(); });
})();

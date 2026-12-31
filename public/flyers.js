// Flyers on the Fly Board: putting one up, writing to whoever posted one, and reading what people wrote about yours.
// Loads after public/board.js, which lends it window.FlyBoard. The pages are drawn by lib/board.js.
(function () {
  "use strict";
  var A = window.FlyAuth, B = window.FlyBoard, $ = function (s, r) { return (r || document).querySelector(s); };
  function el(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }

  /* ---------- putting one up ---------- */
  var dlg, photo = null, turn = 0, us = null;
  function field(name, label, more, opt) { return "<label>" + "<span>" + label + (opt ? ' <span class="opt">(optional)</span>' : "") + '</span><input name="' + name + '" ' + (more || "") + "></label>"; }
  function build() {
    dlg = el("dialog", null, "fb fd"); dlg.setAttribute("aria-labelledby", "fd-t");
    dlg.innerHTML = '<form class="fb-form" novalidate><div class="fb-in"><h2 id="fd-t" tabindex="-1" autofocus>Put up a flyer</h2><div class="fy">' +
      '<fieldset class="kinds"><legend>What is it?</legend><label class="sale"><input type="radio" name="kind" value="sale" checked>For sale</label><label class="event"><input type="radio" name="kind" value="event">Event</label></fieldset>' +
      field("title", "Headline", 'maxlength="70" autocomplete="off" autocapitalize="sentences"') +
      '<div data-k="sale">' + field("price", "Price", 'maxlength="40" autocomplete="off"', 1) + "</div>" +
      '<div data-k="event" class="two" hidden>' + field("starts", "Date", 'type="date"', 1) + field("ends", "Last day", 'type="date"', 1) + "</div>" +
      '<div data-k="event" hidden>' + field("time", "Time", 'maxlength="40" autocomplete="off"', 1) + "</div>" +
      field("place", "Where", 'maxlength="80" autocomplete="off"', 1) +
      '<label class="fy-us" hidden><span>State</span><select name="usstate"></select></label>' +
      '<label><span>Details <span class="opt">(optional)</span></span><textarea name="body" maxlength="1200"></textarea></label>' +
      '<div class="fy-ph"><img alt="Your photo" hidden><button class="cta ghost" type="button" data-photo>Add a photo</button><button class="cta ghost" type="button" data-nophoto hidden>Remove</button><input type="file" accept="image/*" hidden></div></div>' +
      '<div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div></div>' +
      '<div class="fb-foot"><p class="fb-msg" role="status"></p><p class="hint">People write to you with the flyer\'s button, and only you see their messages. Your email isn\'t shown.</p>' +
      '<div class="fb-row"><button class="cta ghost" type="button" data-close>Cancel</button><button class="cta" type="submit">Put it up</button></div></div></form>';
    document.body.appendChild(dlg);
    var f = $("form", dlg), msg = $(".fb-msg", dlg), go = $('[type="submit"]', f), file = $('[type="file"]', f), im = $(".fy-ph img", f), add = $("[data-photo]", f), no = $("[data-nophoto]", f);
    function kind() { return f.elements.kind.value; }
    function swap() { [].forEach.call(f.querySelectorAll("[data-k]"), function (x) { x.hidden = x.getAttribute("data-k") !== kind(); }); }
    f.addEventListener("change", swap);
    // Enter moves on to the next box instead of posting it half written.
    f.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && ev.target.tagName === "INPUT") ev.preventDefault(); });
    function drop() { turn++; photo = null; file.value = ""; im.hidden = no.hidden = true; add.textContent = "Add a photo"; go.disabled = false; }
    add.onclick = function () { file.click(); }; no.onclick = drop;
    file.onchange = function () {
      if (!file.files[0]) return; var mine = ++turn; msg.textContent = ""; go.disabled = true; add.textContent = "Getting it ready…";
      B.toJpeg(file.files[0]).then(function (p) { if (mine !== turn) return; photo = p; im.src = p.url; im.hidden = no.hidden = false; add.textContent = "Change photo"; go.disabled = false; })
        .catch(function (e) { if (mine !== turn) return; drop(); msg.textContent = e.message; });
    };
    $("[data-close]", dlg).onclick = function () { dlg.close(); };
    f.onsubmit = function (ev) {
      ev.preventDefault(); msg.textContent = "";
      var v = { op: "flyer", kind: kind(), website: f.elements.website.value }, sale = v.kind === "sale";
      ["title", "body", "place"].concat(sale ? ["price"] : ["starts", "ends", "time"]).forEach(function (k) { v[k] = f.elements[k].value; });
      if (us) { v.us = true; v.state = f.elements.usstate.value; B.keepState(v.state); }
      if (photo) v.photo = photo.b64;
      if (!v.title.trim()) { msg.textContent = "Give the flyer a headline."; f.elements.title.focus(); return; }
      go.disabled = true; go.textContent = "Putting it up…";
      B.call("/api/board", "POST", v).then(function (j) {
        flyTrack("flyer_submit", { kind: v.kind, result: j.status === "held" ? "waiting" : "posted", filled: ["price", "starts", "ends", "time", "place", "state", "body", "photo"].filter(function (k) { return v[k] && v[k].trim(); }).join(",") || "none" });
        if (j.status !== "held") { location.href = j.url; return; }
        msg.className = "fb-msg good"; msg.textContent = "Got it. Your flyer goes up once someone has looked at it.";
        go.hidden = $(".fb-foot .hint", dlg).hidden = true; $("[data-close]", dlg).textContent = "Close"; $("[data-close]", dlg).onclick = function () { location.reload(); };
      }).catch(function (e) { msg.textContent = e.message; go.disabled = false; go.textContent = "Put it up"; });
    };
  }
  document.addEventListener("click", function (ev) {
    if (!ev.target.closest || !ev.target.closest("[data-flyer-open]")) return;
    us = ev.target.closest("[data-us]");
    flyTrack("form_open", { form: "flyer", origin: us ? "us_fly_board" : "fly_board" });
    A.ask("Sign in with Google to put up a flyer. That way people's messages reach you on any device.", true).then(function (ok) { if (!ok) return; if (!dlg) build(); $(".fy-us", dlg).hidden = !us; if (us) B.usStates($("select", dlg)); if (!dlg.open) dlg.showModal(); });
  });

  /* ---------- writing to whoever posted one ---------- */
  var act = $("[data-pin][data-kind]"), ask = $("#ask");
  if (ask) {
    var f = $("form", ask), msg = $(".fb-msg", ask), go = $('[type="submit"]', f), began = false;
    A.ready.then(function () { if (!f.elements.name.value) f.elements.name.value = A.known();
      try { if (!f.elements.contact.value) f.elements.contact.value = localStorage.getItem("tv-contact") || ""; } catch (e) {} });   // what they typed last time, kept on this device
    f.addEventListener("input", function () { if (!began) { began = true; flyTrack("form_open", { form: "inquiry" }); } });
    f.onsubmit = function (ev) {
      ev.preventDefault(); msg.textContent = "";
      var v = { op: "ask", id: act.getAttribute("data-pin") }; ["name", "contact", "message", "website"].forEach(function (k) { v[k] = f.elements[k].value.trim(); });
      var miss = ["name", "contact", "message"].filter(function (k) { return !v[k]; })[0];
      if (miss) { msg.textContent = { name: "Add your name.", contact: "Add a phone number or email, so they can reach you.", message: "Write a short message." }[miss]; f.elements[miss].focus(); return; }
      go.disabled = true; go.textContent = "Sending…";
      (A.get() ? Promise.resolve() : A.enter({ type: "guest", name: v.name })).then(function () { return B.call("/api/board", "POST", v); }).then(function () {
        try { localStorage.setItem("tv-contact", v.contact); } catch (e) {}
        flyTrack("inquiry_sent", { kind: act.getAttribute("data-kind") });
        ask.textContent = ""; var h = el("h2", "Message sent"); h.tabIndex = -1; ask.appendChild(h); ask.appendChild(el("p", "They'll get back to you at " + v.contact + ".")); h.focus();
      }).catch(function (e) { msg.textContent = e.message; go.disabled = false; go.textContent = "Send"; });
    };
  }

  /* ---------- what people wrote about yours ---------- */
  var box = $("#fb-asks");
  B.me = function (j) {
    if (!box) return; box.textContent = ""; box.className = "";
    var here = act && act.getAttribute("data-pin"), own = j.own.filter(function (p) { return p.kind !== "photo" && (!here || p.id === here); });
    if (ask) ask.hidden = !!(here && own.length);
    if (!own.length) return;
    box.className = "asks"; box.appendChild(el("h2", here ? "Messages about this flyer" : "Your flyers"));
    var fresh = [];
    own.forEach(function (p) {
      var asks = j.asks.filter(function (a) { return a.pin === p.id; });
      if (!here) { var h = el("h3"), a = el(p.status === "live" ? "a" : "span", p.title); if (p.status === "live") a.href = "/fly-board/" + p.id; h.appendChild(a); box.appendChild(h); }
      if (!asks.length) { box.appendChild(el("p", p.status === "live" ? "No messages yet." : "Waiting for someone to look at it.", "muted")); return; }
      var ul = el("ul"); box.appendChild(ul);
      asks.forEach(function (m) {
        if (!m.seen) fresh.push(m.id);
        var li = el("li"), who = el("div"), mail = m.contact.indexOf("@") > -1, c = el("a", m.contact), rm = el("button", "Delete"); rm.type = "button";
        c.href = mail ? "mailto:" + encodeURIComponent(m.contact).replace("%40", "@") + "?subject=" + encodeURIComponent(p.title) : "tel:" + m.contact.replace(/[^\d+]/g, "");
        who.appendChild(el("b", m.name)); who.appendChild(document.createTextNode(", ")); who.appendChild(c);
        who.appendChild(el("span", ", " + new Date(m.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }), "muted")); if (!m.seen) who.appendChild(el("span", " New", "new"));
        li.appendChild(who); li.appendChild(el("p", m.message)); li.appendChild(rm); ul.appendChild(li);
        rm.onclick = function () { if (!window.confirm("Delete this message?")) return; rm.disabled = true; B.call("/api/board", "POST", { op: "ask-remove", id: m.id }).then(function () { li.remove(); }).catch(function (e) { rm.disabled = false; window.alert(e.message); }); };
      });
    });
    if (fresh.length) B.call("/api/board", "POST", { op: "seen", ids: fresh }).catch(function () {});
  };
})();

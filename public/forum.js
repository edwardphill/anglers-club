// The forum's posting, reporting and admin buttons. The pages read fine without this; it only adds the forms.
// Signing in, with Google or a name, is public/signin.js.
(function () {
  "use strict";
  var A = window.FlyAuth;
  var me = { admin: false, own: { threads: [], posts: [] } };

  function auth() { return A.get(); }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === "text") n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function call(url, method, body) {
    var a = auth(), headers = { "Content-Type": "application/json" };
    if (a) headers.Authorization = "Bearer " + a.token;
    return fetch(url, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined }).catch(function () { flyTrack("request_failed", { endpoint: url.split("?")[0].slice(5), status: "offline" }); throw new Error("The connection dropped. Nothing you typed was lost. Try again."); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) A.set(null);
        if (!r.ok && r.status !== 401) flyTrack("request_failed", { endpoint: url.split("?")[0].slice(5), status: String(r.status) });
        if (!r.ok) throw new Error(j.error || "Something went wrong. Try again.");
        return j;
      });
    });
  }
  function enter(name) {
    return A.enter({ type: "guest", name: name });
  }

  /* ---------- who is posting ---------- */
  var who;
  function renderWho() {
    if (!who) return;
    var a = auth();
    who.textContent = "";
    if (a && a.user && a.user.name) {
      var change = el("button", { type: "button", text: "Change name" });
      change.onclick = function () { A.account(); };
      who.appendChild(document.createTextNode("Posting as "));
      who.appendChild(el("b", { text: a.user.name }));
      who.appendChild(document.createTextNode(" · "));
      who.appendChild(change);
    } else {
      var b = el("button", { type: "button", text: "Sign in" });
      b.onclick = function () { A.ask("Sign in to post, reply or report."); };
      who.appendChild(b); who.appendChild(document.createTextNode(" with Google, or add a name, to post, reply or report."));
    }
  }

  /* ---------- forms ---------- */
  function field(label, node) { return el("label", {}, [label, node]); }
  // Up to four photos (public/photo.js), each small enough that four fit in one request.
  var MAX = 4;
  function photos(msg) {
    var input = el("input", { type: "file", accept: "image/*", multiple: "", hidden: "" }), add = el("button", { type: "button", text: "Add photos" });
    var node = el("div", { "class": "fx-add" }, [input, add]), items = [], waiting = 0;
    var api = { node: node, changed: function () {}, busy: function () { return waiting > 0; }, list: function () { return items.map(function (x) { return x.url.split(",")[1]; }); } };
    function sync() { if (items.length >= MAX) node.setAttribute("data-full", ""); else node.removeAttribute("data-full"); add.textContent = items.length ? "Add another" : "Add photos"; api.changed(items.length); }
    add.onclick = function () { input.value = ""; input.click(); };
    input.onchange = function () {
      msg.textContent = "";
      var files = [].slice.call(input.files), room = MAX - items.length - waiting;
      if (files.length > room) msg.textContent = "A post can hold up to " + MAX + " photos.";
      files.slice(0, Math.max(0, room)).forEach(function (f) {
        waiting++;
        FlyPhoto.shrink(f, 900000).then(function (url) {
          var x = el("button", { type: "button", "aria-label": "Remove this photo", text: "×" }), th = el("div", { "class": "fx-th" }, [el("img", { src: url, alt: "Your photo" }), x]), item = { url: url };
          x.onclick = function () { items.splice(items.indexOf(item), 1); th.remove(); sync(); };
          items.push(item); node.insertBefore(th, add);
        }).catch(function (e) { msg.textContent = e.message; }).then(function () { waiting--; sync(); });
      });
    };
    return api;
  }
  // /forum?new=1 opens the form, as the home page, the river pages and the stocking maps link to it; &cat= and &title= fill it in.
  var ask = new URLSearchParams(location.search);
  function form(kind, mount) {
    var msg = el("div", { "class": "fx-msg", role: "status" });
    var body = el("textarea", { rows: "4", maxlength: kind === "thread" ? "6000" : "4000", required: "" });
    var name = el("input", { type: "text", maxlength: "30", autocomplete: "given-name", placeholder: "Your name" });
    var trap = el("input", { type: "text", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" });
    var btn = el("button", { type: "submit", "class": "cta", text: kind === "thread" ? "Post thread" : "Post reply" });
    var parts = [], pics = photos(msg);
    var title, cat;
    if (kind === "thread") {
      cat = el("select", { required: "" });
      cat.appendChild(el("option", { value: "", text: "Choose a category" }));
      var list = []; try { list = JSON.parse(mount.getAttribute("data-cats") || "[]"); } catch (e) {}
      list.forEach(function (c) { var o = el("option", { value: c[0], text: c[1] }); if (c[0] === (ask.get("cat") || mount.getAttribute("data-cat"))) o.selected = true; cat.appendChild(o); });
      title = el("input", { type: "text", maxlength: "120", required: "", placeholder: "e.g. What's working on the Hiwassee?" });
      title.value = (ask.get("title") || "").slice(0, 120);
      // One tap instead of a menu: the category buttons set the menu behind them.
      var cats = el("fieldset", { "class": "fx-cats" }, [el("legend", { text: "Where does it go?" })]);
      var mark = function () { [].forEach.call(cats.querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String(b.value === cat.value)); }); };
      list.forEach(function (c) { var b = el("button", { type: "button", value: c[0], text: c[1] }); b.onclick = function () { cat.value = c[0]; mark(); }; cats.appendChild(b); });
      mark();
      parts.push(field("Your question or topic", title), cats);
    }
    if (kind === "thread") body.required = false;
    parts.push(field(kind === "thread" ? "Details (optional)" : "Your reply", body), pics.node);
    pics.changed = function (n) { body.required = kind !== "thread" && !n; };
    var nameRow = field("Your name", name);
    parts.push(nameRow); nameRow.hidden = !!auth(); A.on(function (a) { nameRow.hidden = !!a; });
    parts.push(el("div", { "class": "hp", "aria-hidden": "true" }, [field("Leave this empty", trap)]), msg, btn);
    var f = el("form", { "class": "fx-form" }, parts);
    f.addEventListener("focusin", function () { flyTrack("form_open", { form: kind }); }, { once: true });
    f.onsubmit = function (ev) {
      ev.preventDefault();
      msg.textContent = "";
      if (pics.busy()) { msg.textContent = "Your photos are still getting ready. Try again in a moment."; return; }
      if (kind === "thread" && !cat.value) { msg.textContent = "Tap where it goes."; cats.scrollIntoView({ block: "center" }); return; }
      btn.disabled = true; var label = btn.textContent; btn.textContent = "Posting…";
      var ready = auth() ? Promise.resolve() : (name.value.trim() ? enter(name.value) : Promise.reject(new Error("Add your name first.")));
      ready.then(function () {
        var payload = kind === "thread"
          ? { op: "thread", category: cat.value, title: title.value, body: body.value, photos: pics.list(), website: trap.value }
          : { op: "reply", thread: mount.getAttribute("data-thread"), body: body.value, photos: pics.list(), website: trap.value };
        return call("/api/forum", "POST", payload);
      }).then(function (j) {
        flyTrack("forum_post", { kind: kind, category: cat ? cat.value : "", photos: pics.list().length });
        // The page is cached for a few seconds; the extra query makes the new post show at once.
        var u = String(j.url || "/forum"), at = u.indexOf("#"), hash = at < 0 ? "" : u.slice(at), path = at < 0 ? u : u.slice(0, at);
        location.href = path + (path.indexOf("?") < 0 ? "?" : "&") + "n=" + Date.now() + (j.held ? "&held=" + j.held : "") + hash;
      }).catch(function (e) { msg.textContent = e.message; btn.disabled = false; btn.textContent = label; });
    };
    mount.appendChild(f);
  }

  /* ---------- report, remove, admin ---------- */
  function post(body) { return call("/api/forum", "POST", body); }
  function done(btn, text) { btn.textContent = text; btn.disabled = true; }
  function actions() {
    document.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("button[data-report],button[data-own],button[data-act]");
      if (!b) return;
      var id, kind;
      if (b.hasAttribute("data-act")) { var box = b.closest("[data-mod]"); id = box.getAttribute("data-id"); kind = box.getAttribute("data-mod"); }
      else { id = b.getAttribute("data-id"); kind = b.getAttribute("data-report") || b.getAttribute("data-own"); }
      if (b.hasAttribute("data-report")) {
        if (!auth()) { A.ask("Sign in to report a post.").then(function (ok) { if (ok) b.click(); }); return; }
        if (!window.confirm("Report this post to the moderators?")) return;
        post({ op: "report", kind: kind, id: id, reason: "" }).then(function (j) { done(b, j.hidden ? "Reported and hidden" : "Reported"); }).catch(function (e) { window.alert(e.message); });
      } else if (b.hasAttribute("data-own")) {
        if (!window.confirm("Remove your post?")) return;
        post({ op: "remove", kind: kind, id: id }).then(function () { location.reload(); }).catch(function (e) { window.alert(e.message); });
      } else {
        var act = b.getAttribute("data-act");
        if (act === "delete" && !window.confirm("Delete this for good?")) return;
        post({ op: "mod", kind: kind, id: id, action: act, v: Number(b.closest("[data-mod]").getAttribute("data-v")) || undefined }).then(function () {
          if (kind === "thread" && act === "delete") location.href = "/forum"; else location.reload();
        }).catch(function (e) { window.alert(e.message); });
      }
    });
  }
  function reveal() {
    var own = {}, yours = document.querySelector("[data-profile-open] > span");
    if (yours) { yours.textContent = me.profile ? "Edit yours" : "Add yours"; document.querySelector(".mb .plus").textContent = me.profile ? "✎" : "+"; }
    first();
    me.own.threads.concat(me.own.posts).forEach(function (id) { own[id] = true; });
    [].forEach.call(document.querySelectorAll("button[data-own]"), function (b) { if (own[b.getAttribute("data-id")] || me.admin) b.hidden = false; });
    if (me.admin) {
      [].forEach.call(document.querySelectorAll("[data-mod]"), function (s) { s.hidden = false; });
      var panel = document.getElementById("fx-mod");
      if (panel && !panel.getAttribute("data-on")) {
        panel.setAttribute("data-on", "1");
        call("/api/forum?op=reported", "GET").then(function (j) {
          var list = document.getElementById("fx-mod-list");
          var rows = [].concat(j.threads.map(function (t) { return { kind: "thread", id: t.id, text: t.title + ": " + t.body, by: t.by, hidden: t.hidden, reports: t.reports, author: t.author }; }),
            j.posts.map(function (p) { return { kind: "post", id: p.id, text: p.body, by: p.by, hidden: p.hidden, reports: p.reports, author: p.author }; }));
          (j.photos || []).forEach(function (p) {
            var im = el("img", { alt: "Photo waiting for review", style: "display:block;max-width:220px;max-height:220px;border-radius:8px;margin:6px 0" });
            fetch("/forum/photo/" + p.id + ".jpg", { headers: { Authorization: "Bearer " + auth().token } }).then(function (r) { return r.blob(); }).then(function (b) { im.src = URL.createObjectURL(b); });
            list.appendChild(el("div", {}, [el("b", { text: p.author + "'s photo is waiting" }), im, el("span", { "data-mod": "photo", "data-id": p.id }, [el("button", { type: "button", "data-act": "approve", text: "Show it" }), " ", el("button", { type: "button", "data-act": "delete", text: "Delete" })])]));
          });
          (j.profiles || []).forEach(function (p) {
            var im = p.photo && el("img", { alt: p.first + "'s profile photo", style: "display:block;width:120px;height:120px;border-radius:50%;object-fit:cover;margin:6px 0" });
            if (im) fetch(p.photo, { headers: { Authorization: "Bearer " + auth().token }, cache: "no-store" }).then(function (r) { return r.blob(); }).then(function (b) { im.src = URL.createObjectURL(b); });
            list.appendChild(el("div", {}, [el("b", { text: p.first + "'s profile " + (p.hidden ? "is waiting" : "is up") + (p.reports ? " (" + p.reports + (p.reports === 1 ? " report)" : " reports)") : "") }), im || "", el("p", { text: p.about }), el("span", { "data-mod": "profile", "data-id": p.id, "data-v": p.v }, [el("button", { type: "button", "data-act": "approve", text: p.hidden ? "Show it" : "Keep it" }), " ", el("button", { type: "button", "data-act": "delete", text: "Delete" })])]));
          });
          if (!rows.length) { if (!(j.photos || []).length && !(j.profiles || []).length) list.textContent = "Nothing hidden or reported."; panel.hidden = false; return; }
          var ul = el("ul");
          rows.forEach(function (r) {
            var li = el("li", {}, [el("b", { text: r.author + ": " }), r.text.slice(0, 160), " ", el("span", { "class": "muted", text: "(" + r.reports + " reports" + (r.hidden ? ", hidden" + (r.by ? " by " + r.by : "") : "") + ") " })]);
            var box = el("span", { "data-mod": r.kind, "data-id": r.id }, [
              el("button", { type: "button", "data-act": r.hidden ? "unhide" : "hide", text: r.hidden ? "Restore" : "Hide" }), " ",
              el("button", { type: "button", "data-act": "delete", text: "Delete" })]);
            li.appendChild(box); ul.appendChild(li);
          });
          list.appendChild(ul); panel.hidden = false;
        }).catch(function () {});
      }
    }
  }

  /* ---------- members (lib/profiles.js) ---------- */
  // Your own comes first, and a tap on it opens it. Without one, that place says "Add yours".
  function first() {
    var p = A.mine(), ul = document.querySelector(".mb ul"), b = p && ul && [].filter.call(ul.querySelectorAll("[data-member]"), function (n) { return JSON.parse(n.getAttribute("data-member")).id === p.id; })[0];
    if (!b) return; ul.querySelector("[data-profile-open]").parentNode.hidden = true; ul.insertBefore(b.parentNode, ul.firstChild); b.lastElementChild.textContent = "You"; ul.scrollLeft = 0;
  }
  function people() {
    document.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-member],[data-profile-open]"); if (!b) return;
      A.profile().then(function (P) {
        return b.hasAttribute("data-member") ? P.card(JSON.parse(b.getAttribute("data-member")), { origin: b.closest(".mb") ? "members" : "thread", admin: me.admin }) : P.edit("forum");
      }).catch(function (e) { window.alert(e.message); });
    });
    // Members are asked for here, not written in the page, so search engines and AI tools don't get them.
    var ul = document.querySelector(".mb ul"), t = document.getElementById("fx-thread");
    if (ul) call("/api/profile?op=members", "GET").then(function (j) { ul.insertAdjacentHTML("beforeend", j.html); return A.ready.then(first); }).catch(function () {});
    if (t) call("/api/profile?op=thread&id=" + encodeURIComponent(t.getAttribute("data-id")), "GET").then(function (j) {
      Object.keys(j.by).forEach(function (id) { var p = document.getElementById(id), by = p && p.querySelector(".fx-by"); if (by) by.insertAdjacentHTML("afterbegin", j.by[id]); });
    }).catch(function () {});
    if (/[?&]profile=1/.test(location.search)) A.profile().then(function (P) { P.edit("app"); }).catch(function () {});   // from the app's home page
  }

  function start() {
    var main = document.querySelector("main");
    if (!main) return;
    if (!document.querySelector("[data-fx]") && !document.querySelector("[data-report]")) return;
    var band = document.querySelector(".mb"), top = band ? band.nextSibling : main.firstChild;
    who = el("div", { "class": "fx-who" });
    main.insertBefore(who, document.querySelector("main > .lede + *, main > .fx-meta + *") || top);   // under the page's own words, not above its heading
    var held = /[?&]held=(\d)/.exec(location.search);
    if (held) main.insertBefore(el("p", { "class": "fx-note", role: "status", text: (held[1] === "1" ? "Your photo is" : held[1] + " of your photos are") + " waiting for a quick review before showing here." }), who);
    renderWho();
    [].forEach.call(document.querySelectorAll("[data-fx]"), function (m) { m.textContent = ""; form(m.getAttribute("data-fx"), m); });
    var fresh = document.querySelector("details.fx-new");
    if (fresh && ask.get("new")) { fresh.open = true; setTimeout(function () { fresh.scrollIntoView({ block: "start" }); }, 0); }   // straight to the form, past the header and the members
    actions(); people();
    function mine() { renderWho(); if (auth()) call("/api/forum?op=me", "GET").then(function (j) { me = j; reveal(); }).catch(function () {}); }
    A.on(mine); A.ready.then(mine);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

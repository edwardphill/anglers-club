// Profiles in the browser (lib/profiles.js): the form for your own, and the card for anyone else's. public/signin.js loads
// this the first time it is needed, on any page: FlyAuth.profile().then(function (P) { ... })
//   P.edit(origin)        opens the form, signing in with Google first; resolves once it is closed
//   P.card(member, opts)  opens someone's card, with their Master Angler progress, hit list, trout count, Fly Board photos and forum threads: { id, first, about, photo }; opts: { origin, admin }
(function () {
  "use strict";
  var A = window.FlyAuth || window.flyApp, OUT = 480;
  var css = document.createElement("style");
  css.textContent = "dialog.pf{border:0;border-radius:14px;padding:20px;overflow-x:hidden;width:min(400px,100vw - 24px);max-height:94dvh;box-sizing:border-box;color:#0C1A14;background:#F6F8F6;font:16px/1.5 Source Sans,system-ui,sans-serif}.pf::backdrop{background:rgba(10,20,15,.55)}.pf [hidden]{display:none!important}.pf h2{margin:0;outline:0;font-size:1.3rem;line-height:1.2}.pf p{margin:8px 0;overflow-wrap:anywhere}.pf .m{color:#55655C;font-size:.92rem}" +
    ".pf form{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin-top:14px}.pf label{display:grid;gap:6px;font-weight:500;font-size:.92rem}.pf input[type=text],.pf textarea{font:inherit;line-height:1.4;border:1px solid #B9C7BF;border-radius:8px;min-height:46px;padding:10px 11px;background:#fff;color:inherit;width:100%;box-sizing:border-box}.pf textarea{resize:vertical}" +
    ".pf-p{display:flex;flex-wrap:wrap;align-items:center;gap:14px}.pf-p canvas,.pf-c .f{width:132px;height:132px;flex:none;border-radius:50%;background:#E8F3EE;box-shadow:0 0 0 4px #F6F8F6}.pf-m{display:block;width:calc(100% + 40px);max-width:none;height:112px;margin:-20px -20px 0;object-fit:cover;object-position:0 100%}.pf-m+h2{margin-top:18px}.pf-p canvas.on{cursor:grab;touch-action:none}.pf-p>div{display:grid;gap:8px;justify-items:start;min-width:0;flex:1 1 136px}.pf-p label{width:100%}.pf .pf-p .b{padding:0 10px}.pf input[type=range]{width:100%;accent-color:#0F6B4F;margin:0;height:28px}" +
    ".pf .b{font:inherit;font-weight:500;line-height:1;border-radius:8px;min-height:46px;padding:0 18px;white-space:nowrap;cursor:pointer;border:1px solid #B9C7BF;background:#fff;color:inherit}.pf .b.go{background:#0F3D2E;border-color:#0F3D2E;color:#fff}.pf .b[disabled]{opacity:.6}.pf .t{background:none;border:0;padding:10px 0;font:inherit;color:#0F6B4F;text-decoration:underline;cursor:pointer}.pf-r{display:flex;flex-wrap:wrap;gap:4px 20px;align-items:center}.pf .e{color:#9A2D1F;margin:0}.pf .e:empty{display:none}.pf :focus-visible{outline:3px solid #1F5F8B;outline-offset:2px}" +
    ".pf .do{text-align:left}.tls{display:grid;grid-template-columns:1fr 1fr;gap:0 20px;margin:18px 0 0;border-top:1px solid #DCE4DF}.tl{display:block;padding:14px 0 16px;color:inherit;text-decoration:none;font-size:.88rem;line-height:1.4}.tl:only-child{grid-column:1/-1}.tl .n{display:flex;align-items:center;gap:10px;min-height:52px;color:#0C1A14}.tl b{font-size:2.3rem;font-weight:600;line-height:1;letter-spacing:-.04em;font-variant-numeric:tabular-nums}.tl strong{display:block;font-size:.94rem;font-weight:600}.tl:hover b,.tl:hover strong{color:#0F6B4F}.tl>span:last-child{color:#55655C}.tl .pt{display:block;width:52px;flex:none}.tl .pt svg{display:block;width:100%}.tl .bar{display:block;height:3px;border-radius:2px;background:#DCE4DF;margin:4px 0 10px}.tl .bar.no{background:none}.tl .bar i{display:block;height:100%;border-radius:2px;background:#0F6B4F}.go{margin-left:auto;flex:none;color:#8DA096;font-size:1.4rem;line-height:1;font-weight:400}" +
    ".phs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:4px 0 16px}.phs a{display:block;border-radius:6px;overflow:hidden}.phs a:only-child{grid-column:span 2}.phs img{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:#E8F3EE}.do h3{font-size:1rem;font-weight:600;margin:0;padding:18px 0 6px;border-top:1px solid #DCE4DF}.do ul{list-style:none;margin:0;padding:0}.rw{display:flex;align-items:center;gap:10px;min-height:48px;box-sizing:border-box;padding:8px 0;color:inherit;text-decoration:none;line-height:1.35}.do li+li:not([hidden]){border-top:1px solid #DCE4DF}.rw>span:first-child{min-width:0;overflow-wrap:anywhere}.rw .m{margin-left:auto;white-space:nowrap;font-size:.86rem}.rw .m+.go{margin-left:0}.rw:hover>span:first-child{color:#0F6B4F;text-decoration:underline}.pf .all{width:100%;margin:6px 0 16px}" +
    ".pf-x{position:sticky;top:0;z-index:2;float:right;width:44px;height:44px;margin:-10px -10px -34px 0;border:0;border-radius:50%;background:#fff;box-shadow:0 1px 5px rgba(10,20,15,.28);color:#0C1A14;font:400 1.7rem/1 Source Sans,system-ui,sans-serif;cursor:pointer}@media(max-width:640px){dialog.pf-c{width:100%;max-width:none;height:100dvh;max-height:none;margin:0;border-radius:0;padding-bottom:max(28px,env(safe-area-inset-bottom,0px))}}" +
    ".nx{display:flex;text-align:left;align-items:center;gap:10px;margin-top:18px;padding:10px 14px 10px 6px;border:1px solid #DCE4DF;border-radius:10px;background:#fff;color:inherit;text-decoration:none;font-size:.94rem;line-height:1.35}.nx svg{flex:none}.nx b,.nx span span{display:block}.nx b{font-size:1.06rem}.nx .m{font-size:.86rem}" +
    ".pf-c{text-align:center}.pf-c .f{object-fit:cover;display:grid;place-items:center;position:relative;margin:-66px auto 14px;font-size:3.2rem;font-weight:700;line-height:1;color:#0F3D2E}.pf-c .pf-r{justify-content:center;margin-top:8px}" +
    // On a computer: who they are on the left, what they've done on the right.
    "@media(min-width:861px){dialog.pf-c{width:min(960px,100vw - 64px);max-height:min(860px,92dvh);padding:20px 32px 28px;overscroll-behavior:contain}.pf-c .pf-m{width:calc(100% + 64px);height:150px;margin:-20px -32px 0}.pf-c .pf-x{margin-right:-20px}.pf-w{display:grid;grid-template-columns:260px minmax(0,1fr);grid-template-rows:auto 1fr;gap:0 40px;align-items:start;text-align:left}.pf-c .f{width:168px;height:168px;margin:-84px 0 16px}.pf-c h2{font-size:1.7rem}.pf-c .pf-r{justify-content:flex-start;gap:8px;margin-top:14px}.pf-c .pf-e{gap:20px}.pf-c .pf-l .b{padding:0 14px}.pf-l .nx{padding:10px 12px;flex-wrap:wrap}.pf-w .do{grid-column:2;grid-row:1/3;display:grid;grid-template-columns:1fr 1fr;gap:0 32px;align-items:start;padding-top:4px}.pf-w .w,.pf-w .tls{grid-column:1/-1}.pf-w .tls{grid-template-columns:repeat(var(--n),1fr);gap:0 32px;margin:0;border:0}.pf-w .tl:only-child{max-width:260px}.w .phs{grid-template-columns:repeat(6,1fr)}.pf-e button:first-child{display:none}.pf-w .all{width:auto}.phs a:hover img{opacity:.88}}";
  document.head.appendChild(css);

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === "text") n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function call(body, url) {
    var a = A.get(), h = { "Content-Type": "application/json" }; if (a) h.Authorization = "Bearer " + a.token;
    return fetch(url || "/api/profile", { method: body ? "POST" : "GET", headers: h, body: body ? JSON.stringify(body) : undefined }).catch(function () { flyTrack("request_failed", { endpoint: "profile", status: "offline" }); throw new Error("The connection dropped. Try again."); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) A.set(null); else if (!r.ok) flyTrack("request_failed", { endpoint: "profile", status: String(r.status) });
        if (!r.ok) throw new Error(j.error || "Something went wrong. Try again.");
        return j;
      });
    });
  }
  function dialog(title, cls) {
    var t = el("h2", { text: title, id: "pf-t", tabindex: "-1", autofocus: "" }), d = el("dialog", { "class": "pf" + (cls || ""), "aria-labelledby": "pf-t" }, [el("img", { "class": "pf-m", src: "/ridge.svg", alt: "" }), t]);
    document.body.appendChild(d); d.addEventListener("close", function () { d.remove(); });
    return d;
  }
  function open(d) { d.showModal(); return new Promise(function (ok) { d.addEventListener("close", ok); }); }

  // The round window onto a photo: drag to move it, slide to zoom. What shows is what is saved.
  function cropper(changed) {
    var c = el("canvas", { width: OUT, height: OUT, role: "img", "aria-label": "Your photo" }), g = c.getContext("2d"), img = null, z = 1, x = 0, y = 0, from = null;
    function draw() {
      g.fillStyle = "#E8F3EE"; g.fillRect(0, 0, OUT, OUT);
      if (!img) { g.fillStyle = "#8DA096"; g.beginPath(); g.arc(240, 190, 78, 0, 7); g.arc(240, 460, 150, 0, 7); g.fill(); return; }
      var k = z * OUT / Math.min(img.width, img.height), w = img.width * k, h = img.height * k;
      x = Math.min(0, Math.max(OUT - w, x)); y = Math.min(0, Math.max(OUT - h, y));
      g.drawImage(img, x, y, w, h);
    }
    function moved() { draw(); changed(); }
    function drop() { from = null; }
    c.onpointerdown = function (e) { if (!img) return; from = [e.clientX, e.clientY, x, y]; c.setPointerCapture(e.pointerId); };
    c.onpointermove = function (e) { if (!from) return; var s = OUT / c.clientWidth; x = from[2] + (e.clientX - from[0]) * s; y = from[3] + (e.clientY - from[1]) * s; moved(); };
    c.onpointerup = drop; c.onpointercancel = drop;
    c.onkeydown = function (e) { var m = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key]; if (!m || !img) return; e.preventDefault(); x += m[0]; y += m[1]; moved(); };
    draw();
    return {
      node: c,
      zoom: function (to) { var mid = OUT / 2, r = to / z; x = mid - (mid - x) * r; y = mid - (mid - y) * r; z = to; moved(); },
      // Loading redraws it on a canvas first, which turns it upright and keeps dragging quick with a large photo.
      load: function (src) {
        return new Promise(function (ok, no) {
          var i = new Image();
          i.onerror = function () { no(new Error("This browser can't open that photo. Try a JPEG, or add it from your phone.")); };
          i.onload = function () {
            var k = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), t = document.createElement("canvas");
            t.width = Math.max(1, Math.round(i.naturalWidth * k)); t.height = Math.max(1, Math.round(i.naturalHeight * k)); t.getContext("2d").drawImage(i, 0, 0, t.width, t.height);
            img = t; z = 1; var s = OUT / Math.min(t.width, t.height); x = (OUT - t.width * s) / 2; y = (OUT - t.height * s) / 2;
            c.classList.add("on"); c.tabIndex = 0; c.setAttribute("aria-label", "Your photo. Drag it, or use the arrow keys, to move it."); draw(); ok();
          };
          i.src = src;
        });
      },
      clear: function () { img = null; c.classList.remove("on"); c.removeAttribute("tabindex"); c.setAttribute("aria-label", "No photo yet"); draw(); },
      b64: function () { return c.toDataURL("image/jpeg", 0.86).split(",")[1]; }
    };
  }

  function edit(origin) {
    return A.ask("Sign in with Google to add your profile.", true).then(function (ok) {
      var a = A.get();
      if (!ok || !a || !a.user || !a.user.google) return;
      return call().then(function (j) { return form(j, origin || "account"); }).catch(function (e) { window.alert(e.message); });
    });
  }
  function form(j, origin) {
    var had = j.profile, touched = false, has = !!(had && had.photo), d = dialog("Your profile");
    var pic = cropper(function () { touched = true; }), file = el("input", { type: "file", accept: "image/*", hidden: "" }), pick = el("button", { type: "button", "class": "b" }), off = el("button", { type: "button", "class": "t", text: "Remove photo" });
    var range = el("input", { type: "range", min: "1", max: "4", step: "0.02", value: "1" }), zoom = el("label", {}, ["Zoom", range]);
    var first = el("input", { type: "text", maxlength: "30", autocomplete: "given-name", required: "" }), about = el("textarea", { rows: "3", maxlength: "160", placeholder: "Where you fish, what you tie, what you're after" });
    var err = el("p", { "class": "e", role: "alert" }), go = el("button", { type: "submit", "class": "b go", text: "Save profile" }), no = el("button", { type: "button", "class": "t", text: "Close" }), down = el("button", { type: "button", "class": "t", text: "Take my profile down" });
    function sync() { pick.textContent = has ? "Change photo" : "Add a photo"; off.hidden = zoom.hidden = !has; }
    first.value = had ? had.first : j.first; about.value = had ? had.about : ""; down.hidden = !had; sync();
    d.appendChild(el("p", { "class": "m", text: "This shows at the top of the forum and next to your posts there, with your fish counts, hit list, Fly Board photos, forum threads and the news stories you upvote. Your email never shows." }));
    if (had && had.status === "held") d.appendChild(el("p", { text: "Your profile is waiting for a quick review before it shows." }));
    var f = el("form", { novalidate: "" }, [el("div", { "class": "pf-p" }, [pic.node, el("div", {}, [pick, zoom, off])]), file, el("label", {}, ["First name", first]), el("label", {}, ["About you", about]), err, el("div", { "class": "pf-r" }, [go, no, down])]);
    d.appendChild(f);
    if (has) pic.load(had.photo).catch(function () { has = false; sync(); });
    flyTrack("form_open", { form: "profile", origin: origin });
    pick.onclick = function () { file.value = ""; file.click(); };
    file.onchange = function () {
      var x = file.files[0]; if (!x) return; err.textContent = "";
      var u = URL.createObjectURL(x);
      pic.load(u).then(function () { has = touched = true; range.value = "1"; sync(); }).catch(function (e) { err.textContent = e.message; }).then(function () { URL.revokeObjectURL(u); });
    };
    range.oninput = function () { pic.zoom(Number(range.value)); };
    off.onclick = function () { pic.clear(); has = false; touched = true; sync(); pick.focus(); };
    no.onclick = function () { d.close(); };
    down.onclick = function () {
      if (!window.confirm("Take your profile down? Your photo and what you wrote are deleted.")) return;
      call({ op: "remove" }).then(function () { flyTrack("profile_remove"); after(d, ""); }).catch(function (e) { err.textContent = e.message; });
    };
    f.onsubmit = function (ev) {
      ev.preventDefault(); err.textContent = "";
      if (!first.value.trim()) { err.textContent = "Add your first name."; first.focus(); return; }
      var body = { op: "save", first: first.value, about: about.value }; if (touched) body.photo = has ? pic.b64() : "";
      go.disabled = true; go.textContent = "Saving…";
      call(body).then(function (r) {
        flyTrack("profile_save", { kind: had ? "edit" : "new", result: r.status === "held" ? "waiting" : "posted", filled: ["first", about.value.trim() && "about", has && "photo"].filter(Boolean).join(",") });
        after(d, r.status);
      }).catch(function (e) { err.textContent = e.message; go.disabled = false; go.textContent = "Save profile"; });
    };
    return open(d);
  }
  // On the forum the page is drawn again, so the change shows; anywhere else, the dialog says where to see it.
  function after(d, status) {
    A.again();
    var forum = /^\/forum(\/|$)/.test(location.pathname);
    if (forum && status !== "held") { var u = new URL(location.href); u.searchParams.delete("profile"); u.searchParams.set("n", Date.now()); location.replace(u.pathname + u.search + u.hash); return; }
    d.textContent = "";
    var x = el("button", { type: "button", "class": "t", text: "Close" }); x.onclick = function () { d.close(); };
    d.appendChild(el("h2", { id: "pf-t", text: !status ? "Your profile is down" : status === "held" ? "Saved" : "Your profile is up" }));
    d.appendChild(el("p", { role: "status", text: !status ? "Your photo and what you wrote are deleted." : status === "held" ? "It's waiting for a quick review before it shows on the forum." : "You're at the top of the forum now." }));
    d.appendChild(el("div", { "class": "pf-r" }, status && !forum ? [el("a", { href: "/forum", text: "Go to the forum" }), x] : [x]));
    x.focus();
  }

  // What they've been up to, once it arrives. On your own card, what's missing is somewhere to start.
  function tile(href, icon, big, title, small, part) {
    return el("a", { "class": "tl", href: href }, [el("span", { "class": "n" }, [icon || "", el("b", { text: String(big) }), el("span", { "class": "go", "aria-hidden": "true", text: "›" })]),
      el("span", { "class": "bar" + (part == null ? " no" : "") }, [el("i", { style: "width:" + Math.min(100, part || 0) + "%" })]), el("strong", { text: title }), el("span", { text: small })]);
  }
  // A few to start with, and the rest on a tap.
  function more(box, list, items, first, words) {
    items.forEach(function (n, i) { n.hidden = i >= first; list.appendChild(n); }); box.appendChild(list);
    if (items.length <= first) return;
    var b = el("button", { type: "button", "class": "b all", text: words }); box.appendChild(b);
    b.onclick = function () { items.forEach(function (n) { n.hidden = false; }); b.remove(); var f = items[first].querySelector("a"); if (f) f.focus(); };
  }
  function doings(box, j, first, side) {
    var tl = el("div", { "class": "tls" }), t = j.tarp, c = j.trout, h = j.challenge, s = function (n, one, many) { return n + " " + (n === 1 ? one : many); };
    if (j.trip) {
      var tr = el("a", { "class": "nx", href: "/cast-map" });
      tr.innerHTML = j.trip.art;   // our own drawing, from the server
      tr.appendChild(el("span", {}, [el("span", { "class": "m", text: "Fishing" }), el("b", { text: j.trip.river })])); tr.appendChild(el("span", { "class": "go", "aria-hidden": "true", text: "›" })); side.appendChild(tr);
    }
    if (t) {
      var pt = t.patch ? el("span", { "class": "pt" }) : ""; if (pt) pt.innerHTML = t.patch;   // our own drawing, from the server
      tl.appendChild(tile("/tennessee-master-angler" + (j.you ? "" : "#lb"), pt, t.species, "Master Angler", "of " + t.of + " species. " + (t.next ? t.next.left + " more " + (t.next.of === "fish" ? "fish " : "") + "for patch " + t.next.r + "." : "All five patches."), t.species * 100 / t.of));
    } else if (j.you) tl.appendChild(tile("/tennessee-master-angler", "", 0, "Master Angler", "Log a trophy fish to start on the patches.", 0));
    if (c) tl.appendChild(tile("/trout", "", c.caught, "Trout caught", "of " + c.of + " on the Trout Map.", c.caught * 100 / c.of));
    else if (j.you) tl.appendChild(tile("/trout", "", 0, "Trout caught", "Check off the trout you've caught.", 0));
    if (j.cast) tl.appendChild(tile("/cast-map", "", j.cast.points, "Cast Map points", "from " + s(j.cast.spots, "spot", "spots") + "."));
    else if (j.you) tl.appendChild(tile("/cast-map", "", 0, "Cast Map points", "Pick the river you're fishing to start."));
    if (h.have.length || (j.you && h.when !== "over")) tl.appendChild(tile(h.path, "", h.have.length, "Three-State Trout", h.have.length === 3 ? "Finished in Tennessee, North Carolina and Georgia." : h.have.length ? "of 3 states: " + h.have.join(" and ") + "." : h.when === "soon" ? "It starts January 1, " + h.year + "." : "Pin a trout from Tennessee, North Carolina and Georgia.", h.have.length * 100 / 3));
    tl.style.setProperty("--n", tl.children.length);
    if (tl.firstChild) box.appendChild(tl);
    var sec;   // each part under a heading is a block of its own, so a computer can set them side by side
    function part(title, cls) { sec = el("section", cls ? { "class": cls } : {}, [el("h3", { text: title })]); box.appendChild(sec); }
    if (j.photos.length) {
      part(s(j.photoCount, "photo", "photos") + " on the Fly Board", j.photos.length > 3 ? "w" : "");
      more(sec, el("div", { "class": "phs" }), j.photos.map(function (x) { return el("a", { href: x.path }, [el("img", { src: x.src, alt: x.alt || "A catch on the Fly Board", loading: "lazy" })]); }), 6, j.photos.length < j.photoCount ? "Show the newest " + j.photos.length : "Show all " + j.photos.length);
    } else if (j.you) { part("Photos"); sec.appendChild(row("/fly-board", "Pin a fish on the Fly Board")); }
    if (j.flyers.length) {
      part("For sale and events");
      sec.appendChild(el("ul", {}, j.flyers.map(function (x) { return el("li", {}, [row(x.path, x.title, x.sale ? "For sale" : "Event")]); })));
    }
    if (j.threads.length) {
      part("In " + s(j.threadCount, "forum thread", "forum threads"));
      more(sec, el("ul", {}), j.threads.map(function (x) { return el("li", {}, [row(x.path, x.title, x.started ? "Started it" : "Replied")]); }), 3, j.threads.length < j.threadCount ? "Show the newest " + j.threads.length : "Show all " + j.threads.length);
    } else if (j.you) { part("Forum"); sec.appendChild(row("/forum?new=1", "Start a thread")); }
    if (j.news && j.news.length) {
      part("Upvoted " + s(j.newsCount, "news story", "news stories"));
      more(sec, el("ul", {}), j.news.map(function (x) { var a = row(x.url, x.title); a.rel = "noopener"; return el("li", {}, [a]); }), 3, j.news.length < j.newsCount ? "Show the newest " + j.news.length : "Show all " + j.news.length);
    } else if (j.you) { part("News"); sec.appendChild(row("/news", "Upvote a story on the News page")); }
    if (j.hits.length || j.you) {
      part(j.hits.length ? "Going after " + (j.hits.length === 1 ? "this fish" : "these " + j.hits.length + " fish") : "Hit list");
      if (j.hits.length) more(sec, el("ul", {}), j.hits.map(function (x) { return el("li", {}, [row("/tennessee-master-angler", x.name, x.min + " in. or longer")]); }), 4, "Show all " + j.hits.length);
      if (j.you) sec.appendChild(row("/tennessee-master-angler#hit-list", j.hits.length ? "Change your hit list" : "Pick the fish you're going after"));
    }
    if (!box.firstChild) box.appendChild(el("p", { "class": "m w", text: first + " hasn't logged a fish or posted anything yet." }));
    if (j.you) box.appendChild(el("p", { "class": "m w", text: "Other people see your fish counts, points and hit list only while you're on the leaderboards." }));
  }
  function row(href, words, small) { return el("a", { "class": "rw", href: href }, [el("span", { text: words }), small ? el("span", { "class": "m", text: small }) : "", el("span", { "class": "go", "aria-hidden": "true", text: "›" })]); }
  function card(p, opts) {
    opts = opts || {};
    var d = dialog(p.first, " pf-c"), face = p.photo ? el("img", { "class": "f", src: p.photo, alt: "" }) : el("div", { "class": "f", "aria-hidden": "true", text: Array.from(p.first)[0].toUpperCase() }),
      side = el("div", { "class": "pf-l" }, [face, d.lastChild]), page = el("div", { "class": "pf-w" }, [side]); d.appendChild(page);
    var shut = el("button", { type: "button", "class": "pf-x", "aria-label": "Close", text: "×" }); shut.onclick = function () { d.close(); }; d.insertBefore(shut, d.firstChild);
    d.addEventListener("click", function (e) { var b = d.getBoundingClientRect(); if (e.target === d && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) d.close(); });
    if (p.about) side.appendChild(el("p", { text: p.about }));
    var yours = el("div", { "class": "pf-r", hidden: "" }), ed = el("button", { type: "button", "class": "b", text: "Edit profile" }), ac = el("button", { type: "button", "class": "b", text: "Account" }); yours.appendChild(ed); yours.appendChild(ac); side.appendChild(yours);
    ed.onclick = function () { d.close(); edit("card"); }; ac.onclick = function () { d.close(); A.account(); };
    function isYours() { yours.hidden = false; r.hidden = true; }
    var box = el("div", { "class": "do" }); page.appendChild(box);
    var x = el("button", { type: "button", "class": "t", text: "Close" }), r = el("button", { type: "button", "class": "t", text: "Report" }), end = el("div", { "class": "pf-r pf-e" }, [x, r]);
    x.onclick = function () { d.close(); };
    r.onclick = function () {
      A.ask("Sign in to report a profile.").then(function (ok) {
        if (!ok || !window.confirm("Report this profile to the moderators?")) return;
        return call({ op: "report", id: p.id }).then(function () { flyTrack("member_report"); r.textContent = "Reported"; r.disabled = true; });
      }).catch(function (e) { window.alert(e.message); });
    };
    if (opts.admin) {
      var k = el("button", { type: "button", "class": "t", text: "Take down" }); end.appendChild(k);
      k.onclick = function () { if (window.confirm("Take this profile down? The photo and words are deleted.")) call({ op: "mod", kind: "profile", id: p.id, action: "delete" }, "/api/forum").then(function () { location.reload(); }).catch(function (e) { window.alert(e.message); }); };
    }
    page.appendChild(end); if (A.mine() && A.mine().id === p.id) isYours(); box.appendChild(el("p", { "class": "m", role: "status", text: "Loading…" }));
    call(null, "/api/profile?op=card&id=" + encodeURIComponent(p.id)).then(function (j) {
      if (j.since) d.querySelector("h2").insertAdjacentElement("afterend", el("p", { "class": "m", style: "margin:2px 0 0", text: "Here since " + new Date(j.since).toLocaleDateString("en-US", { month: "long", year: "numeric" }) }));
      if (j.you) isYours();
      box.textContent = ""; doings(box, j, p.first, side);
    }).catch(function () { box.textContent = ""; box.appendChild(el("p", { "class": "m", text: "The rest didn't load. Close this and try again." })); });
    flyTrack("member_open", { origin: opts.origin || "members" });
    return open(d);
  }
  window.FlyProfile = { edit: edit, card: card };
})();

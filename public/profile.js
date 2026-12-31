// Profiles in the browser (lib/profiles.js): the form for your own, and the card for anyone else's. public/signin.js loads
// this the first time it is needed, on any page: FlyAuth.profile().then(function (P) { ... })
//   P.edit(origin)        opens the form, signing in with Google first; resolves once it is closed
//   P.card(member, opts)  opens someone's card, with their Master Angler progress, hit list, trout count, Fly Board photos and forum threads: { id, first, about, photo }; opts: { origin, admin }
(function () {
  "use strict";
  var A = window.FlyAuth, OUT = 480;
  var css = document.createElement("style");
  css.textContent = "dialog.pf{border:0;border-radius:14px;padding:20px;overflow-x:hidden;width:min(400px,100vw - 24px);max-height:94dvh;box-sizing:border-box;color:#0C1A14;background:#F6F8F6;font:16px/1.5 Inter,system-ui,sans-serif}.pf::backdrop{background:rgba(10,20,15,.55)}.pf [hidden]{display:none!important}.pf h2{margin:0;outline:0;font-size:1.3rem;line-height:1.2}.pf p{margin:8px 0;overflow-wrap:anywhere}.pf .m{color:#55655C;font-size:.92rem}" +
    ".pf form{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin-top:14px}.pf label{display:grid;gap:6px;font-weight:500;font-size:.92rem}.pf input[type=text],.pf textarea{font:inherit;line-height:1.4;border:1px solid #B9C7BF;border-radius:8px;min-height:46px;padding:10px 11px;background:#fff;color:inherit;width:100%;box-sizing:border-box}.pf textarea{resize:vertical}" +
    ".pf-p{display:flex;flex-wrap:wrap;align-items:center;gap:14px}.pf-p canvas,.pf-c .f{width:132px;height:132px;flex:none;border-radius:50%;background:#E8F3EE;box-shadow:0 0 0 4px #F6F8F6}.pf-m{display:block;width:calc(100% + 40px);height:112px;margin:-20px -20px 0;object-fit:cover;object-position:0 100%}.pf-m+h2{margin-top:18px}.pf-p canvas.on{cursor:grab;touch-action:none}.pf-p>div{display:grid;gap:8px;justify-items:start;min-width:0;flex:1 1 136px}.pf-p label{width:100%}.pf .pf-p .b{padding:0 10px}.pf input[type=range]{width:100%;accent-color:#0F6B4F;margin:0;height:28px}" +
    ".pf .b{font:inherit;font-weight:500;line-height:1;border-radius:8px;min-height:46px;padding:0 18px;white-space:nowrap;cursor:pointer;border:1px solid #B9C7BF;background:#fff;color:inherit}.pf .b.go{background:#0F3D2E;border-color:#0F3D2E;color:#fff}.pf .b[disabled]{opacity:.6}.pf .t{background:none;border:0;padding:10px 0;font:inherit;color:#0F6B4F;text-decoration:underline;cursor:pointer}.pf-r{display:flex;flex-wrap:wrap;gap:4px 20px;align-items:center}.pf .e{color:#9A2D1F;margin:0}.pf .e:empty{display:none}.pf :focus-visible{outline:3px solid #1F5F8B;outline-offset:2px}" +
    ".pf .do{text-align:left}.tls{display:grid;grid-template-columns:repeat(auto-fit,minmax(138px,1fr));gap:0 20px;margin:18px 0 0;border-top:1px solid #DCE4DF}.tl{display:block;padding:14px 0;color:inherit;text-decoration:none;font-size:.88rem;line-height:1.4}.tl .n{display:flex;align-items:center;gap:10px;min-height:52px;color:#0C1A14}.tl b{font-size:2.3rem;font-weight:600;line-height:1;letter-spacing:-.04em;font-variant-numeric:tabular-nums}.tl b.w{font-size:1.1rem;letter-spacing:-.01em;line-height:1.2}.tl:hover b{color:#0F6B4F}.tl span{color:#55655C}.tl .pt{display:block;width:52px;flex:none}.tl .pt svg{display:block;width:100%}.tl .bar{display:block;height:3px;border-radius:2px;background:#DCE4DF;margin:4px 0 10px}.tl .bar i{display:block;height:100%;border-radius:2px;background:#0F6B4F}.phs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}.phs a{display:block;border-radius:6px;overflow:hidden}.phs img{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:#E8F3EE}.do h3{font-size:.92rem;font-weight:600;margin:0;padding:14px 0 6px;border-top:1px solid #DCE4DF}.do ul{list-style:none;margin:0;padding:0}.do li{border-top:1px solid #DCE4DF;overflow-wrap:anywhere}.hits li{display:flex;justify-content:space-between;gap:12px;padding:9px 0}.hits .m{white-space:nowrap}.do li a{display:block;padding:10px 0;color:#0F6B4F}" +
    ".nx{display:flex;align-items:center;gap:10px;margin-top:16px;padding:10px 14px 10px 6px;border:1px solid #DCE4DF;border-radius:10px;background:#fff;color:inherit;text-decoration:none;font-size:.94rem;line-height:1.35}.nx svg{flex:none}.nx b,.nx span span{display:block}.nx b{font-size:1.06rem}.nx .m{font-size:.86rem}" +
    ".pf-c{text-align:center}.pf-c .f{object-fit:cover;display:grid;place-items:center;position:relative;margin:-66px auto 14px;font-size:3.2rem;font-weight:700;line-height:1;color:#0F3D2E}.pf-c .pf-r{justify-content:center;margin-top:8px}";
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
    d.appendChild(el("p", { "class": "m", text: "This shows at the top of the forum and next to your posts there, with your fish counts, hit list, Fly Board photos and forum threads. Your email never shows." }));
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
  function tile(href, icon, big, small, part) {
    return el("a", { "class": "tl", href: href }, [el("span", { "class": "n" }, [icon || "", el("b", { "class": typeof big === "number" ? "" : "w", text: String(big) })]),
      part == null ? "" : el("span", { "class": "bar" }, [el("i", { style: "width:" + Math.min(100, part) + "%" })]), el("span", { text: small })]);
  }
  function doings(box, j) {
    var tl = el("div", { "class": "tls" }), t = j.tarp, c = j.trout, s = function (n, one, many) { return n + " " + (n === 1 ? one : many); };
    if (t) {
      var pt = t.patch ? el("span", { "class": "pt" }) : ""; if (pt) pt.innerHTML = t.patch;   // our own drawing, from the server
      tl.appendChild(tile("/tennessee-master-angler", pt, t.species, "of " + t.of + " Master Angler species. " + (t.next ? t.next.left + " more " + (t.next.of === "fish" ? "fish " : "") + "for patch " + t.next.r + "." : "All five patches."), t.species * 100 / t.of));
    } else if (j.you) tl.appendChild(tile("/tennessee-master-angler", "", "Master Angler", "Log a trophy fish to start on the patches.", 0));
    if (c) tl.appendChild(tile("/trout", "", c.caught, "of " + c.of + " trout caught on the trout map.", c.caught * 100 / c.of));
    else if (j.you) tl.appendChild(tile("/trout", "", "Trout map", "Check off the trout you've caught.", 0));
    if (j.cast) tl.appendChild(tile("/cast-map", "", j.cast.points, "points on the Cast Map, from " + s(j.cast.spots, "spot", "spots") + "."));
    else if (j.you) tl.appendChild(tile("/cast-map", "", "Cast Map", "Claim a spot to start your score."));
    if (j.trip) {
      var tr = el("a", { "class": "nx", href: "/cast-map" });
      tr.innerHTML = j.trip.art;   // our own drawing, from the server
      tr.appendChild(el("span", {}, [el("span", { "class": "m", text: "Fishing" }), el("b", { text: j.trip.river })])); box.appendChild(tr);
    }
    if (tl.firstChild) box.appendChild(tl);
    if (j.hits.length) {
      box.appendChild(el("h3", { text: "Targeting " + (j.hits.length === 1 ? "this fish" : "these " + j.hits.length + " fish") }));
      box.appendChild(el("ul", { "class": "hits" }, j.hits.map(function (x) { return el("li", {}, [el("span", { text: x.name }), el("span", { "class": "m", text: x.min + " in. or longer" })]); })));
    }
    if (j.you) box.appendChild(el("p", {}, [el("a", { "class": "t", href: "/tennessee-master-angler#hit-list", text: j.hits.length ? "Change your hit list" : "Pick the fish you're going after" })]));
    if (j.photos.length) {
      box.appendChild(el("h3", { text: s(j.photoCount, "photo", "photos") + " on the Fly Board" }));
      box.appendChild(el("div", { "class": "phs" }, j.photos.slice(0, j.photos.length < 6 ? 3 : 6).map(function (x) { return el("a", { href: x.path }, [el("img", { src: x.src, alt: x.alt || "A catch on the Fly Board", loading: "lazy" })]); })));
    } else if (j.you) box.appendChild(el("p", {}, [el("a", { "class": "t", href: "/fly-board", text: "Pin a fish on the Fly Board" })]));
    if (j.threads.length) {
      box.appendChild(el("h3", { text: "In " + s(j.threadCount, "forum thread", "forum threads") }));
      box.appendChild(el("ul", {}, j.threads.map(function (x) { return el("li", {}, [el("a", { href: x.path, text: x.title })]); })));
    }
    if (j.you) box.appendChild(el("p", { "class": "m", text: "Your fish counts and hit list show here while you're on those leaderboards." }));
  }
  function card(p, opts) {
    opts = opts || {};
    var d = dialog(p.first, " pf-c"), face = p.photo ? el("img", { "class": "f", src: p.photo, alt: "" }) : el("div", { "class": "f", "aria-hidden": "true", text: Array.from(p.first)[0].toUpperCase() });
    d.insertBefore(face, d.children[1]);
    if (p.about) d.appendChild(el("p", { text: p.about }));
    var box = el("div", { "class": "do" }); d.appendChild(box);
    var x = el("button", { type: "button", "class": "t", text: "Close" }), r = el("button", { type: "button", "class": "t", text: "Report" }), row = el("div", { "class": "pf-r" }, [x, r]);
    x.onclick = function () { d.close(); };
    r.onclick = function () {
      A.ask("Sign in to report a profile.").then(function (ok) {
        if (!ok || !window.confirm("Report this profile to the moderators?")) return;
        return call({ op: "report", id: p.id }).then(function () { flyTrack("member_report"); r.textContent = "Reported"; r.disabled = true; });
      }).catch(function (e) { window.alert(e.message); });
    };
    if (opts.admin) {
      var k = el("button", { type: "button", "class": "t", text: "Take down" }); row.appendChild(k);
      k.onclick = function () { if (window.confirm("Take this profile down? The photo and words are deleted.")) call({ op: "mod", kind: "profile", id: p.id, action: "delete" }, "/api/forum").then(function () { location.reload(); }).catch(function (e) { window.alert(e.message); }); };
    }
    d.appendChild(row);
    call(null, "/api/profile?op=card&id=" + encodeURIComponent(p.id)).then(function (j) {
      if (j.since) d.querySelector("h2").insertAdjacentElement("afterend", el("p", { "class": "m", style: "margin:2px 0 0", text: "Here since " + new Date(j.since).toLocaleDateString("en-US", { month: "long", year: "numeric" }) }));
      doings(box, j);
      if (j.you) { r.textContent = "Edit"; r.onclick = function () { d.close(); edit("card"); }; }
    }).catch(function () {});   // the card is still worth reading without it
    flyTrack("member_open", { origin: opts.origin || "members" });
    return open(d);
  }
  window.FlyProfile = { edit: edit, card: card };
})();

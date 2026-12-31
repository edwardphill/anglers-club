// The admin page: draws what /api/admin sends (lib/admin.js). Names are typed by visitors, so everything goes in as text.
(function () {
  "use strict";
  var box = document.getElementById("ad"), A = window.FlyAuth, turn = 0;
  function el(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function add(p) { for (var i = 1; i < arguments.length; i++) p.appendChild(arguments[i]); return p; }
  function svg(tag, at) { var n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (var k in at) n.setAttribute(k, at[k]); return n; }
  function num(n) { return n.toLocaleString("en-US"); }
  function day(s, long) { return new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: long ? "short" : undefined, month: "short", day: "numeric" }); }
  function when(ms) { return new Date(ms).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric" }); }
  function signups(d) { return d.google + d.name; }
  function sum(days, f) { return days.reduce(function (t, d) { return t + (f(d) || 0); }, 0); }

  function tile(label, n) { return add(el("div"), el("span", label), el("b", n == null ? "–" : num(n))); }
  function chart(title, days, f, color, one, many) {
    var W = 720, H = 150, step = W / days.length, max = Math.max.apply(null, days.map(function (d) { return f(d) || 0; }).concat(1));
    var fig = el("div", null, "ad-c"), tip = el("p", "", "ad-tip"), s = svg("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none", role: "img", "aria-label": title + " for the last " + days.length + " days. The numbers are in the table below." });
    function say(d) { var n = f(d); tip.textContent = day(d.day, true) + ": " + (n == null ? "not counted yet" : num(n) + " " + (n === 1 ? one : many)); }
    days.forEach(function (d, i) {
      var g = svg("g", {}), n = f(d) || 0, h = n ? Math.max(3, n / max * (H - 4)) : 0;
      g.appendChild(svg("rect", { "class": "hit", x: i * step, y: 0, width: step, height: H }));
      if (h) g.appendChild(svg("rect", { x: i * step + 3, y: H - h, width: step - 6, height: h, fill: color }));
      g.addEventListener("pointerenter", function () { say(d); }); g.addEventListener("click", function () { say(d); });
      s.appendChild(g);
    });
    s.appendChild(svg("line", { x1: 0, x2: W, y1: H, y2: H, stroke: "#B9C7BF", "vector-effect": "non-scaling-stroke" }));
    s.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") say(days[days.length - 1]); });
    say(days[days.length - 1]);
    return add(fig, tip, el("p", "Busiest day: " + num(sum(days, f) ? max : 0), "ad-top"), s, add(el("div", null, "ad-x"), el("span", day(days[0].day)), el("span", "Today")));
  }
  // Cells from `right` up to `end` are numbers, set to the right.
  function table(heads, rows, right, end) {
    function side(i) { return i >= right && i < (end || 99) ? "r" : ""; }
    var t = el("table"), tr = el("tr"), b = el("tbody");
    heads.forEach(function (h, i) { var c = el("th", h, side(i)); c.scope = "col"; tr.appendChild(c); });
    rows.forEach(function (r) { var x = el("tr"); r.forEach(function (c, i) { x.appendChild(c && c.nodeType ? add(el("td", null, side(i)), c) : el("td", c, side(i))); }); b.appendChild(x); });
    var w = el("div", null, "ad-t"); w.tabIndex = 0; w.setAttribute("role", "region"); w.setAttribute("aria-label", heads.join(", "));
    return add(w, add(t, add(el("thead"), tr), b));
  }

  function page(p) {
    if (p.path.indexOf("/club/") === 0) return p.name;   // a club's own address is never kept
    var a = el("a", p.name); a.href = p.path; a.title = p.path; return a;
  }
  // The button that leaves out whoever is on the connection this page was opened over.
  function home(h) {
    var w = el("div", null, "ad-h"), b = el("button", !h ? "Don't count my home internet" : h.here ? "Count it again" : "Use this connection instead", "cta ghost"), err = el("p", "", "si-err");
    b.type = "button"; err.setAttribute("role", "status");
    b.onclick = function () {
      b.disabled = true; err.textContent = "";
      fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + A.get().token }, body: JSON.stringify({ op: h && h.here ? "home-off" : "home" }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); w.replaceWith(home(j.home)); }); })
        .catch(function (e) { b.disabled = false; err.textContent = (e && e.message) || "That didn't save. Try again."; });
    };
    return add(w, el("p", !h ? "Tap this while you're on your home Wi-Fi. Nobody on it will be counted, signed in or not." : h.here ? "You're on your home internet. Nobody on it is counted." : "Your home internet isn't counted, but you're not on it now. If you are at home, its address has changed, so save it again."), b, err);
  }
  // Google Search Console: what people searched for, the pages Google sent them to and their countries. Google's own window
  // gives this browser a pass for an hour; the server uses it once and keeps only the numbers.
  var pass = "", passUntil = 0, gsi;
  function google() {
    return gsi = gsi || new Promise(function (ok, no) {
      if (window.google && window.google.accounts && window.google.accounts.oauth2) return ok();
      var s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
      s.onload = function () { ok(); }; s.onerror = function () { gsi = null; s.remove(); no(new Error("Google didn't load. Check your connection and try again.")); };
      document.head.appendChild(s);
    });
  }
  function allow(s) {
    if (pass && Date.now() < passUntil) return Promise.resolve();
    return google().then(function () {
      return new Promise(function (ok, no) {
        window.google.accounts.oauth2.initTokenClient({ client_id: s.client, scope: s.scope, prompt: "",
          callback: function (r) {
            if (!r || !r.access_token) return no(new Error("Google didn't give permission. Press the button again."));
            if (String(r.scope || "").split(" ").indexOf(s.scope) < 0) return no(new Error("The box for Search Console wasn't ticked in Google's window. Press the button again and tick it."));
            pass = r.access_token; passUntil = Date.now() + (Number(r.expires_in) - 120) * 1000; ok();
          },
          error_callback: function (e) { no(new Error(e && e.type === "popup_failed_to_open" ? "Your browser blocked Google's window. Allow pop-ups for this site and press the button again." : "Google's window closed before you finished. Press the button again.")); }
        }).requestAccessToken();
      });
    });
  }
  function searches(s) {
    var w = el("div"), j = s.last, note = el("p", "", "si-err"), b = el("button", j ? "Get the latest" : "Connect Google Search Console", "cta" + (j ? " ghost" : ""));
    function rows(head, list, first) {
      var t = table([head, "Shown", "Clicks", "Spot"], list.map(function (r) { return [first ? first(r) : r.name, num(r.shown), num(r.clicks), r.spot == null ? "–" : r.spot.toFixed(1)]; }), 1);
      [].forEach.call(t.querySelectorAll("td:first-child"), function (c) { c.className = "ad-w"; }); return t;
    }
    b.type = "button"; note.setAttribute("role", "status");
    if (s.client) google().catch(function () {});   // ahead of the press, or the browser takes Google's window for a pop-up ad
    b.onclick = function () {
      b.disabled = true; note.textContent = "";
      allow(s).then(function () {
        return fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + A.get().token }, body: JSON.stringify({ op: "search", pass: pass }) });
      }).then(function (r) { return r.json(); }).then(function (o) {
        if (o.search) return w.replaceWith(searches(o.search));
        if (!o.link) { pass = ""; throw new Error(o.error); }   // so the next press asks Google again, maybe with another account
        b.disabled = false; note.textContent = o.error + " ";
        var a = el("a", "Turn it on"); a.href = o.link; a.target = "_blank"; a.rel = "noopener"; note.appendChild(a);
      }).catch(function (e) { b.disabled = false; note.textContent = (e && e.message) || "That didn't work. Try again."; });
    };
    add(w, el("h2", "Google searches"));
    if (!s.client) return add(w, el("p", "Google sign-in isn't set up here, so this can't be read.", "muted"));
    if (!j) add(w, el("p", "See what people type into Google before they land here, the pages they find and the countries they're in. Use the Google account that has Search Console."));
    else {
      add(w, el("p", (j.last ? day(j.from) + " to " + day(j.last) : "The four weeks from " + day(j.from)) + ", read " + when(j.at) + ". Google runs two or three days behind.", "muted"));
      if (!j.shown) add(w, el("p", "Google has nothing to show yet. A site new to Search Console takes a few days."));
      else {
        add(w, add(el("div", null, "ad-n"), tile("Clicks from Google", j.clicks), tile("Times shown", j.shown), add(el("div"), el("span", "Average spot"), el("b", j.spot == null ? "–" : j.spot.toFixed(1)))));
        if (j.searches.length) add(w, rows("Search", j.searches));
        if (j.pages.length) add(w, el("div", null, "ad-gap"), rows("Page found", j.pages, page));
        if (j.countries.length) add(w, el("div", null, "ad-gap"), rows("Country", j.countries));
        add(w, el("p", "Spot is where the site sat in the results; 1 is the top. Google keeps rare searches to itself, so the list won't add up to the total.", "muted"));
      }
    }
    return add(w, add(el("div", null, "ad-h"), b, note));
  }
  function some(n) { return n ? num(n) : "–"; }

  function draw(j) {
    var now = j.days[j.days.length - 1], week = j.days.slice(-7), v = function (d) { return d.visitors; };
    box.textContent = "";
    add(box,
      add(el("div", null, "ad-n"), tile("Visitors today", now.visitors), tile("Signups today", signups(now)), tile("Signups, last 7 days", sum(week, signups)), tile("Signed up in all", j.totals.all)),
      el("h2", "Daily visitors"),
      el("p", j.since ? "Counted since " + day(j.since) + ". Each device counts once a day, and this one is never counted." : "Counting starts with the next visitor. This device is never counted.", "muted"),
      chart("Daily visitors", j.days, v, "#1D5C63", "visitor", "visitors"), home(j.home),
      el("h2", "Top pages"),
      el("p", j.pagesSince ? "Times each page was opened, counted since " + day(j.pagesSince) + ". Yours are left out." : "Counting starts with the next page someone opens.", "muted"));
    if (j.pages.length) add(box, table(["Page", "Today", "7 days", "30 days"], j.pages.map(function (p) { return [page(p), num(p.today), num(p.week), num(p.month)]; }), 1));
    function places(head, rows) { return table([head, "Today", "7 days", "30 days"], rows.map(function (p) { return [p.name, num(p.today), num(p.week), num(p.month)]; }), 1); }
    add(box,
      el("h2", "Where visitors are"),
      el("p", j.placesSince ? "Counted since " + day(j.placesSince) + ". A guess from each visitor's internet connection, so the town can be off, mostly on phones." : "Counting starts with the next visitor.", "muted"));
    if (j.states.length) add(box, places("State or country", j.states));
    if (j.towns.length) add(box, el("div", null, "ad-gap"), places("Town", j.towns));
    add(box,
      searches(j.search),
      el("h2", "What people added"),
      table(["", "Today", "7 days", "In all"], [["Forum posts", j.posted.forum], ["Fly Board posts", j.posted.board], ["Trout logged", j.posted.trout], ["Clubs started", j.posted.clubs], ["Club calendar dates", j.posted.dates]].map(function (r) { return [r[0], num(r[1].today), num(r[1].week), num(r[1].all)]; }), 1),
      el("p", "Forum posts are threads and replies. Fly Board posts are photos and flyers. Calendar dates count on the day they were added, and canceled ones don't.", "muted"),
      el("h2", "Daily signups"),
      el("p", num(j.totals.google) + " with Google and " + num(j.totals.name) + " with just a name so far.", "muted"),
      chart("Daily signups", j.days, signups, "#A8321F", "signup", "signups"));
    function acts(rows) { var t = table(["Action", "Today", "7 days", "30 days"], rows.map(function (a) { return [add(el("span", a.name), el("small", a.event)), num(a.today), num(a.week), num(a.month)]; }), 1);
      [].forEach.call(t.querySelectorAll("td:first-child"), function (c) { c.className = "ad-w"; }); return t; }
    add(box,
      el("h2", "What people did"),
      el("p", j.actionsSince ? "Every tracked action, counted since " + day(j.actionsSince) + ". The small name is the event in Google Analytics. Yours are left out." : "Every tracked action shows here, starting with the next one. New features show up by themselves.", "muted"));
    if (j.actions.length) add(box, acts(j.actions.slice(0, 12)));
    if (j.actions.length > 12) add(box, add(el("details", null, "ad-d2"), el("summary", "Show " + (j.actions.length - 12) + " more"), acts(j.actions.slice(12))));
    var det = el("details", null, "ad-d2");
    add(box, add(det, el("summary", "Show the numbers by day"), table(["Day", "Visitors", "Signups", "Google", "Name only"], j.days.slice().reverse().map(function (d) { return [day(d.day, true), d.visitors == null ? "–" : num(d.visitors), num(signups(d)), num(d.google), num(d.name)]; }), 1)));
    add(box, el("h2", "Everyone who has signed up"));
    if (j.users.length < j.totals.all) add(box, el("p", "The newest " + num(j.users.length) + " of " + num(j.totals.all) + ".", "muted"));
    add(box, j.users.length ? table(["Name", "Forum", "Board", "Trout", "Clubs", "Dates", "Email", "Signed up", "Last here"], j.users.map(function (u) { return [u.name || "No name", some(u.forum), some(u.board), some(u.trout), some(u.clubs), some(u.dates), u.email || "Name only", when(u.at), when(u.seen)]; }), 1, 6) : el("p", "No one yet."));
  }
  function gate(text) {
    box.textContent = ""; var b = el("button", "Sign in with Google", "cta"); b.type = "button"; b.style.cssText = "border:0;cursor:pointer;min-height:44px";
    b.onclick = function () { A.ask("Sign in with the Google account that runs the site.", true); };
    add(box, el("p", text), b);
  }
  function load() {
    var me = A.get(), t = ++turn;
    if (!me) return gate("Sign in to see this page.");
    fetch("/api/admin", { headers: { Authorization: "Bearer " + me.token } }).then(function (r) {
      return r.json().then(function (j) {
        if (t !== turn) return;
        if (r.ok) { try { localStorage.setItem("tv-mine", "1"); } catch (e) {} return draw(j); }   // so visit.js leaves this device out from now on
        if (r.status === 401 || (r.status === 403 && !(me.user && me.user.google))) return gate(j.error);
        box.textContent = ""; box.appendChild(el("p", j.error));
      });
    }).catch(function () { if (t === turn) { box.textContent = ""; box.appendChild(el("p", "The page didn't load. Refresh to try again.")); } });
  }
  A.ready.then(function () { load(); A.on(load); });
})();

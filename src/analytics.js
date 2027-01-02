// Google Analytics (GA4) for every page. scripts/build.mjs writes this to public/analytics.js with the measurement ID
// from GA_MEASUREMENT_ID; with no ID (local, previews) it does nothing. Pages queue events with flyTrack(name, params).
// Never send names, emails, club IDs, search text or catch locations: club links are the key to a club, so the address
// is cut to its path (plus utm_ tags) before it leaves the browser.
(function () {
  "use strict";
  var ID = "__GA_ID__";
  var queued = window.flyq || [];
  // Silent without an ID, and on a device the admin page has been opened on, which public/visit.js leaves out too.
  var mine = false; try { mine = !!localStorage.getItem("tv-mine"); } catch (e) {}
  if (mine || !/^G-[A-Z0-9]+$/.test(ID)) { window.flyq = { push: function () {} }; return; }

  var clean = function (path) {
    path = path.replace(/^\/cast-map\/.+/, "/cast-map/trip");   // the address of one person's trip stays here
    var keep = new URLSearchParams();
    new URLSearchParams(location.search).forEach(function (v, k) { if (/^utm_/.test(k)) keep.set(k, v); });
    var s = keep.toString();
    return location.origin + path + (s ? "?" + s : "");
  };
  var siteOf = function (path) { return /^\/river-watch(\/|$)/.test(path) ? "river_watch" : "flyfisher"; };
  var ref = ""; try { var r = new URL(document.referrer); ref = r.origin + r.pathname; } catch (e) {}

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
  gtag("js", new Date());
  gtag("set", { page_location: clean(location.pathname), page_referrer: ref });
  // Guest, name only, or Google: which kind of visitor, never who.
  try { var au = JSON.parse(localStorage.getItem("nac-auth") || "null"); gtag("set", "user_properties", { signed_in: au && au.token ? (au.user && au.user.google ? "google" : "name") : "guest" }); } catch (e) {}
  gtag("config", ID, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });

  var depth = 0, last = "", site = siteOf(location.pathname);
  function view(path) {
    if (path === last) return;
    depth = 0;
    var from = last; last = path; site = siteOf(path);
    // Club screens, Fly Board photos and challenge badges get a fixed title: their own titles can carry an angler's name.
    gtag("set", { page_location: clean(path), page_title: /^\/club\//.test(path) ? "Club" : /^\/fly-board\/./.test(path) ? "Fly Board photo" : /^\/three-state-trout\/./.test(path) ? "Challenge badge" : /^\/cast-map\/./.test(path) ? "Cast Map trip" : document.title });
    if (from) gtag("set", { page_referrer: location.origin + from });
    gtag("event", "page_view", { site: site });
  }
  function send(item) {
    var name = item[0], p = item[1] || {};
    if (name === "view") return view(p.path);
    // The site keeps its own count of each event by name (public/visit.js). flyTrack has already told it; the clicks found below haven't.
    if (!item[2]) (window.flyC = window.flyC || []).push(name);
    var out = { site: site };
    // Numbers stay numbers so Analytics can average them. An email address is dropped in case one ever slips into a label.
    for (var k in p) if (p[k] != null && p[k] !== "") out[k] = typeof p[k] === "number" ? p[k] : String(p[k]).replace(/\S+@\S+\.\S+/g, "(removed)").slice(0, 100);
    gtag("event", name, out);
  }

  view(location.pathname);
  for (var i = 0; i < queued.length; i++) send(queued[i]);
  window.flyq = { push: send };

  // A tool opened by a button goes by its page's address, as one opened by a link does, so each tool is one line in a report.
  var TOOLS = { flies: "/picker", planner: "/plan", stocking: "/stocking", trout: "/trout", shops: "/shops", guides: "/guides" };

  // Clicks that mean the same thing on every page. Only addresses, tool names, public business names and public headlines
  // are read: a button's own words can hold a person's or a club's name.
  document.addEventListener("click", function (ev) {
    var t = (ev.composedPath && ev.composedPath()[0]) || ev.target;   // the Fly Picker lives in a shadow root
    if (!t.closest) return;
    var tool = t.closest("[data-tool],.tab[data-tab],a.top,a.tool"), a = t.closest("a[href]"), zone = t.closest("[data-area]"), named = zone && zone.dataset.area;   // data-area names a part of a page
    if (tool && !tool.dataset.ev) return send(["tool_open", { tool: TOOLS[tool.dataset.tool || tool.dataset.tab] || tool.dataset.tool || tool.dataset.tab || tool.pathname, area: named || (tool.matches(".top") ? "home_top" : tool.matches(".tool") ? "home_tools" : "tabs") }]);
    if (!a || a.dataset.cal) return;   // a calendar button says so itself, without the town in its address
    if (a.dataset.ev) return send([a.dataset.ev, { link: a.dataset.evLabel || a.textContent.trim() }]);
    if (a.dataset.fest) return send(["festival_click", { headline: a.dataset.fest, kind: a.dataset.kind, origin: a.hostname.replace(/^www\./, "") }]);
    if (site === "river_watch" && a.origin === location.origin && siteOf(a.pathname) === "flyfisher") return send(["to_flyfisher", { link: a.pathname }]);
    if (site === "river_watch") return;
    // A shop or guide on its own pages, or named on an area or town page (data-listing and data-kind on the link).
    if (a.dataset.listing || /^\/(shops|guides)(\/|$)/.test(location.pathname)) {
      var how = a.protocol === "tel:" ? "phone" : /(^|\.)google\.com$/.test(a.hostname) ? "directions" : /(^|\.)instagram\.com$/.test(a.hostname) ? "instagram" : a.origin !== location.origin ? "website" : "";
      var at = a.closest("[data-listing],[data-place]");
      if (a.protocol === "mailto:") how = at ? "email" : "";
      // On the lists, a link that belongs to no one listed is the site's own, such as its email address.
      if (how && (at || location.pathname.split("/")[2])) return send(["contact_click", { method: how, listing: at ? at.dataset.listing || at.dataset.place : location.pathname.split("/")[2], kind: a.dataset.kind || location.pathname.split("/")[1] }]);
    }
    // Every other way off the site: which site, or that it was a phone number or an email address, never which one.
    if (a.protocol === "tel:" || a.protocol === "mailto:") return send(["link_out", { method: a.protocol === "tel:" ? "phone" : "email" }]);
    if (/^https?:$/.test(a.protocol) && a.origin !== location.origin) {
      var to = a.hostname.replace(/^www\./, "");
      return send(location.pathname === "/news" ? ["news_click", { headline: a.textContent.trim(), origin: to }] : ["link_out", { method: "website", origin: to }]);
    }
    if (a.origin === location.origin) send(["nav_click", { link: a.pathname, area: named || (a.closest("header,#site-nav") ? "header" : a.closest("footer,.pubnav") ? "footer" : "page") }]);
  });

  // A question opened in a page's list of questions. They're ours, so the words can be sent. Each counts once a page.
  var asked = {};
  document.addEventListener("toggle", function (ev) {
    var d = ev.target; if (!d.open || !d.matches || !d.matches(".faq details")) return;
    var q = d.querySelector("summary").textContent.trim(); if (asked[q]) return; asked[q] = 1;
    send(["faq_open", { link: q }]);
  }, true);   // toggle doesn't bubble

  // How far down each screen people get, on screens long enough to scroll.
  document.addEventListener("scroll", function () {
    var d = document.documentElement, h = d.scrollHeight, seen = 100 * (window.innerHeight + window.scrollY) / h;
    if (depth >= 90 || h < window.innerHeight * 1.5) return;
    [50, 90].forEach(function (n) { if (seen >= n && depth < n) { depth = n; send(["scroll_depth", { percent: String(n) }]); } });
  }, { passive: true });

  // The site's own script errors, by file and line. The message stays out, since it can quote what someone typed.
  var errs = 0;
  function broke(e, file, line) {
    if (++errs > 5) return;
    send(["site_error", { error: (e && e.name) || "Error", at: file ? file + ":" + line : "promise" }]);
  }
  window.addEventListener("error", function (e) { try { var u = new URL(e.filename); if (u.origin === location.origin) broke(e.error, u.pathname, e.lineno); } catch (x) {} });
  window.addEventListener("unhandledrejection", function (e) { broke(e.reason); });

  var s = document.createElement("script");
  s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + ID;
  document.head.appendChild(s);
})();

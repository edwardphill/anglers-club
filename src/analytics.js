// Google Analytics (GA4) for every page. scripts/build.mjs writes this to public/analytics.js with the measurement ID
// from GA_MEASUREMENT_ID; with no ID (local, previews) it does nothing. Pages queue events with flyTrack(name, params).
// Never send names, emails, club IDs, search text or catch locations: club links are the key to a club, so the address
// is cut to its path (plus utm_ tags) before it leaves the browser.
(function () {
  "use strict";
  var ID = "__GA_ID__";
  var queued = window.flyq || [];
  if (!/^G-[A-Z0-9]+$/.test(ID)) { window.flyq = { push: function () {} }; return; }

  var clean = function (path) {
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
  gtag("config", ID, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });

  var last = "", site = siteOf(location.pathname);
  function view(path) {
    if (path === last) return;
    var from = last; last = path; site = siteOf(path);
    // Club screens and Fly Board photos get a fixed title: a photo's own title can carry the angler's name.
    gtag("set", { page_location: clean(path), page_title: /^\/club\//.test(path) ? "Club" : /^\/fly-board\/./.test(path) ? "Fly Board photo" : document.title });
    if (from) gtag("set", { page_referrer: location.origin + from });
    gtag("event", "page_view", { site: site });
  }
  function send(item) {
    var name = item[0], p = item[1] || {};
    if (name === "view") return view(p.path);
    var out = { site: site };
    for (var k in p) out[k] = String(p[k]).slice(0, 100);
    gtag("event", name, out);
  }

  view(location.pathname);
  for (var i = 0; i < queued.length; i++) send(queued[i]);
  window.flyq = { push: send };

  // Links: data-ev names an event of its own; otherwise count River Watch readers who go on to the main site.
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest("a[href]");
    if (!a) return;
    if (a.dataset.ev) return send([a.dataset.ev, { link: a.dataset.evLabel || a.textContent.trim() }]);
    if (site === "river_watch" && a.origin === location.origin && siteOf(a.pathname) === "flyfisher") send(["to_flyfisher", { link: a.pathname }]);
  });

  var s = document.createElement("script");
  s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + ID;
  document.head.appendChild(s);
})();

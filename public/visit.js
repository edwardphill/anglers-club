// Tells the site which page was opened, and once a day that this device came by, for the admin page (lib/visits.js). Only
// today's date is kept, on the device. The app's screens share one address, so they report themselves: flyTrack("view", { path }).
(function () {
  "use strict";
  if (navigator.webdriver || /^page not found/i.test(document.title)) return;
  var KEY = "tv-visit", last = "";
  // A device the admin page has been opened on is the admin's, signed in or not (public/admin.js).
  try { if (localStorage.getItem("tv-mine")) return; } catch (e) {}
  function view(path) {
    if (!path || path === last) return;
    last = path;
    var d = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }), first = false, token = "";
    try {
      if (localStorage.getItem(KEY) !== d) { localStorage.setItem(KEY, d); first = localStorage.getItem(KEY) === d; }
      token = (JSON.parse(localStorage.getItem("nac-auth") || "null") || {}).token || "";
    } catch (e) {}   // without storage every page would count as someone new, so only the page is counted
    // The sign-in goes along only so the admin's own visits can be left out.
    var h = { "Content-Type": "application/json" }; if (token) h.Authorization = "Bearer " + token;
    fetch("/api/visit", { method: "POST", keepalive: true, headers: h, body: JSON.stringify({ path: path, again: !first }) })
      .then(function (r) { if (!r.ok) throw 0; }).catch(function () { if (first) try { localStorage.removeItem(KEY); } catch (e) {} });
  }
  window.flyPage = view;
  view(window.flyAt || location.pathname);
})();

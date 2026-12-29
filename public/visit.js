// Counts this device once a day for the admin page (lib/visits.js). Only today's date is kept, on the device.
(function () {
  "use strict";
  if (navigator.webdriver) return;
  var KEY = "tv-visit", d = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }), token = "";
  try {
    if (localStorage.getItem(KEY) === d) return;
    localStorage.setItem(KEY, d);
    if (localStorage.getItem(KEY) !== d) return;
    token = (JSON.parse(localStorage.getItem("nac-auth") || "null") || {}).token || "";
  } catch (e) { return; }   // without storage every page would count as someone new
  // The sign-in goes along only so the admin's own visits can be left out.
  fetch("/api/visit", { method: "POST", keepalive: true, headers: token ? { Authorization: "Bearer " + token } : {} })
    .then(function (r) { if (!r.ok) throw 0; }).catch(function () { try { localStorage.removeItem(KEY); } catch (e) {} });
})();

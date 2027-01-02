// Tells the site which page was opened and which tracked actions were taken (names only), and once a day that this device came by, for the admin page (lib/visits.js). Only
// today's date is kept, on the device. The app's screens share one address, so they report themselves: flyTrack("view", { path }).
(function () {
  "use strict";
  if (navigator.webdriver || /^(page not found|something went wrong)/i.test(document.title)) return;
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
    post({ path: path, again: !first }, token).then(function (r) { if (!r.ok) throw 0; }).catch(function () { if (first) try { localStorage.removeItem(KEY); } catch (e) {} });
  }
  function post(body, token) {
    var h = { "Content-Type": "application/json" }; if (token) h.Authorization = "Bearer " + token;
    return fetch("/api/visit", { method: "POST", keepalive: true, headers: h, body: JSON.stringify(body) });
  }
  // Every tracked action, by its name alone and a few at a time: what Analytics is told in full, the admin page counts.
  var seen = {}, timer = 0, QUIET = /^(view|scroll_depth|nav_click)$/;
  function flush() {
    clearTimeout(timer); timer = 0;
    var e = seen, token = ""; seen = {};
    if (!Object.keys(e).length) return;
    try { token = (JSON.parse(localStorage.getItem("nac-auth") || "null") || {}).token || ""; } catch (x) {}
    post({ events: e }, token).catch(function () {});
  }
  function count(n) {
    if (typeof n !== "string" || QUIET.test(n)) return;
    seen[n] = (seen[n] || 0) + 1;
    if (!timer) timer = setTimeout(flush, 3000);
  }
  var early = window.flyC || []; window.flyC = { push: count }; early.forEach(count);
  window.addEventListener("pagehide", flush);

  // A visit that starts at a search engine or an AI assistant: which one, from the site that sent it or the tag on the link, never
  // what was searched or asked. Only a fresh arrival counts, not a reload or the back button.
  var FROM = [["mcp", /^mcp$/, "ai"], ["chatgpt", /^(www\.)?chatgpt\.com$|^chat\.openai\.com$|^(chatgpt|openai)$/, "ai"], ["claude", /^(www\.)?claude\.(ai|com)$|^claude$/, "ai"], ["perplexity", /^(www\.)?perplexity\.ai$|^perplexity$/, "ai"], ["gemini", /^gemini\.google\.com$|^gemini$/, "ai"], ["copilot", /^copilot\.(microsoft\.com|com)$|^copilot$/, "ai"],
    ["google", /^(www\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$|^com\.google\.android\.googlequicksearchbox$/, "search"], ["bing", /^(www\.|cn\.)?bing\.com$/, "search"], ["duckduckgo", /^(www\.)?duckduckgo\.com$/, "search"], ["yahoo", /(^|\.)search\.yahoo\.com$/, "search"], ["brave", /^search\.brave\.com$/, "search"], ["ecosia", /^(www\.)?ecosia\.org$/, "search"]];
  try {
    var nav = performance.getEntriesByType("navigation")[0], tag = (new URLSearchParams(location.search).get("utm_source") || "").toLowerCase();
    var by = tag || (document.referrer ? new URL(document.referrer).hostname : ""), hit = (!nav || nav.type === "navigate") && FROM.filter(function (f) { return f[1].test(by); })[0];
    if (hit && window.flyTrack) window.flyTrack("from_" + hit[0], { kind: hit[2] });
  } catch (e) {}   // a visit still counts without it
  window.flyPage = view;
  view(window.flyAt || location.pathname);
})();

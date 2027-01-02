// Tells the site when something breaks for a visitor, so the admin page can show it within half a minute (lib/errors.js): an address
// that isn't here, a page or request our server failed, a script that broke, a photo or file that didn't load. Only the address,
// the file and the line are sent, never the message, which can quote what someone typed. It loads first, so it hears the rest break.
(function () {
  "use strict";
  if (navigator.webdriver) return;
  try { if (localStorage.getItem("tv-mine")) return; } catch (e) {}   // the admin's own device (public/admin.js)
  var sent = {}, n = 0, ask = window.fetch;
  function tell(kind, what, came) {
    var key = kind + " " + what, token = "";
    if (sent[key] || n >= 5) return;   // once each, and five from one page at most
    sent[key] = 1; n++;
    try { token = (JSON.parse(localStorage.getItem("nac-auth") || "null") || {}).token || ""; } catch (e) {}
    var h = { "Content-Type": "application/json" }; if (token) h.Authorization = "Bearer " + token;   // so the admin's own can be left out
    ask.call(window, "/api/errors", { method: "POST", keepalive: true, headers: h, body: JSON.stringify({ kind: kind, path: location.pathname, what: what || "", came: came || "" }) }).catch(function () {});
  }
  // A file of ours as its path, and "" for anyone else's: a browser extension's errors aren't the site's.
  function ours(url) { try { var u = new URL(url, location.href); return u.origin === location.origin && /^https?:$/.test(u.protocol) ? u.pathname : ""; } catch (e) { return ""; } }

  var oops = document.querySelector("[data-oops]"), from = "";
  if (oops) {
    try { var r = new URL(document.referrer); from = r.origin === location.origin ? r.pathname : r.hostname; } catch (e) {}
    tell(oops.getAttribute("data-oops"), "", from);
  }

  // Requests the page makes of our server. One the visitor got wrong, or that lost its signal, isn't our error.
  window.fetch = function (url) {
    var p = ask.apply(window, arguments), path = ours(url && url.url ? url.url : url);
    if (path.indexOf("/api/") === 0 && path !== "/api/errors") p.then(function (r) { if (r.status >= 500) tell("server", path + " " + r.status); }, function () {});
    return p;
  };

  function broke(e, file, line) {
    var path = file ? ours(file) : "", name = e && e.name || "Error";
    if (!path) { var m = /(https?:\/\/[^\s)]+?):(\d+):\d+/.exec(e && e.stack || ""); if (m) { path = ours(m[1]); line = m[2]; } }
    if (path && name !== "AbortError") tell("script", name + " " + path + ":" + line);
  }
  function lost(t) { var path = t && /^(IMG|SCRIPT)$/.test(t.tagName) ? ours(t.currentSrc || t.src) : ""; if (path) tell("file", path); }
  window.addEventListener("error", function (e) { if (e.target && e.target !== window) lost(e.target); else broke(e.error, e.filename, e.lineno); }, true);   // a file's own error doesn't bubble
  window.addEventListener("unhandledrejection", function (e) { broke(e.reason); });
  // Photos that had already failed by the time this ran.
  [].forEach.call(document.images, function (i) { if (i.complete && !i.naturalWidth && i.getAttribute("src") && !/\.svg/.test(i.src)) lost(i); });
})();

// Says "still here" while a page is open and in view (more often on the home page, to catch newcomers), and shows how many people are on the site (lib/live.js).
(function () {
  "use strict";
  if (navigator.webdriver) return;
  var KEY = "tv-live", EVERY = document.getElementById("live") ? 20e3 : 60e3, IDLE = 30 * 60e3, last = 0, timer = 0, mem = "";
  // One random id per device, shared by its tabs, replaced after half an hour away.
  function id() {
    var now = Date.now(), v = null;
    try { v = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
    var k = v && typeof v.id === "string" && now - v.at < IDLE ? v.id : mem;
    if (!k) k = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(12)), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    mem = k;
    try { localStorage.setItem(KEY, JSON.stringify({ id: k, at: now })); } catch (e) {}
    return k;
  }
  // The number for the angler on the home page, who casts for each newcomer. The first answer casts too: this visitor just arrived.
  var seen = -1;
  function show(d) {
    var b = document.getElementById("live"), t = document.getElementById("live-n");
    if (!b || !t) return;
    var n = d.n || 0;
    t.textContent = n ? n.toLocaleString("en-US") + " online" : "";
    b.setAttribute("aria-label", "People online" + (n ? ": " + n : ""));
    if (n && (d.joined || 0) > seen) { seen = d.joined || 0; if (window.flyCast) window.flyCast(); }
  }
  // Phones have no hover: a tap shows the number for a few seconds.
  var shut = 0;
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#live");
    if (!b) return;
    clearTimeout(shut);
    if (b.classList.toggle("open")) shut = setTimeout(function () { b.classList.remove("open"); }, 4000);
  });
  function hello() {
    clearTimeout(timer);
    if (document.visibilityState === "hidden") return;
    timer = setTimeout(hello, EVERY);
    last = Date.now();
    fetch("/api/live", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: id() }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) { show(d); })
      .catch(function () { show({}); });   // no number beats a stale one
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") clearTimeout(timer);
    else if (Date.now() - last > 15e3) hello();
    else { clearTimeout(timer); timer = setTimeout(hello, EVERY); }
  });
  hello();
})();

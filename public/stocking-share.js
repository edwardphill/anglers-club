// The copy buttons on /stocking/calendar and /stocking/box, and what Analytics hears about them. What was searched and picked
// is written into the page by lib/stocking-dates.js.
(function () {
  "use strict";
  var data = JSON.parse(document.getElementById("stocking-share").textContent), pick = data.pick;
  var say = function (n, p) { if (window.flyTrack) flyTrack(n, p); };
  if (data.search) say("site_search", data.search);
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-copy]"), a = e.target.closest("[data-cal]");
    if (a) say("calendar_add", Object.assign({ method: a.dataset.cal }, pick));
    if (!b) return;
    var t = document.getElementById(b.dataset.copy), done = function () {
      b.textContent = "Copied";
      if (b.dataset.copy === "code") say("box_copy", pick); else say("calendar_add", Object.assign({ method: "address" }, pick));
    };
    t.select();
    var old = function () { if (document.execCommand("copy")) done(); };
    if (navigator.clipboard) navigator.clipboard.writeText(t.value).then(done, old); else old();
  });
})();

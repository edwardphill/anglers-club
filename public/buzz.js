// A trial: a buzz on button taps for iPhones, which don't let a website ask for one. The one thing on a page that buzzes there
// is Apple's own on/off switch when a finger taps it, so each button gets an invisible one across it, and a tap on that is
// handed to the button. public/tap.js loads this only where someone opened ?buzz=1; ?buzz=0 turns it off.
(function () {
  "use strict";
  var HOSTS = "button,summary,a.cta,a.btn,a.top,a.tool,a.talk-t,a.talk-p", timer = 0;
  function add() {
    timer = 0;
    [].forEach.call(document.querySelectorAll(HOSTS), function (h) {
      if (h.disabled || h.closest("svg") || h.querySelector("input,.tap-bz")) return;
      var s = document.createElement("input"); s.type = "checkbox"; s.setAttribute("switch", ""); s.className = "tap-bz"; s.tabIndex = -1; s.setAttribute("aria-hidden", "true");
      s.style.cssText = "position:absolute!important;inset:0!important;width:100%!important;height:100%!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;opacity:0!important;z-index:1!important";
      if (getComputedStyle(h).position === "static") h.style.position = "relative";
      h.appendChild(s);
    });
  }
  function mine(e) { return e.target && e.target.classList && e.target.classList.contains("tap-bz"); }
  addEventListener("click", function (e) { if (mine(e)) { e.stopImmediatePropagation(); var h = e.target.parentNode; if (h) h.click(); } }, true);
  ["input", "change"].forEach(function (t) { addEventListener(t, function (e) { if (mine(e)) e.stopImmediatePropagation(); }, true); });
  new MutationObserver(function () { if (!timer) timer = setTimeout(add, 60); }).observe(document.body, { childList: true, subtree: true });
  add();
})();

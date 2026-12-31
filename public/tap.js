// Makes a tap feel instant: whatever is touched reacts at once, the next page starts loading while the finger is still down, a
// line runs along the top until it arrives, and phones that let a website buzz give a short one.
(function () {
  "use strict";
  var SEL = "a[href],button,summary,[role=button],[role=tab],label:has(>input[type=radio]),label:has(>input[type=checkbox])", down = null, at = 0, buzzed = 0, got = {};
  var css = document.createElement("style");
  css.textContent = "a,button,summary,label,input,select,textarea,[role=button],[role=tab]{touch-action:manipulation}html{-webkit-tap-highlight-color:transparent}" +
    "[data-down]{opacity:.68;scale:.97}[data-down=wide]{scale:none}" +
    "#tap-go{position:fixed;z-index:2147483000;top:0;left:0;height:3px;width:100%;background:#A8321F;transform-origin:0 0;transform:scaleX(0);pointer-events:none}#tap-go.on{transform:scaleX(.9);transition:transform 6s cubic-bezier(.05,.8,.2,1)}" +
    "@media(prefers-reduced-motion:reduce){[data-down]{scale:none}#tap-go.on{transition:none}}";
  document.head.appendChild(css);
  var bar = document.createElement("div"); bar.id = "tap-go"; bar.setAttribute("aria-hidden", "true"); document.body.appendChild(bar);

  function up(now) {
    if (!down) return;
    var n = down; down = null;
    // A quick tap still shows for a moment; a finger that turned out to be scrolling doesn't.
    setTimeout(function () { if (n !== down) n.removeAttribute("data-down"); }, now ? 0 : Math.max(0, 110 - (Date.now() - at)));
  }
  // A page of this site the link would open here, or "".
  function page(a) {
    if (!a || a.tagName !== "A" || (a.target && a.target !== "_self") || a.hasAttribute("download")) return "";
    var u; try { u = new URL(a.href); } catch (e) { return ""; }
    if (u.origin !== location.origin || /^\/(api|admin)(\/|$)|\.[a-z0-9]+$/i.test(u.pathname) || (u.pathname === location.pathname && u.search === location.search)) return "";
    return u.pathname + u.search;
  }
  addEventListener("pointerdown", function (e) {
    if (e.button || !e.target.closest) return;
    up(true);
    var n = e.target.closest(SEL);
    if (!n || n.disabled || n.closest("svg")) return;
    down = n; at = Date.now(); n.setAttribute("data-down", n.offsetWidth > 200 ? "wide" : "");   // a wide one would shrink out from under a press near its edge, and the click would be lost
    var u = page(n), c = navigator.connection;
    // Kept by the browser for the minute the page may be kept, so the tap that follows finds it already there.
    if (u && !got[u] && !(c && c.saveData)) { got[u] = 1; setTimeout(function () { delete got[u]; }, 50000); fetch(u, { credentials: "same-origin" }).catch(function () {}); }
  }, { capture: true, passive: true });
  addEventListener("pointerup", function () { up(); }, { capture: true, passive: true });
  addEventListener("pointercancel", function () { up(true); }, { capture: true, passive: true });
  addEventListener("touchstart", function () {}, { passive: true });   // iPhones only show :active styles on pages that listen for touches

  addEventListener("click", function (e) {
    if (!e.target.closest) return;
    var n = e.target.closest(SEL);
    if (!n || n.disabled) return;
    // Once a tap: a label's tap arrives twice, the second time for its box.
    if (navigator.vibrate && e.isTrusted && Date.now() - buzzed > 80 && matchMedia("(pointer:coarse)").matches) { buzzed = Date.now(); try { navigator.vibrate(8); } catch (x) {} }
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !page(n)) return;
    bar.className = "on";
    setTimeout(stop, 12000);   // the visitor stopped it, or the connection went
  });
  function stop() { bar.className = ""; }
  // iPhones: the trial in public/buzz.js, on a device that asked for it. The address is the one first opened; the app tidies its own.
  try {
    var ask = /[?&]buzz=([01])/.exec(performance.getEntriesByType("navigation")[0].name);
    if (ask) ask[1] === "1" ? localStorage.setItem("tv-buzz", "1") : localStorage.removeItem("tv-buzz");
    if (localStorage.getItem("tv-buzz") && "switch" in document.createElement("input")) { var s = document.createElement("script"); s.src = "/buzz.js"; document.head.appendChild(s); }
  } catch (x) {}
  addEventListener("pageshow", stop);   // back from the next page: this one comes out of the browser's memory as it was left
})();

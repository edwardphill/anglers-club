// Asks each visitor once what else they'd like built (lib/feedback.js). The card waits for a minute of someone looking around,
// across pages, and then for a pause, so it never lands under a finger. It stays off while a box is open, someone is typing or
// the chat or its button is on the screen (Edward, 2026-12-30), takes no focus, and after it has shown once it leaves this device alone for three months.
// Off since 2026-12-30 (Edward: "remove pop up for now"): no page loads this file. To bring it back, add it to ANALYTICS_TAG in lib/analytics.js.
(function () {
  "use strict";
  if (/^\/(river-watch|admin|privacy)(\/|$)/.test(location.pathname)) return;   // a partner's page and the admin page go without
  var KEY = "tv-feedback", SPENT = "tv-feedback-secs", WAIT = 60, STEP = 3, REST = 90 * 864e5, moved = Date.now(), began = moved, chatted = false, card, timer;
  function track(name, p) { if (window.flyTrack) window.flyTrack(name, p); }
  function failed(status) { track("request_failed", { endpoint: "feedback", status: status }); }
  function user() { try { return JSON.parse(localStorage.getItem("nac-auth") || "null") || {}; } catch (e) { return {}; } }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  // Without storage it would ask on every page, so then it never asks.
  try { if (Date.now() - Number(localStorage.getItem(KEY) || 0) < REST) return; sessionStorage.setItem(SPENT, sessionStorage.getItem(SPENT) || "0"); } catch (e) { return; }

  function on(s) { var e = document.querySelector(s); return !!(e && e.getClientRects().length); }
  function busy() {
    if (chatted || Date.now() - began < 8000 || on(".tvc-tab")) return true;   // the chat's button takes a few seconds to know if anyone is here
    var a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;   // the Fly Picker lives in a shadow root
    return Date.now() - moved < 2500 || (a && /^(INPUT|TEXTAREA|SELECT|IFRAME)$/.test(a.tagName)) || !!document.querySelector("dialog[open],.tvc:not([hidden])");
  }
  function tick() {
    if (document.visibilityState === "hidden") return;
    try {
      var s = Number(sessionStorage.getItem(SPENT)) + STEP; sessionStorage.setItem(SPENT, String(s));
      if (s < WAIT || busy()) return;
      clearInterval(timer);
      if (Date.now() - Number(localStorage.getItem(KEY) || 0) < REST) return;   // another tab asked meanwhile
      localStorage.setItem(KEY, String(Date.now()));
      if (Number(localStorage.getItem(KEY))) show();
    } catch (e) { clearInterval(timer); }
  }

  // Bottom left, or across a phone's screen, above the Trout Map's bar when it's there.
  var CSS = ".tvf,.tvf *{box-sizing:border-box}.tvf{position:fixed;left:20px;bottom:calc(env(safe-area-inset-bottom,0px) + 20px);z-index:59;width:348px;padding:6px 6px 16px 18px;background:#fff;color:#10261E;border:1px solid #C9D5CE;border-top:4px solid #DB7B32;border-radius:14px;box-shadow:0 14px 44px rgba(8,28,22,.24);font:400 16px/1.4 Source Sans,ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;letter-spacing:0;text-transform:none;animation:tvf-in .35s cubic-bezier(.2,.8,.2,1)}@keyframes tvf-in{from{opacity:0;transform:translateY(14px)}}" +
    ".tvf-h{display:flex;align-items:flex-start;gap:4px}.tvf-h p{flex:1;margin:10px 0 0}.tvf-h b{display:block;font-size:17px;font-weight:600;line-height:1.3;letter-spacing:-.01em}.tvf-h span{display:block;margin-top:3px;color:#4A5F55;font-size:15px}.tvf .x{display:grid;place-items:center;flex:none;width:44px;height:44px;padding:0;border:0;background:none;color:#4A5F55;font-family:inherit;font-size:26px;font-weight:300;line-height:1;cursor:pointer}" +
    ".tvf form{margin:12px 12px 0 0;display:grid;gap:10px}.tvf textarea{display:block;width:100%;height:72px;padding:10px 12px;border:1px solid #8DA096;border-radius:10px;background:#fff;color:inherit;font-family:inherit;font-size:16px;line-height:1.4;resize:none}.tvf .go{min-height:46px;border:0;border-radius:10px;background:#0F3D2E;color:#fff;font-family:inherit;font-size:16px;font-weight:600;line-height:1;cursor:pointer}.tvf .go:hover{background:#0F6B4F}.tvf .go[disabled]{opacity:.6}.tvf textarea:focus-visible,.tvf button:focus-visible{outline:2px solid #0F6B4F;outline-offset:2px}" +
    ".tvf small{color:#4A5F55;font-size:13.5px}.tvf .e{margin:0;color:#A8321F;font-size:14.5px}.tvf .e:empty{display:none}.tvf .w{position:absolute;left:-9999px}" +
    "@media (max-width:560px){.tvf{left:12px;right:12px;width:auto;bottom:calc(env(safe-area-inset-bottom,0px) + 12px)}}.tvf.off{display:none}@media (prefers-reduced-motion:reduce){.tvf{animation:none}}@media print{.tvf{display:none}}";

  // The chat's button can come up after the card: the card steps aside until it goes, unless something is written in it.
  function place() {
    var chat = on(".tvc-tab"), words = card.querySelector("textarea"), writing = words && (words.value || words === document.activeElement);
    // Someone who just used or closed the chat isn't handed another box on the same page. It asks on a later one.
    if (chatted && words && !writing) { clearInterval(timer); card.remove(); try { localStorage.removeItem(KEY); } catch (e) {} return; }
    // On a phone it sits on top of whatever is along the bottom of the screen.
    var H = window.innerHeight, top = H;
    if (window.innerWidth <= 560) [".tvc-tab", ".tm-dock"].forEach(function (s) { var r = on(s) && document.querySelector(s).getBoundingClientRect(); if (r && r.bottom > H - 90 && r.top < H) top = Math.min(top, r.top); });
    card.style.bottom = top < H ? H - top + 12 + "px" : "";
    card.classList.toggle("off", on(".tvc") || (chat && !!words && !writing));
  }
  var sent = false;
  function close() { if (!sent) track("feedback_close"); clearInterval(timer); card.remove(); }
  function show() {
    var st = el("style"); st.textContent = CSS; document.head.appendChild(st);
    card = el("section", null, "tvf"); card.setAttribute("aria-label", "Suggest something");
    var h = el("div", null, "tvf-h"), p = el("p"), x = el("button", "×", "x"), f = el("form"), t = el("textarea"), w = el("input", null, "w"), go = el("button", "Send", "go"), err = el("p", "", "e"), me = user();
    p.setAttribute("role", "status"); x.type = "button"; x.setAttribute("aria-label", "Close"); x.onclick = function () { close(); };
    t.maxLength = 1000; t.setAttribute("aria-label", "What you'd like to see built"); w.name = "website"; w.tabIndex = -1; w.autocomplete = "off"; w.setAttribute("aria-hidden", "true"); err.setAttribute("role", "alert");
    h.appendChild(p); h.appendChild(x); f.appendChild(t); f.appendChild(w); f.appendChild(err);
    if (me.token && me.user && me.user.name) f.appendChild(el("small", "Your name goes with it."));
    f.appendChild(go); card.appendChild(h); card.appendChild(f); document.body.appendChild(card); place(); timer = setInterval(place, 500);
    p.appendChild(el("b", "Hey, anything else you want to see built? Lmk.")); p.appendChild(el("span", "Thanks for checking it out."));
    card.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    f.onsubmit = function (e) {
      e.preventDefault(); err.textContent = ""; var body = t.value.trim(); if (!body) return t.focus();
      var head = { "Content-Type": "application/json" }; if (me.token) head.Authorization = "Bearer " + me.token;
      go.disabled = true;
      fetch("/api/feedback", { method: "POST", headers: head, body: JSON.stringify({ body: body, page: location.pathname, website: w.value }) })
        .catch(function () { failed("offline"); throw new Error("The connection dropped. Try again."); })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { failed(String(r.status)); throw new Error(j.error || "That didn't send. Try again."); } }); })
        .then(function () { sent = true; track("feedback_sent"); f.remove(); p.textContent = ""; p.appendChild(el("b", "Got it. Thanks.")); x.focus(); setTimeout(close, 5000); })
        .catch(function (e) { go.disabled = false; err.textContent = e.message; });
    };
    track("feedback_shown");
  }

  ["scroll", "pointerdown", "keydown", "touchmove"].forEach(function (n) { window.addEventListener(n, function () { moved = Date.now(); }, { passive: true, capture: true }); });
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest(".tvc-tab,.tvc")) chatted = true; }, true);
  timer = setInterval(tick, STEP * 1000);
})();

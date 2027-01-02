// Add and remove, above the shops, guides or news list. Anyone can add a shop or a guide (with a Google sign-in).
// Removing one, and the news list, is for the site's admin. The server checks again on every change. Pages mark each entry with data-listing="its name".
(() => {
  const el = (t, text, props) => Object.assign(document.createElement(t), text != null ? { textContent: text } : {}, props || {});
  const fixed = document.currentScript.dataset.kind;
  const kind = () => fixed || (document.querySelector(".of-tabs [aria-current]").dataset.tab === "guides" ? "guide" : "shop");
  const NAME = { shop: "shop", guide: "guide", news: "headline" };
  let bar = null, removed = [], admin = false;
  async function call(body) {
    const a = window.FlyAuth.get(), h = { "Content-Type": "application/json" }; if (a) h.Authorization = "Bearer " + a.token;
    const r = await fetch("/api/shops" + (body ? "" : "?op=listings"), body ? { method: "POST", headers: h, body: JSON.stringify(body) } : { headers: h });
    const j = await r.json().catch(() => ({})); if (!r.ok) { if (body) flyTrack("request_failed", { endpoint: "shops", status: String(r.status) }); throw Object.assign(new Error(j.error || "Something went wrong. Try again."), { status: r.status }); } return j;
  }
  const reload = () => { const u = new URL(location.href); u.hash = ""; u.searchParams.set("v", Date.now()); location.replace(u); };
  async function act(body, btn) { btn.disabled = true; try { await call(body); reload(); } catch (e) { btn.disabled = false; alert(e.message); } }
  // page: the slug of a shop or guide with its own page here. Only the admin removes those, and the page comes down with it.
  const status = (page, to) => (kind() === "guide" ? { op: "guide_status", guide: page, status: to } : { op: "shop_status", shop: page, status: to });
  window.FlyListings = {
    on: () => admin,
    remove(name, btn, page) {
      if (confirm(page ? `Remove ${name}? Its page comes down too. You can put it back from the Removed list.` : `Remove ${name}? You can add it back later.`)) act(page ? status(page, "hidden") : { op: "listing_remove", kind: kind(), name }, btn);
    },
  };

  async function form() {
    const k = kind();
    if (!admin && !(await window.FlyAuth.ask(`Sign in with Google to add a ${NAME[k]} to the map. It keeps the list free of junk.`, true))) return;
    flyTrack("form_open", { form: "listing_" + k });
    const d = el("dialog", null, { className: "ad-d" }), f = el("form"), field = (label, name, props) => { const l = el("label", label), i = el("input", null, { name, maxLength: 160, ...props }); l.append(i); f.append(l); };
    f.append(el("h2", "Add a " + NAME[k])); if (k !== "news" && !admin) f.append(el("p", "It goes on the map right away. Check the spelling first."));
    if (k === "news") { field("Headline", "name", { required: true }); field("Link", "website", { required: true, inputMode: "url", autocapitalize: "none" }); } else {
      field("Name", "name", { required: true, maxLength: 80 }); if (k === "shop") field("Street address (optional)", "address");
      field("Town", "city", { required: true });
      const l = el("label", "State"), s = el("select", null, { name: "state" }); [["TN", "Tennessee"], ["NC", "North Carolina"], ["GA", "Georgia"]].forEach(([v, t]) => s.append(el("option", t, { value: v }))); l.append(s); f.append(l);
      const st = document.querySelector(".of-st [aria-pressed=true]"); if (st && st.dataset.st) s.value = st.dataset.st;   // the state they are looking at
      f.append(el("p", "Add a phone number, a website, or both. An Instagram link works.")); field("Phone", "phone", { type: "tel", autocomplete: "off" }); field("Website", "website", { inputMode: "url", autocapitalize: "none" });
      if (k === "guide") field("Where they guide (optional)", "waters");
    }
    const err = el("p", "", { className: "ad-e" }); err.setAttribute("role", "alert");
    const row = el("div", null, { className: "ad-r" }), ok = el("button", "Add " + NAME[k], { type: "submit", className: "cta" }), no = el("button", "Cancel", { type: "button", className: "cta ghost", onclick: () => d.close() });
    row.append(ok, no); f.append(err, row); d.append(f); document.body.append(d); d.onclose = () => d.remove();
    f.onsubmit = async (e) => { e.preventDefault(); ok.disabled = true; err.textContent = ""; try { await call({ op: "listing_add", kind: k, ...Object.fromEntries(new FormData(f)) }); flyTrack("listing_added", { kind: k }); reload(); } catch (x) {
      ok.disabled = false; err.textContent = x.message;
      // Already on the map: the owner goes on from here to asking for it.
      const want = f.elements.name.value.trim().toLowerCase(), b = x.status === 409 && [...document.querySelectorAll("li [data-claim]")].find((n) => n.dataset.kind === k && n.dataset.claim.toLowerCase() === want);
      if (b) err.append(" ", el("button", b.textContent, { type: "button", className: "cl", onclick: () => { d.close(); b.click(); } }));
    } };
    d.showModal();
  }
  function draw() {
    document.querySelectorAll(".ad-x").forEach((x) => x.remove()); if (bar) bar.remove(); bar = null;
    if (!admin && fixed) return;
    const k = kind(); bar = el("div", null, { className: "ad" });
    bar.append(el("button", "Add a " + NAME[k], { type: "button", className: "cta", onclick: form }));
    const gone = removed.filter((x) => x.kind === k);
    if (gone.length) {
      const d = el("details"), ul = el("ul"); d.append(el("summary", `Removed (${gone.length})`), ul);
      gone.forEach((x) => { const li = el("li", x.name + " "), b = el("button", "Put back", { type: "button" }); b.onclick = () => act(x.page ? status(x.page, "active") : { op: "listing_restore", kind: k, name: x.name }, b); li.append(b); ul.append(li); });
      bar.append(d);
    }
    (document.querySelector(".of-st") || document.querySelector(".nw-top")).before(bar);
    document.querySelectorAll("[data-listing]").forEach((x) => { const page = x.dataset.page; if (!window.FlyListings.on(x.dataset.listing, page)) return; const b = el("button", "Remove", { type: "button", className: "ad-x" }); b.setAttribute("aria-label", "Remove " + x.dataset.listing); b.onclick = () => window.FlyListings.remove(x.dataset.listing, b, page); x.append(b); });
  }
  async function check() { try { const j = window.FlyAuth.get() ? await call() : {}; admin = !!j.admin; removed = j.removed || []; } catch { admin = false; } draw(); }
  document.addEventListener("outfitters:tab", draw);
  window.FlyAuth.ready.then(check); window.FlyAuth.on(check);
})();

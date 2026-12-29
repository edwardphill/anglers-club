// Add and remove, above the shops, guides or news list. Anyone can add a shop or a guide (with a Google sign-in) and remove
// their own; the rest is for the site's admin. The server checks again on every change. Pages mark each entry with data-listing="its name".
(() => {
  const el = (t, text, props) => Object.assign(document.createElement(t), text != null ? { textContent: text } : {}, props || {});
  const fixed = document.currentScript.dataset.kind;
  const kind = () => fixed || (document.querySelector(".of-tabs [aria-current]").dataset.tab === "guides" ? "guide" : "shop");
  const NAME = { shop: "shop", guide: "guide", news: "headline" };
  let bar = null, removed = [], mine = [], admin = false;
  async function call(body) {
    const a = window.FlyAuth.get(), h = { "Content-Type": "application/json" }; if (a) h.Authorization = "Bearer " + a.token;
    const r = await fetch("/api/shops" + (body ? "" : "?op=listings"), body ? { method: "POST", headers: h, body: JSON.stringify(body) } : { headers: h });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Something went wrong. Try again."); return j;
  }
  const reload = () => { const u = new URL(location.href); u.hash = ""; u.searchParams.set("v", Date.now()); location.replace(u); };
  async function act(body, btn) { btn.disabled = true; try { await call(body); reload(); } catch (e) { btn.disabled = false; alert(e.message); } }
  // page: the slug of a shop or guide with its own page here. Only the admin removes those, and the page comes down with it.
  const status = (page, to) => (kind() === "guide" ? { op: "guide_status", guide: page, status: to } : { op: "shop_status", shop: page, status: to });
  window.FlyListings = {
    on: (name, page) => admin || (!page && mine.some((x) => x.kind === kind() && x.name === name)),
    remove(name, btn, page) {
      if (confirm(page ? `Remove ${name}? Its page comes down too. You can put it back from the Removed list.` : `Remove ${name}? You can add it back later.`)) act(page ? status(page, "hidden") : { op: "listing_remove", kind: kind(), name }, btn);
    },
  };

  async function form() {
    const k = kind();
    if (!admin && !(await window.FlyAuth.ask(`Sign in with Google to add a ${NAME[k]} to the map. It keeps the list free of junk.`, true))) return;
    flyTrack("form_open", { form: "listing_" + k });
    const d = el("dialog", null, { className: "ad-d" }), f = el("form"), field = (label, name, props) => { const l = el("label", label), i = el("input", null, { name, maxLength: 160, ...props }); l.append(i); f.append(l); };
    f.append(el("h2", "Add a " + NAME[k])); if (k !== "news" && !admin) f.append(el("p", "It goes on the map right away, and you can remove it later."));
    if (k === "news") { field("Headline", "name", { required: true }); field("Link", "website", { required: true, inputMode: "url", autocapitalize: "none" }); } else {
      field("Name", "name", { required: true, maxLength: 80 }); if (k === "shop") field("Street address (optional)", "address");
      field("Town", "city", { required: true });
      const l = el("label", "State"), s = el("select", null, { name: "state" }); [["TN", "Tennessee"], ["NC", "North Carolina"], ["GA", "Georgia"]].forEach(([v, t]) => s.append(el("option", t, { value: v }))); l.append(s); f.append(l);
      f.append(el("p", "Add a phone number, a website, or both. An Instagram link works.")); field("Phone", "phone", { type: "tel" }); field("Website", "website", { inputMode: "url", autocapitalize: "none" });
      if (k === "guide") field("Where they guide (optional)", "waters");
    }
    const err = el("p", "", { className: "ad-e" }); err.setAttribute("role", "alert");
    const row = el("div", null, { className: "ad-r" }), ok = el("button", "Add " + NAME[k], { type: "submit", className: "cta" }), no = el("button", "Cancel", { type: "button", className: "cta ghost", onclick: () => d.close() });
    row.append(ok, no); f.append(err, row); d.append(f); document.body.append(d); d.onclose = () => d.remove();
    f.onsubmit = async (e) => { e.preventDefault(); ok.disabled = true; err.textContent = ""; try { await call({ op: "listing_add", kind: k, ...Object.fromEntries(new FormData(f)) }); flyTrack("listing_added", { kind: k }); reload(); } catch (x) { ok.disabled = false; err.textContent = x.message; } };
    d.showModal();
  }
  // Give a claimed shop to its owner: makes the shop's page and an invite for one Google address. Nothing is emailed from
  // here, so the last step offers the reply to send.
  function owner(li) {
    const name = li.dataset.listing, d = el("dialog", null, { className: "ad-d" }), f = el("form"), l = el("label", "Owner's Google email"), i = el("input", null, { name: "email", type: "email", required: true, maxLength: 120, autocapitalize: "none" });
    l.append(i); f.append(el("h2", "Set the owner of " + name), el("p", "They get a page for the shop and can post river reports. Check they work there first."), l);
    const err = el("p", "", { className: "ad-e" }); err.setAttribute("role", "alert");
    const row = el("div", null, { className: "ad-r" }), ok = el("button", "Set owner", { type: "submit", className: "cta" });
    row.append(ok, el("button", "Cancel", { type: "button", className: "cta ghost", onclick: () => d.close() })); f.append(err, row); d.append(f); document.body.append(d); d.onclose = () => d.remove();
    f.onsubmit = async (e) => {
      e.preventDefault(); ok.disabled = true; err.textContent = ""; const to = i.value.trim();
      try {
        await call({ op: "shop_create", name, city: li.dataset.city, state: li.dataset.st, owner_email: to });
        const site = location.origin + "/my-shop", text = `${name} is yours on Tennessee Valley Angler.\r\n\r\nSign in with ${to} at ${site} to edit your page and post river reports.`;
        f.replaceChildren(el("h2", "Owner set"), el("p", `${to} can now sign in at ${site}. They don't get an email from the site, so send them this.`),
          (() => { const r = el("div", null, { className: "ad-r" }); r.append(el("a", "Write the email", { className: "cta", href: `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(name + " on Tennessee Valley Angler")}&body=${encodeURIComponent(text)}` }), el("button", "Done", { type: "button", className: "cta ghost", onclick: reload })); return r; })());
        d.onclose = reload;
      } catch (x) { ok.disabled = false; err.textContent = x.message; }
    };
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
    document.querySelectorAll("[data-listing]").forEach((x) => { const page = x.dataset.page; if (!window.FlyListings.on(x.dataset.listing, page)) return; const b = el("button", "Remove", { type: "button", className: "ad-x" }); b.setAttribute("aria-label", "Remove " + x.dataset.listing); b.onclick = () => window.FlyListings.remove(x.dataset.listing, b, page); x.append(b); if (admin && x.dataset.city) { const o = el("button", "Set owner", { type: "button", className: "ad-x ad-o", onclick: () => owner(x) }); o.setAttribute("aria-label", "Set the owner of " + x.dataset.listing); x.append(o); } });
  }
  async function check() { try { const j = window.FlyAuth.get() ? await call() : {}; admin = !!j.admin; removed = j.removed || []; mine = j.mine || []; } catch { admin = false; } draw(); }
  document.addEventListener("outfitters:tab", draw);
  window.FlyAuth.ready.then(check); window.FlyAuth.on(check);
})();

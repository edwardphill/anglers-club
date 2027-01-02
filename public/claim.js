// "Is this your shop?" on the shops and guides page, its map cards and a shop page nobody runs yet: sign in with Google, leave
// a name, role and phone number, and the site admin approves or declines it on My shop (lib/claims.js).
(() => {
  const mail = document.currentScript.dataset.mail;
  const el = (t, text, props) => Object.assign(document.createElement(t), text != null ? { textContent: text } : {}, props || {});
  const mailTo = (before) => { const p = el("p", before + " ", { className: "muted" }); p.append(el("a", mail, { href: "mailto:" + mail }), "."); return p; };
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-claim]"); if (b) open(b.dataset.claim, b.dataset.kind, b.dataset.page || ""); });
  async function open(listing, kind, page) {
    if (!(await window.FlyAuth.ask(`Sign in with Google to ask for ${listing}. You'll run its page with this account.`, true))) return;
    flyTrack("form_open", { form: "claim_" + kind });
    const d = el("dialog", null, { className: "ad-d" }), f = el("form"), t = el("h2", listing, { id: "cl-t", tabIndex: -1, autofocus: true });   // so the keyboard waits until it is needed
    d.setAttribute("aria-labelledby", "cl-t");
    const field = (label, name, props) => { const l = el("label", label), i = el("input", null, { name, required: true, ...props }); l.append(i); f.append(l); return i; };
    f.append(t, el("p", "Tell us who you are. We'll check, then you can edit the page and answer messages. Only the person who runs this site sees this."));
    field("Your name", "name", { maxLength: 80, autocomplete: "name", value: window.FlyAuth.known() });
    const roles = el("fieldset", null, { className: "ad-c" }); roles.append(el("legend", "Your role"));
    (kind === "guide" ? ["Guide", "Owner", "Manager"] : ["Owner", "Manager", "Staff"]).forEach((r) => { const l = el("label"); l.append(el("input", null, { type: "radio", name: "role", value: r, required: true }), el("span", r)); roles.append(l); });
    f.append(roles);
    field("Phone number", "phone", { type: "tel", maxLength: 40, autocomplete: "tel" });
    const err = el("p", "", { className: "ad-e" }); err.setAttribute("role", "alert");
    const row = el("div", null, { className: "ad-r" }), ok = el("button", "Send", { type: "submit", className: "cta" });
    row.append(ok, el("button", "Cancel", { type: "button", className: "cta ghost", onclick: () => d.close() }));
    f.append(err, row, mailTo("Questions? Email")); d.append(f); document.body.append(d); d.onclose = () => d.remove();
    f.onsubmit = async (e) => {
      e.preventDefault(); ok.disabled = true; err.textContent = "";
      try {
        const r = await fetch("/api/shops", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + window.FlyAuth.get().token }, body: JSON.stringify({ op: "claim", kind, listing, page, ...Object.fromEntries(new FormData(f)) }) });
        const j = await r.json().catch(() => ({})); if (!r.ok) { flyTrack("request_failed", { endpoint: "shops", status: String(r.status) }); throw new Error(j.error || "Something went wrong. Try again."); }
        flyTrack("claim_sent", { kind });
        const done = el("p"), my = el("a", "My shop", { href: "/my-shop" }); done.append("We'll check and may call you. Once it's approved, sign in at ", my, " with this same Google account to run your page."); done.setAttribute("role", "status");
        const r2 = el("div", null, { className: "ad-r" }); r2.append(el("button", "Close", { type: "button", className: "cta", onclick: () => d.close() }));
        t.textContent = "Sent"; f.replaceChildren(t, done, mailTo("Questions? Email"), r2);
      } catch (x) { ok.disabled = false; err.textContent = x.message; }
    };
    d.showModal();
  }
})();

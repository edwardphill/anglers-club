/* Find a spot on the stocking maps: a search box over each map that lists only what that map holds (its waters, their
   counties and the towns drawn on it). Picking one moves the map there; a water also gets a card with its next date.
   The filters under the map don't limit it, so a water with nothing coming up can still be found. */
const FIND = { TN: { id: "sk", act: 0, hits: [] }, GA: { id: "ga", act: 0, hits: [] } };
const findOf = (el) => (el.closest("#v-stocking [data-st='GA']") ? FIND.GA : FIND.TN);
const findKey = (s) => String(s).toLowerCase().replace(/[.'’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// Everything the map showing can find: { kind, n, sub, key, id | c | lon, lat }.
function findSpots(F) {
  const ga = F === FIND.GA, D = ga ? GA.data : SK.data; if (!D || !window.DrawnMap) return [];
  if (F.of === D) return F.spots;
  const st = D.state, B = ga ? [-85.75, -82.35, 33.6, 35.12] : [SK.B.x0, SK.B.x1, SK.B.y0, SK.B.y1];
  const counties = ga ? Object.keys(GA.cc) : [...new Set(D.waters.flatMap((L) => L.county.split("/")))];
  F.of = D;
  F.spots = [
    ...D.waters.map((L) => ({ kind: "water", n: L.name, sub: ga ? gaCounty(L) : L.county + " County", key: findKey(L.name + " " + (L.alias || "")), id: L.id })),
    ...counties.map((c) => ({ kind: "county", n: c + " County", key: findKey(c + " county"), c,
      sub: ga ? "" : `${D.waters.filter((L) => L.county.split("/").includes(c)).length} stocked` })),
    ...DrawnMap.towns().filter((t) => t.lon > B[0] && t.lon < B[1] && t.lat > B[2] && t.lat < B[3])
      .map((t) => ({ kind: "town", n: t.n, sub: "Town" + (t.st !== st ? ", " + t.st : ""), key: findKey(t.n), lon: t.lon, lat: t.lat })),
  ];
  return F.spots;
}
// Every typed word has to start a word of the name. Names that begin with what was typed come first, then waters before places.
function findHits(F, q) {
  const words = findKey(q).split(" ").filter(Boolean); if (!words.length) return [];
  const order = { water: 0, county: 1, town: 2 }, full = words.join(" ");
  return findSpots(F).filter((s) => words.every((w) => (" " + s.key).includes(" " + w)))
    .map((s) => ({ s, a: s.key.startsWith(full) ? 0 : 1 }))
    .sort((x, y) => x.a - y.a || order[x.s.kind] - order[y.s.kind] || x.s.n.localeCompare(y.s.n) || x.s.sub.localeCompare(y.s.sub)).map((x) => x.s).slice(0, 8);
}
function findDraw(F) {
  const inp = $(`#${F.id}-find`), ul = $(`#${F.id}-find-list`), q = inp.value.trim();
  F.hits = findHits(F, q); F.act = Math.min(F.act, Math.max(0, F.hits.length - 1));
  const open = !!q && document.activeElement === inp;
  ul.hidden = !open; inp.setAttribute("aria-expanded", String(open && F.hits.length > 0));
  if (open && F.hits.length) inp.setAttribute("aria-activedescendant", `${F.id}-find-${F.act}`); else inp.removeAttribute("aria-activedescendant");
  if (!open) return;
  const D = F === FIND.GA ? GA.data : SK.data;
  ul.innerHTML = F.hits.map((s, i) => `<li role="option" id="${F.id}-find-${i}" data-find="${i}" aria-selected="${i === F.act}"><b>${esc(s.n)}</b><span>${esc(s.sub)}</span></li>`).join("")
    || `<li class="none" role="presentation">${D ? `Nothing by that name on the ${esc(stateName(D.state))} map.` : "Loading the schedule…"}</li>`;
}
const stateName = (st) => ({ TN: "Tennessee", NC: "North Carolina", GA: "Georgia" })[st] || st;
function findClose(F) { const ul = $(`#${F.id}-find-list`), inp = $(`#${F.id}-find`); if (ul) ul.hidden = true; if (inp) { inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); } }
function findClear() { document.querySelectorAll("[data-finder]").forEach((el) => { el.value = ""; }); }
async function findPick(F, i) {
  const s = F.hits[i]; if (!s) return;
  const inp = $(`#${F.id}-find`); inp.value = s.n; inp.blur(); findClose(F);
  flyTrack("stocking_filter", { filter: "map_search", choice: s.kind });
  if (F === FIND.GA) {
    if (s.kind === "town") { const [x, y] = GA.proj(s.lon, s.lat); GA.pz.centerOn(x, y, 5); mapIntoView("#ga-map"); return; }
    await gaShow(s.kind === "water" ? { w: s.id, cs: GA.data.waters[s.id].cs } : { w: null, cs: [s.c] });
    return;
  }
  if (s.kind === "water") { await skShow(s.id); return; }
  SK.sel = null; renderStockingTab();
  if (s.kind === "town") { const [x, y] = SK.proj(s.lon, s.lat); SK.pz.centerOn(x, y, SK.narrow ? 8 : 5); }
  else {
    // A county: far enough out to hold all its waters. Filters that hide them stay as they are.
    const z = SK.map.fit(SK.data.waters.filter((L) => L.county.split("/").includes(s.c)), SK.narrow ? 9 : 6);
    SK.pz.animateTo(z);
  }
  mapIntoView("#sk-map");
}
function mapIntoView(sel) {
  const el = $(sel), r = el.getBoundingClientRect();
  if (r.top < 60 || r.bottom > innerHeight) el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
}
// The picked water's card on the map: its name, county and next date. Tapping it opens the full schedule.
function mapCard() {
  const ga = skState() === "GA", el = $(ga ? "#ga-card" : "#sk-card"), id = ga ? GA.sel : SK.sel, D = ga ? GA.data : SK.data; if (!el) return;
  const L = id != null && D ? D.waters[id] : null; el.hidden = !L; if (!L) return;
  let when;
  if (ga) when = L.plan;
  else {
    const n = skNext(L, todayStr());
    when = n ? `Next stocking: ${evLabel(n)}` : L.months.length ? `Stocked monthly, ${monthsText(L)}` : SK.over && D.pending ? "Next dates not posted yet" : "Done for the season";
  }
  setHTML(el, `<b>${esc(L.name)}</b><span>${esc(ga ? gaCounty(L) : L.county + " County")}</span><span>${esc(when)}</span><i>${ga ? "See details" : "See all dates"}</i>`);
  el.dataset.card = id;
}
document.addEventListener("input", (e) => { if (e.target.matches("[data-finder]")) { const F = findOf(e.target); F.act = 0; findDraw(F); } });
document.addEventListener("focusin", (e) => { if (e.target.matches("[data-finder]")) { e.target.select(); findDraw(findOf(e.target)); } });
document.addEventListener("focusout", (e) => { if (e.target.matches("[data-finder]")) findClose(findOf(e.target)); });
document.addEventListener("keydown", (e) => {
  if (!e.target.matches || !e.target.matches("[data-finder]") || e.isComposing) return;
  const F = findOf(e.target), n = F.hits.length;
  if (e.key === "Enter") { e.preventDefault(); findDraw(F); findPick(F, F.act); }
  else if (e.key === "Escape") findClose(F);
  else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && n) { e.preventDefault(); F.act = (F.act + (e.key === "ArrowDown" ? 1 : n - 1)) % n; findDraw(F); }
});
// The list is pressed before the box loses focus, so the box keeps it until the tap lands.
document.addEventListener("mousedown", (e) => { if (e.target.closest(".find-list")) e.preventDefault(); });
document.addEventListener("click", (e) => {
  const li = e.target.closest("[data-find]"); if (li) { findPick(findOf(li), +li.dataset.find); return; }
  const c = e.target.closest("[data-card]"); if (c) (c.id === "ga-card" ? gaOpen : openWater)(+c.dataset.card);
});

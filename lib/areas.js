// The parts of the country anglers name when they search ("Cumberland Plateau", "the Smokies"), as the counties and rivers
// this site has data for. Used by the MCP server (lib/mcp.js) and the area pages (lib/area-pages.js).
// rules: things to know first. Each is [text, source name, address] and was read on that page on the date in RULES_CHECKED.
export const RULES_CHECKED = "2026-12-30";
const NPS_LAW = ["36 CFR 7.14", "https://www.law.cornell.edu/cfr/text/36/7.14"];
const TN_BOOK = ["Tennessee trout regulations", "https://www.eregulations.com/tennessee/fishing/trout-regulations"], NC_BOOK = ["NC Wildlife Resources Commission", "https://www.ncwildlife.gov/fishing/trout-fishing-north-carolina"];
const CHEROKEE = ["Fish Cherokee", "https://visitcherokeenc.com/play/outdoor-adventure/fish-cherokee/fishing-rules/"];
const OBED = ["Obed Wild and Scenic River", "https://www.nps.gov/obed/planyourvisit/fishing-at-the-obed.htm"], BISO = ["Big South Fork", "https://www.nps.gov/biso/planyourvisit/fishing.htm"];
const TN_LIMIT = ["Tennessee's statewide limit is seven trout a day, all species together. Some waters have their own rules.", ...TN_BOOK];
const SMOKIES = [
  ["A Tennessee or North Carolina fishing license is good anywhere in Great Smoky Mountains National Park.", ...NPS_LAW],
  ["Only single-hook artificial flies and lures are allowed in the park. No bait.", ...NPS_LAW],
  ["The park is open to fishing all year, sunrise to sunset. Trout and bass under seven inches go back, and the limit is five fish a day, all kinds together.", ...NPS_LAW],
];
const TRIBAL = ["Waters on the Cherokee reservation need a tribal permit. A North Carolina license doesn't cover them.", ...CHEROKEE];
const NC_DH = ["North Carolina Delayed Harvest waters are catch and release with single-hook artificial lures from October 1 until early June.", ...NC_BOOK];

export const AREAS = [
  { slug: "cumberland-plateau", name: "Cumberland Plateau", title: "Cumberland Plateau fishing", center: [35.95, -85.03], miles: 60,
    say: ["cumberland plateau", "the plateau", "upper cumberland"],
    lede: "Stocked trout water on the Tennessee Plateau and along its edges, with the dates.",
    counties: { TN: ["Cumberland", "Fentress", "Morgan", "Scott", "Pickett", "Overton", "Putnam", "Van Buren", "Sequatchie", "Grundy", "Marion", "Rhea", "Roane"] },
    also: { TN: ["Big Soddy Creek", "N. Chickamauga Creek"] },
    rivers: ["caney_fork"], riverNote: "The Caney Fork starts on the Plateau. Its trout water is below Center Hill Dam, just to the west.",
    rules: [
      ["Smallmouth bass are the most common game fish caught in the Obed, and it holds muskie. You need a Tennessee fishing license.", "Obed Wild and Scenic River", "https://www.nps.gov/obed/learn/nature/fish.htm"],
      ["Most people who fish the Obed go to Lilly and Nemo. Jett Bridge and Barnett Bridge are quieter.", ...OBED],
      ["Big South Fork follows Tennessee and Kentucky rules, depending on which state you're in.", ...BISO],
      ["Big Soddy Creek above Back Valley Road is Delayed Harvest from November 1 through the end of February: artificial lures only, and trout go back.", ...TN_BOOK],
      TN_LIMIT,
    ] },
  { slug: "smoky-mountains", name: "Smoky Mountains", title: "Smoky Mountains trout fishing", center: [35.61, -83.49], miles: 45,
    say: ["smoky mountains", "smokies", "great smoky mountains", "gsmnp", "smoky mountain"],
    lede: "Trout fishing in and around Great Smoky Mountains National Park, on both sides of the state line.",
    counties: { TN: ["Sevier", "Blount", "Cocke"], NC: ["Swain", "Haywood"] },
    rivers: ["little_river"],
    rules: [...SMOKIES, TRIBAL, ["Gatlinburg's own trout streams need a Gatlinburg permit.", ...TN_BOOK]] },
  { slug: "western-north-carolina", name: "Western North Carolina", title: "Western North Carolina trout fishing", center: [35.5, -82.6], miles: 90,
    say: ["western north carolina", "wnc", "nc mountains", "north carolina mountains", "north carolina high country"],
    lede: "Delayed Harvest waters by county, with fly shops and guides from Bryson City to Boone.",
    counties: { NC: "all" }, rivers: [],
    rules: [NC_DH, ["North Carolina Hatchery Supported waters close from March 1 until the first Saturday in April.", ...NC_BOOK], ["North Carolina wild trout waters are open all year with single-hook artificial lures. Four trout a day, seven inches or longer.", ...NC_BOOK], TRIBAL] },
  { slug: "east-tennessee", name: "East Tennessee", title: "East Tennessee trout fishing", center: [36.1, -83.2], miles: 110,
    say: ["east tennessee", "northeast tennessee", "tri-cities", "tri cities"],
    lede: "The tailwaters below the dams, the national forest streams, and every stocked water by county.",
    counties: { TN: ["Sullivan", "Washington", "Carter", "Johnson", "Unicoi", "Greene", "Hawkins", "Hancock", "Claiborne", "Grainger", "Hamblen", "Jefferson", "Knox", "Anderson", "Campbell", "Blount", "Sevier", "Cocke", "Monroe", "McMinn", "Polk", "Hamilton"] },
    rivers: ["south_holston", "watauga", "holston", "clinch", "doe", "little_river", "tellico", "hiwassee"],
    rules: [TN_LIMIT, ["Delayed Harvest runs October 1 through January 31 on Buffalo Creek, and through the end of February on the Doe, Hiwassee, Tellico and Paint Creek sections. Artificial lures only, and trout go back.", ...TN_BOOK]] },
  { slug: "north-georgia", name: "North Georgia", title: "North Georgia trout fishing", center: [34.8, -84.0], miles: 60,
    say: ["north georgia", "northeast georgia", "georgia mountains", "blue ridge georgia"],
    lede: "Stocked streams by county, the stockings the state has reported, and the Toccoa.",
    counties: { GA: "all" }, rivers: ["toccoa"], rules: [] },
];
// All of it together. The hub page, and what "Southern Appalachia" means to the MCP server.
export const WHOLE = { slug: "", name: "Southern Appalachia", title: "Southern Appalachian fly fishing", center: [35.5, -83.6], miles: 150,
  say: ["southern appalachia", "southern appalachian", "southern appalachians", "southern appalachian mountains", "tennessee valley", "southeast"], areas: AREAS };

const words = (s) => String(s || "").toLowerCase().replace(/[^a-z]+/g, " ").trim();
// Where an area can be read about on the site.
export const areaPath = (a) => "/fishing" + (a.slug ? "/" + a.slug : "");
export const areaBySlug = (slug) => AREAS.find((a) => a.slug === String(slug || "").toLowerCase()) || null;
export function areaNamed(text) {
  const t = words(text).replace(/^the /, "");
  return t ? [...AREAS, WHOLE].find((a) => words(a.name) === t || a.slug.replace(/-/g, " ") === t || a.say.some((s) => words(s).replace(/^the /, "") === t)) || null : null;
}
// Is a water (one row of data/stocking-*.json, with its state) in an area?
export function inArea(area, state, w) {
  if (area.areas) return area.areas.some((a) => inArea(a, state, w));
  const c = area.counties[state];
  return c === "all" || (!!c && w.county.split(/\s*[/,]\s*/).some((x) => c.includes(x))) || ((area.also || {})[state] || []).includes(w.name);
}

// Towns people name when they ask where to fish. Each has a page, /fishing/near/<slug> (lib/town-pages.js). Add one only if
// there is water, a shop or a schedule near it that the others don't have.
export const TOWNS = [
  ["Townsend", "TN", "smoky-mountains"], ["Gatlinburg", "TN", "smoky-mountains"], ["Bryson City", "NC", "smoky-mountains"], ["Cherokee", "NC", "smoky-mountains"],
  ["Tellico Plains", "TN", "east-tennessee"], ["Reliance", "TN", "east-tennessee"], ["Elizabethton", "TN", "east-tennessee"], ["Bristol", "TN", "east-tennessee"], ["Knoxville", "TN", "east-tennessee"], ["Chattanooga", "TN", "east-tennessee"],
  ["Crossville", "TN", "cumberland-plateau"], ["Cookeville", "TN", "cumberland-plateau"],
  ["Asheville", "NC", "western-north-carolina"], ["Brevard", "NC", "western-north-carolina"], ["Boone", "NC", "western-north-carolina"],
  ["Blue Ridge", "GA", "north-georgia"], ["Helen", "GA", "north-georgia"], ["Ellijay", "GA", "north-georgia"],
].map(([city, state, area]) => ({ slug: `${city.toLowerCase().replace(/ /g, "-")}-${state.toLowerCase()}`, city, state, area, name: `${city}, ${state}` }));
export const townPath = (t) => "/fishing/near/" + t.slug;

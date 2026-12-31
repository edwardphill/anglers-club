// Which trout waters have a special season on a given day, from the agencies' own pages. The trip planner gets the list for
// today, so it never has to work out (or guess) what else is in season. Read again when an agency posts a new year.
export const SEASONS_READ = "2026-12-30";
const TN = "https://www.eregulations.com/tennessee/fishing/trout-regulations", GA = "https://www.eregulations.com/georgia/fishing/trout-fishing";
const NC = "https://www.ncwildlife.gov/fishing/trout-fishing-north-carolina";
const FEB = "02-29"; // the end of February, leap year or not

// The first Saturday of a month (1 to 12), as MM-DD; days moves it, so -1 is the Friday before.
const firstSaturday = (year, month, days = 0) => {
  const d = new Date(Date.UTC(year, month - 1, 1));
  d.setUTCDate(1 + ((6 - d.getUTCDay() + 7) % 7) + days);
  return d.toISOString().slice(5, 10);
};

// kind: "dh" is catch and release with artificial lures only; "closed" is no fishing. from and to are MM-DD, both included.
const dh = (state, water, where, from, to, url) => ({ kind: "dh", state, water, where, from, to, url });
const closed = (state, water, where, from, to, url) => ({ kind: "closed", state, water, where, from, to, url });
export const seasons = (year) => [
  dh("TN", "Tellico River", "mouth of the North River up to the North Carolina line", "10-01", FEB, TN),
  dh("TN", "Hiwassee River", "Apalachia Powerhouse down to the L&N Railroad Bridge", "10-01", FEB, TN),
  dh("TN", "Doe River", "inside Roan Mountain State Park", "10-01", FEB, TN),
  dh("TN", "Paint Creek", "Paint Creek Campground down to the French Broad", "10-01", FEB, TN),
  dh("TN", "Buffalo Creek", "mill dam down to the Buffalo Springs WMA boundary", "10-01", "01-31", TN),
  dh("TN", "Big Soddy Creek", "above Back Valley Road", "11-01", FEB, TN),
  dh("TN", "Acorn Lake", "Montgomery Bell State Park", "12-01", "03-31", TN),
  dh("TN", "Gatlinburg's streams", "Gatlinburg permit needed, closed every Thursday", "12-01", "03-31", TN),
  dh("NC", "All of North Carolina's Delayed Harvest waters", "single-hook artificial lures", "10-01", firstSaturday(year, 6, -1), NC),
  ...[["Toccoa River", "Forest Service water, from 0.4 miles above Shallowford Bridge up to near the Sandy Bottom Canoe Access"],
    ["Amicalola Creek", "Steele Bridge Road down to Highway 53"], ["Smith Creek", "Unicoi State Park, below Unicoi Dam"],
    ["Chattooga River", "Highway 28 bridge up to the mouth of Reed Creek"], ["Chattahoochee River", "Sope Creek down to Cobb Parkway (US 41)"],
  ].map(([w, where]) => dh("GA", w, where, "11-01", "05-14", GA)),
  closed("TN", "South Holston River", "Hickory Tree Bridge up to Bottom Creek, and from the downstream point of Boy's Island up to the first island above Webb Road Bridge", "11-01", "01-31", TN),
  closed("TN", "Clear Creek (Anderson County)", "Highway 441 up to the second dam", "11-01", "03-31", TN),
  closed("NC", "Hatchery Supported waters", "except power reservoirs and city water supply reservoirs", "03-01", firstSaturday(year, 4, -1), NC),
];

// Is a season on that day (YYYY-MM-DD)? One that starts in the fall runs over New Year's.
export function onDay(s, day) {
  const d = day.slice(5);
  return s.from <= s.to ? d >= s.from && d <= s.to : d >= s.from || d <= s.to;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const say = (md) => (md === FEB ? "the end of February" : `${MONTHS[Number(md.slice(0, 2)) - 1]} ${Number(md.slice(3))}`);
const row = (s) => `- ${s.water}, ${s.state} (${s.where}): ${say(s.from)} through ${say(s.to)}`;

// Which nearby water puts a season on a place's list: the name on the stocking schedule or of our river guide, and the county when the
// name is a common one. The Chattahoochee's is left out: that stretch is by Atlanta, and the river people fish by Helen is another one.
const BY = [["TN", /^tellico river/, "Tellico River"], ["TN", /hiwassee river/, "Hiwassee River"], ["TN", /^doe river/, "Doe River"], ["TN", /^paint creek/, "Paint Creek"],
  ["TN", /^buffalo creek/, "Buffalo Creek", "Grainger"], ["TN", /^big soddy creek/, "Big Soddy Creek"], ["TN", /^acorn lake/, "Acorn Lake"], ["TN", /^gatlinburg/, "Gatlinburg's streams"],
  ["TN", /^s\. holston tw|^south holston river/, "South Holston River"], ["TN", /^clinch river/, "Clear Creek (Anderson County)"], ["NC", /./, "All of North Carolina's Delayed Harvest waters"], ["NC", /./, "Hatchery Supported waters"],
  ["GA", /^toccoa river/, "Toccoa River"], ["GA", /^amicalola creek/, "Amicalola Creek"], ["GA", /^smith creek/, "Smith Creek", "White"], ["GA", /chattooga/, "Chattooga River"]];
const SOURCE = { [TN]: "Tennessee trout regulations", [NC]: "North Carolina Wildlife Resources Commission", [GA]: "Georgia trout regulations" };
// The seasons on for those waters ({ name, state, county }) that day, closed ones first, and closings that start within the next month.
export function seasonsFor(waters, day) {
  const names = new Set(BY.filter(([st, re, , co]) => waters.some((w) => w.state === st && re.test(w.name.toLowerCase()) && (!co || !w.county || w.county.includes(co)))).map(([st, , name]) => st + name));
  const soon = new Date(Date.parse(day + "T00:00:00Z") + 30 * 86400e3).toISOString().slice(0, 10);
  const y = Number(day.slice(0, 4)), next = seasons(y + 1); // some end on a Saturday that moves, so give the coming end, not the last one
  return seasons(y).map((s, i) => (day.slice(5) > s.to ? next[i] : s)).filter((s) => names.has(s.state + s.water) && (onDay(s, day) || (s.kind === "closed" && onDay(s, soon)))).sort((a, b) => a.kind.localeCompare(b.kind))
    .map((s) => ({ rule: `${s.kind === "dh" ? "Catch and release, artificial lures only" : "Closed to all fishing"}: ${s.water} (${s.where}), ${say(s.from)} through ${say(s.to)}.`, source: SOURCE[s.url], url: s.url, read_on: SEASONS_READ }));
}

// The list for one day, as text for the planner. Seasons that are off are given too, since people ask about later trips.
export function seasonsText(day) {
  // Some seasons end on a Saturday that moves. Once this year's end has passed, give next year's.
  const y = Number(day.slice(0, 4)), next = seasons(y + 1);
  const all = seasons(y).map((s, i) => (day.slice(5) > s.to ? next[i] : s));
  const on = all.filter((s) => onDay(s, day)), off = all.filter((s) => !onDay(s, day));
  const part = (title, rows) => (rows.length ? [title, ...rows.map(row)] : []);
  return ["## Special trout seasons, worked out for today",
    `From the agencies' pages, read ${SEASONS_READ}: [Tennessee](${TN}), [North Carolina](${NC}), [Georgia](${GA}). This covers Tennessee, North Carolina and Georgia. For a trip on another day, go by the dates, not by today's list.`,
    ...part("Delayed harvest, on today (trout go back, artificial lures only):", on.filter((s) => s.kind === "dh")),
    ...part("Closed to all fishing today:", on.filter((s) => s.kind === "closed")),
    ...part("Not in season today, delayed harvest:", off.filter((s) => s.kind === "dh")),
    ...part("Not closed today, but closed on these dates:", off.filter((s) => s.kind === "closed"))].join("\n");
}

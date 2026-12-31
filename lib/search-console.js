// What people type into Google before they land here, for the admin page, read from Google Search Console. No key is kept
// anywhere: the admin presses a button, Google gives that browser a pass that only reads Search Console and dies within the
// hour (public/admin.js), and it is used here once and dropped. The last reading is saved, so the numbers stay on the page.
//   POST /api/admin { op: "search", pass }   served by lib/admin.js, which has already checked it is the admin asking
import { HttpError } from "./http.js";
import { q } from "./db.js";

const DAYS = 28, ROWS = { query: 25, page: 15, country: 10 };
export const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const API = "https://searchconsole.googleapis.com/webmasters/v3/sites/";
// The domain as Search Console names it, covering every address under it.
const property = () => "sc-domain:" + new URL(process.env.SITE_URL || "https://tvangler.com").hostname.replace(/^www\./, "");

// Google says "usa"; the names in the browser and in Node go by "US".
const A2 = Object.fromEntries("abwAW afgAF agoAO aiaAI alaAX albAL andAD areAE argAR armAM asmAS ataAQ atfTF atgAG ausAU autAT azeAZ bdiBI belBE benBJ besBQ bfaBF bgdBD bgrBG bhrBH bhsBS bihBA blmBL blrBY blzBZ bmuBM bolBO braBR brbBB brnBN btnBT bvtBV bwaBW cafCF canCA cckCC cheCH chlCL chnCN civCI cmrCM codCD cogCG cokCK colCO comKM cpvCV criCR cubCU cuwCW cxrCX cymKY cypCY czeCZ deuDE djiDJ dmaDM dnkDK domDO dzaDZ ecuEC egyEG eriER eshEH espES estEE ethET finFI fjiFJ flkFK fraFR froFO fsmFM gabGA gbrGB geoGE ggyGG ghaGH gibGI ginGN glpGP gmbGM gnbGW gnqGQ grcGR grdGD grlGL gtmGT gufGF gumGU guyGY hkgHK hmdHM hndHN hrvHR htiHT hunHU idnID imnIM indIN iotIO irlIE irnIR irqIQ islIS isrIL itaIT jamJM jeyJE jorJO jpnJP kazKZ kenKE kgzKG khmKH kirKI knaKN korKR kwtKW laoLA lbnLB lbrLR lbyLY lcaLC lieLI lkaLK lsoLS ltuLT luxLU lvaLV macMO mafMF marMA mcoMC mdaMD mdgMG mdvMV mexMX mhlMH mkdMK mliML mltMT mmrMM mneME mngMN mnpMP mozMZ mrtMR msrMS mtqMQ musMU mwiMW mysMY mytYT namNA nclNC nerNE nfkNF ngaNG nicNI niuNU nldNL norNO nplNP nruNR nzlNZ omnOM pakPK panPA pcnPN perPE phlPH plwPW pngPG polPL priPR prkKP prtPT pryPY psePS pyfPF qatQA reuRE rouRO rusRU rwaRW sauSA sdnSD senSN sgpSG sgsGS shnSH sjmSJ slbSB sleSL slvSV smrSM somSO spmPM srbRS ssdSS stpST surSR svkSK svnSI sweSE swzSZ sxmSX sycSC syrSY tcaTC tcdTD tgoTG thaTH tjkTJ tklTK tkmTM tlsTL tonTO ttoTT tunTN turTR tuvTV twnTW tzaTZ ugaUG ukrUA umiUM uryUY usaUS uzbUZ vatVA vctVC venVE vgbVG virVI vnmVN vutVU wlfWF wsmWS yemYE zafZA zmbZM zweZW xkkXK".split(" ").map((s) => [s.slice(0, 3), s.slice(3)]));
const COUNTRY = new Intl.DisplayNames(["en"], { type: "region" });
const countryName = (c) => (A2[c] ? COUNTRY.of(A2[c]) : "Unknown");

// Search Console's days are Pacific.
const pacific = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));

// Where the admin goes when the Google project behind the sign-in button hasn't had this turned on. Its number starts the client ID.
const turnOn = () => "https://console.cloud.google.com/apis/library/searchconsole.googleapis.com?project=" + (/^\d+/.exec(process.env.GOOGLE_CLIENT_ID || "") || [""])[0];

async function ask(pass, body) {
  let res, j;
  try {
    res = await fetch(API + encodeURIComponent(property()) + "/searchAnalytics/query", { method: "POST", headers: { Authorization: "Bearer " + pass, "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(9000) });
    j = await res.json();
  } catch { throw new HttpError(502, "Google didn't answer. Try again in a minute."); }
  if (res.ok) return Array.isArray(j.rows) ? j.rows : [];
  // 401 is kept for "sign in to this site", which the page answers with its own sign-in button.
  if (res.status === 401) throw new HttpError(400, "Google's permission ran out. Press the button again.");
  if (res.status === 403 && /SERVICE_DISABLED|accessNotConfigured/.test(JSON.stringify(j))) throw Object.assign(new HttpError(409, "Search Console has to be turned on once in the site's Google project. Open the link, press Enable, wait a minute and come back."), { link: turnOn() });
  if (res.status === 403) throw new HttpError(400, "That Google account can't see this site in Search Console. Press the button and pick the one that can.");
  if (res.status === 429) throw new HttpError(400, "Google says that's too many requests. Try again in a few minutes.");
  console.error("Search Console said " + res.status);
  throw new HttpError(502, "Google couldn't send the numbers. Try again in a minute.");
}

const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
// Rows with the same name are put together: shown and clicks add up, and the spot is the average over every time shown.
function gather(rows, name) {
  const by = new Map();
  for (const r of rows) {
    const k = name(String((r && r.keys && r.keys[0]) || "")).slice(0, 300), a = by.get(k) || { name: k, shown: 0, clicks: 0, spots: 0 }, shown = Math.round(n(r.impressions));
    if (!k) continue;
    by.set(k, { name: k, shown: a.shown + shown, clicks: a.clicks + Math.round(n(r.clicks)), spots: a.spots + n(r.position) * shown });
  }
  return [...by.values()].map(({ spots, ...a }) => ({ ...a, spot: a.shown ? Math.round(spots / a.shown * 10) / 10 : null })).sort((a, b) => b.clicks - a.clicks || b.shown - a.shown);
}
// A page by its path. Never starting with two slashes, which a link would read as another site.
const path = (u) => { try { return new URL(u).pathname.replace(/^\/+/, "/"); } catch { return ""; } };

// Reads the last four weeks and saves them over the last reading.
export async function readSearch(pass, now = Date.now()) {
  if (!/^[\w.~+/=-]{20,4096}$/.test(pass)) throw new HttpError(400, "Google didn't give permission. Press the button again.");
  const span = { startDate: pacific(now - (DAYS - 1) * 864e5), endDate: pacific(now), dataState: "all" };   // "all": the last two or three days too, which Google may still correct
  const top = (dimension) => ask(pass, { ...span, dimensions: [dimension], rowLimit: ROWS[dimension] });
  const [days, searches, pages, countries] = await Promise.all([ask(pass, { ...span, dimensions: ["date"] }), top("query"), top("page"), top("country")]);
  const [all] = gather(days, () => "all"), last = days.map((r) => String((r.keys || [])[0])).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort().pop() || null;
  const on = new Map(days.map((r) => [String((r.keys || [])[0]), r])), daily = Array.from({ length: DAYS }, (_, i) => { const day = pacific(now - (DAYS - 1 - i) * 864e5), r = on.get(day); return { day, shown: last && day <= last ? Math.round(n(r && r.impressions)) : null, clicks: last && day <= last ? Math.round(n(r && r.clicks)) : null }; });
  const data = { from: span.startDate, last, shown: all ? all.shown : 0, clicks: all ? all.clicks : 0, spot: all ? all.spot : null, days: daily, searches: gather(searches, (s) => s), pages: gather(pages, path), countries: gather(countries, countryName) };
  await q("insert into search_reading (id, data, at) values (1, $1, $2) on conflict (id) do update set data = excluded.data, at = excluded.at", [JSON.stringify(data), now]);
  return { ...data, at: now };
}
export async function lastSearch() {
  const [r] = await q("select data, at from search_reading where id = 1");
  return r ? { ...JSON.parse(r.data), at: Number(r.at) } : null;
}

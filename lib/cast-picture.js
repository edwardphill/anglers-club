// The picture that shows when someone texts a Cast Map link: the river in big letters under the map, with a figure casting on it.
//   GET /cast-map/picture/<river>?c=<which color>   (served by lib/castmap.js)
// It names the river and never the person, so it can be kept for everyone, and a phone or an app that saves it saves no name.
// The words are drawn as outlines (data/cast-picture.json, made by scripts/make_cast_picture.py), since the server has no fonts.
import { readFileSync } from "node:fs";
import { usXY } from "./us-proj.js";

const W = 1200, H = 630, BAND = 226, TOP = H - BAND, PAD = 56;
const file = (name) => JSON.parse(readFileSync(new URL("../data/" + name, import.meta.url), "utf8"));
let art, us;
const A = () => (art = art || file("cast-picture.json"));

// One line of the logo's letters, `cap` pixels tall and no wider than `max`.
function line(text, x, y, cap, fill, max, right = false) {
  const { letters, em } = A(), chars = Array.from(text.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\u2019/g, "'")).map((c) => letters[c] || letters[" "]), gap = em * .03;
  const wide = chars.reduce((n, [w]) => n + w + gap, -gap), k = Math.min(cap / A().cap, max / wide);
  let at = right ? -wide : 0;
  const d = chars.map(([w, path]) => { const g = path ? `<path transform="translate(${at.toFixed(0)} 0)" d="${path}"/>` : ""; at += w + gap; return g; }).join("");
  return `<g fill="${fill}" stroke="none" transform="translate(${x} ${y}) scale(${k.toFixed(5)} ${(-k).toFixed(5)})">${d}</g>`;
}
// The map around a point, in its own units, `wide` of them across, kept inside its edges.
function view(x, y, wide, [l, t, r, b]) {
  const k = W / wide, high = TOP / k, x0 = Math.min(Math.max(x - wide * .42, l), r - wide), y0 = Math.min(Math.max(y - high * .6, t), b - high);
  return { k, x0, y0, at: [(x - x0) * k, (y - y0) * k] };
}
// river: { name, st, lat, lon }, home: on the Tennessee Valley map. figure: the standing figure's SVG in the person's color.
export function pictureSvg({ river, state, home, shape = "", figure }) {
  let v, map;
  if (home) {
    v = view((river.lon + 88) * 81.3101, (37.6 - river.lat) * 100, 175, [-300, -200, 1000, 700]);
    map = A().map;
  } else {
    us = us || file("us-map.json");
    const [x, y] = usXY(river.lon, river.lat); v = view(x, y, 420, [0, -7, 1018, 653]);
    map = `<rect y="-7" width="1018" height="660" fill="#F1F4F4"/>${Object.values(us.states).map((d) => `<path d="${d}" fill="#FFFFFF" stroke="#5E6F64" stroke-width="1"/>`).join("")}<path d="${shape}" fill="#EBB95E" stroke="#5E6F64" stroke-width="1"/><path d="${us.big}" stroke="#3A8FB5" stroke-width="1.2"/>`;
  }
  const S = 2.7, left = v.at[0] > W * .55, body = figure.replace(/^<svg[^>]*>|<\/svg>$/g, ""), color = /stroke="(#\w+)"/.exec(figure)[1];
  const person = (c, more) => `<g fill="none" stroke="${c}" stroke-linecap="round" stroke-linejoin="round"${more}>${body.replaceAll(color, c)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>.m path{stroke-linejoin:round;stroke-linecap:round}.m path:not([fill]){fill:none}</style>
<svg class="m" x="0" y="0" width="${W}" height="${TOP}" viewBox="${v.x0} ${v.y0} ${W / v.k} ${TOP / v.k}">${map}</svg>
<circle cx="${v.at[0]}" cy="${v.at[1]}" r="13" fill="#0F3D2E" stroke="#FFFFFF" stroke-width="5"/>
<g transform="translate(${v.at[0]} ${v.at[1] - 16}) scale(${left ? -S : S} ${S}) translate(-15 -60.5)">${person("#FFFFFF", ' style="filter:url(#halo)"')}${person(color, "")}</g>
<defs><filter id="halo" x="-20%" y="-40%" width="140%" height="180%"><feMorphology operator="dilate" radius="1.4"/></filter></defs>
<rect y="${TOP}" width="${W}" height="${BAND}" fill="#0F3D2E"/>
${line(river.name, PAD, TOP + 126, 84, "#FFFFFF", W - PAD * 2)}
${line("Want to come?", PAD, TOP + 186, 34, "#EBC07A", 600)}${line("TVAngler.com", W - PAD, TOP + 186, 24, "#A9C0B4", 400, true)}
</svg>`;
}
export async function picture(o) {
  const { default: sharp } = await import("sharp");
  return await sharp(Buffer.from(pictureSvg(o))).png({ palette: true, quality: 90 }).toBuffer();
}

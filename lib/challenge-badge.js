// The three-state badge, as SVG: a patch with a trout over three ridges, one for each state, in the site's five colors.
// A state that isn't caught yet is drawn pale, so the same drawing shows progress. Our own drawing, not any agency's.
import { ART } from "./challenge-art.js";

const FILL = { TN: ["#EBC07A", "#0A2A20"], NC: ["#DB7B32", "#0A2A20"], GA: ["#A8321F", "#F8F1DF"] };
const TROUT = "M103 137C118 119 146 106 178 105C187 96 203 92 216 95L211 107C228 110 241 115 251 119L257 112L262 122C270 124 276 124 281 122C289 116 296 108 303 101C301 113 301 124 306 143C297 140 289 137 281 135C272 135 262 138 252 141L244 153L232 146C221 150 208 152 195 153L186 165L174 154C146 155 120 150 103 137Z";
const SPOTS = [[150, 119], [164, 114], [178, 118], [192, 113], [206, 119], [220, 117], [234, 122], [170, 127], [199, 127], [226, 129], [246, 127]];
// have: the states to fill in. first: the gold rim and ribbon for the first to finish.
export function badgeSvg({ have = [], year, first = false, label = "", size = "" }) {
  const id = "cb" + have.join("") + (first ? "1" : "");
  const band = (s) => { const on = have.includes(s), [fill, ink] = on ? FILL[s] : ["#E3E8E1", "#8A998F"]; return `<path d="${ART.ridges[s]}" fill="${fill}"${on ? "" : ' stroke="#C3CFC6" stroke-width="1.5"'}/><path d="${ART.words[s]}" fill="${ink}"/>`; };
  const rim = first ? "#EBC07A" : "#F4E8D0";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 ${first ? 412 : 400}"${size ? ` width="${size}" height="${Math.round(size * (first ? 1.03 : 1))}"` : ""} role="img" aria-label="${label}"><clipPath id="${id}"><circle cx="200" cy="200" r="130"/></clipPath>
<circle cx="200" cy="200" r="198" fill="${rim}"/><circle cx="200" cy="200" r="190.5" fill="none" stroke="#0F3D2E" stroke-opacity=".38" stroke-width="7" stroke-dasharray="2.4 2.6"/><circle cx="200" cy="200" r="183" fill="#0F3D2E"/>
<path d="${ART.top}${first ? "" : ART.year[year] || ""}" fill="${rim}"/><circle cx="200" cy="200" r="134" fill="${rim}"/><g clip-path="url(#${id})"><path d="M60 60h280v280H60z" fill="#FAF8F1"/>${["TN", "NC", "GA"].map(band).join("")}</g>
<g transform="translate(18 14) scale(.91)"><path d="${TROUT}" fill="#1D5C63"/><g fill="#FAF8F1">${SPOTS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.5"/>`).join("")}<circle cx="122" cy="129" r="3.4"/></g><path d="M139 121C145 129 145 139 138 146" fill="none" stroke="#FAF8F1" stroke-width="2"/></g>
${first ? `<path d="M76 356h248l14 26-14 26H76l-14-26z" fill="#A8321F" stroke="#EBC07A" stroke-width="3" transform="translate(0 -5)"/><path d="${ART.first[year] || ""}" fill="#F8F1DF"/>` : ""}</svg>`;
}

// Where a longitude and latitude land on the US Cast Map, in the map's own units (data/us-map.json): Albers equal-area, with Alaska
// (drawn small) and Hawaii moved in under the Southwest. The same as xy() in scripts/make_us_map.py. npm run build copies it into public/us-map.js.
const US_FRAMES = { "": [29.5, 45.5, 37.5, -96, 1385, 520, 335], AK: [55, 65, 62, -153, 400, 128, 585], HI: [19, 22, 20.6, -157.4, 1385, 305, 605] };
export function usXY(lon, lat) {
  const [p1, p2, p0, l0, k, X, Y] = US_FRAMES[lat > 50 ? "AK" : lon < -150 ? "HI" : ""], rad = Math.PI / 180, sin = (d) => Math.sin(d * rad);
  const n = (sin(p1) + sin(p2)) / 2, c = Math.cos(p1 * rad) ** 2 + 2 * n * sin(p1), r = (p) => Math.sqrt(c - 2 * n * sin(p)) / n, t = n * ((lon - l0 + 540) % 360 - 180) * rad;
  return [X + k * r(lat) * Math.sin(t), Y - k * (r(p0) - r(lat) * Math.cos(t))];
}

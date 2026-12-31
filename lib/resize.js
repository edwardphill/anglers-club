// People's photos are kept up to 1200 pixels wide, several times what a phone shows in a list. ?w=400, 640 or 960 on a photo's
// address gives a smaller copy, which the CDN keeps for as long as it keeps the photo itself. If one can't be made, the photo
// goes out as it is.
export const WIDTHS = [400, 640, 960];
export async function sendPhoto(req, res, b64) {
  const buf = Buffer.from(b64, "base64"), w = Number(req.query && req.query.w);
  let out = buf, type = "image/jpeg";
  if (WIDTHS.includes(w)) {
    try {
      const { default: sharp } = await import("sharp");
      const small = await sharp(buf).resize({ width: w, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
      if (small.length < buf.length) { out = small; type = "image/webp"; }
    } catch (e) { console.error(e); }
  }
  res.statusCode = 200;
  res.setHeader("Content-Type", type);
  res.end(out);
}

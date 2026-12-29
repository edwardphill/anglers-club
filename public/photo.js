// Photos chosen in a browser, for the forum and the Master Angler tracker (window.FlyPhoto).
//   shrink(file, max)   a data URL: redrawn on a canvas, which turns it upright, shrinks it and leaves the location behind
//   takenOn(file)       the day it was taken, from the camera's own note in the file (EXIF), or ""
(function () {
  "use strict";
  function shrink(file, max) {
    return new Promise(function (ok, no) {
      var i = new Image(), u = URL.createObjectURL(file);
      i.onerror = function () { URL.revokeObjectURL(u); no(new Error("This browser can't open that photo. Try a JPEG, or add it from your phone.")); };
      i.onload = function () {
        var k = Math.min(1, 1200 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas"), url;
        c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
        c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        [0.82, 0.7, 0.55, 0.4].some(function (q) { url = c.toDataURL("image/jpeg", q); return url.length < (max || 1300000); });
        ok(url);
      };
      i.src = u;
    });
  }
  function takenOn(file) {
    return file.slice(0, 262144).arrayBuffer().then(function (buf) {
      var v = new DataView(buf), p = 2;
      if (v.getUint16(0) !== 0xffd8) return "";
      while (v.getUint16(p) !== 0xffe1 || v.getUint32(p + 4) !== 0x45786966) { if (v.getUint8(p) !== 0xff) return ""; p += 2 + v.getUint16(p + 2); }
      var t = p + 10, le = v.getUint16(t) === 0x4949, u16 = function (o) { return v.getUint16(o, le); }, u32 = function (o) { return v.getUint32(o, le); };
      function find(dir, tag) { for (var n = u16(dir), i = 0; i < n; i++) if (u16(dir + 2 + i * 12) === tag) return u32(dir + 10 + i * 12); return 0; }
      var sub = find(t + u32(t + 4), 0x8769), at = sub && find(t + sub, 0x9003); if (!at) return "";
      var s = ""; for (var k = 0; k < 10; k++) s += String.fromCharCode(v.getUint8(t + at + k));
      var d = new Date(), now = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
      s = s.replace(/:/g, "-"); return /^(19|20)\d\d-\d\d-\d\d$/.test(s) && s <= now ? s : "";
    }).catch(function () { return ""; });
  }
  window.FlyPhoto = { shrink: shrink, takenOn: takenOn };
})();

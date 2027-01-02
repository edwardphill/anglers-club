// A trout rises beside the title on the home page: a mayfly lands on the green, a brown trout sips it and rolls back under, and
// the rings spread until the green is plain again. It plays once each time the page is opened, and again when the green is tapped.
// It is only decoration: nothing is drawn for people who ask for less motion, or where the title leaves no room for it.
// The canvas is in HERO (lib/brand.js) and its place is in src/club.html (".hero-fish").
(function () {
  "use strict";
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const mix = (a, b, p) => a + (b - a) * p, S = Math.sin, rnd = (i) => { const x = S(i * 127.1 + 3.7) * 43758.5; return x - Math.floor(x); };
  const smooth = (p) => { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); };

  // ---- The brown trout, 200 long, nose at 0, back up, facing left: smooth curves through points, bent along a spine.
  const spline=(P,closed,n=6)=>{const o=[],L=P.length,g=i=>closed?P[(i+L)%L]:P[Math.max(0,Math.min(L-1,i))];for(let i=0;i<(closed?L:L-1);i++){const a=g(i-1),b=g(i),c=g(i+1),d=g(i+2);for(let k=0;k<n;k++){const u=k/n,u2=u*u,u3=u2*u;o.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*u+(2*a[j]-5*b[j]+4*c[j]-d[j])*u2+(3*b[j]-a[j]-3*c[j]+d[j])*u3)))}}if(!closed)o.push(P[L-1]);return o};
  const TOP=[[0,1],[4,-5],[13,-11],[27,-17.5],[45,-23],[66,-26.5],[86,-27],[108,-24],[130,-18.5],[150,-13],[166,-10],[180,-11]],BOT=[[180,11],[166,10],[150,12],[132,16],[112,20.5],[90,23.5],[68,23.5],[48,20.5],[32,16],[18,10.5],[7,6.5],[1,4]];
  const body=spline([...TOP,...BOT],true),line=(f,a=0,b=180,s=6)=>{const o=[];for(let x=a;x<=b;x+=s)o.push([x,f(x)]);return o};
  const at=(P,x)=>{for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i];if((x-a[0])*(x-b[0])<=0)return mix(a[1],b[1],(x-a[0])/((b[0]-a[0])||1))}return P[P.length-1][1]};
  const up=x=>at(TOP,x),dn=x=>at([...BOT].reverse(),x);
  // Flat bands of color from the back down, like the ridge.
  const zone=(p,q)=>[...line(x=>mix(up(x),dn(x),p)-.3,2,180),...line(x=>mix(up(x),dn(x),q)+.3,2,180).reverse()];
  const Z=[['#4B3A17',0,.2],['#7A5A1E',.2,.4],['#A97A2A',.4,.62],['#D59F43',.62,.8],['#F1D293',.8,1]];
  const fin=(P,n=5)=>spline(P,true,n);
  const F={tail:fin([[176,-10],[188,-15],[202,-25],[207,-25.5],[204.5,-12],[203,0],[204.5,12],[206.5,26],[201,25],[187,15],[176,10]]),
  dors:fin([[78,-26],[82,-38],[87,-46],[92,-46.5],[99,-38],[108,-31],[112,-23]]),adip:fin([[142,-14.5],[146,-20],[152,-23],[155,-21],[152,-16],[150,-12]]),
  pect:fin([[43,15],[52,19],[66,29],[72,35],[66,37],[53,31],[43,22]]),pelv:fin([[98,21],[106,24],[117,33],[119,37],[112,37],[102,30],[96,23]]),anal:fin([[131,15],[137,20],[146,29],[149,33],[143,32],[134,25],[128,17]])};
  // Spots: black with a pale ring over the back and side, red with a pale ring along the middle.
  const spots=[];for(let i=0,k=0;k<46&&i<900;i++){const x=34+rnd(i)*142,v=.07+rnd(i+500)**1.25*.56,y=mix(up(x),dn(x),v);if(spots.every(s=>Math.hypot(s[0]-x,(s[1]-y)*1.15)>8.2)){spots.push([x,y,1.5+rnd(i+90)*1.25,v>.4&&rnd(i+7)>.45]);k++}}
  const head=[[13,-5,1],[21,-10,1.2],[27,-5,1.1],[30,-12,1.3],[33,-1,1.3],[34,-15,1.1]];
  // curve bends it along its length, wag swings the tail, and lo draws fewer, bigger spots for a small fish.
  function trout(c,x,y,s,ang,curve,wag,lo){
  // The spine: how far each part has turned, added up from the middle.
  const A=[],step=5,N=44,mid=18,th=i=>{const u=(i*step-90)/100;return curve*u+wag*Math.max(0,(i*step-60)/140)**1.6};let px=0,py=0;A[mid]=[0,0];
  for(let i=mid;i<N;i++){const a=th(i+.5);px+=Math.cos(a)*step;py+=S(a)*step;A[i+1]=[px,py]}px=py=0;for(let i=mid;i>0;i--){const a=th(i-.5);px-=Math.cos(a)*step;py-=S(a)*step;A[i-1]=[px,py]}
  const m=([X,Y])=>{const i=Math.max(0,Math.min(N-1,X/step|0)),u=X/step-i,a=th(X/step);return [mix(A[i][0],A[i+1][0],u)-S(a)*Y,mix(A[i][1],A[i+1][1],u)+Math.cos(a)*Y]};
  const path=P=>{c.beginPath();P.forEach((p,i)=>{const q=m(p);i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1])});c.closePath()},fill=(P,f)=>{path(P);c.fillStyle=f;c.fill()},open=(P,st,w)=>{c.beginPath();P.forEach((p,i)=>{const q=m(p);i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1])});c.strokeStyle=st;c.lineWidth=w;c.stroke()},dot=(X,Y,r,f)=>{const q=m([X,Y]);c.beginPath();c.arc(q[0],q[1],r,0,7);c.fillStyle=f;c.fill()};
  c.save();c.translate(x,y);c.rotate(ang);c.scale(s,s);c.lineCap=c.lineJoin='round';
  fill(F.tail,'#9A6420');[-16,-8,0,8,16].forEach(v=>open([[180,v*.5],[200,v*1.15]],'#6F4716',1.1));open([[204,-24],[203,-12],[201.5,0],[203,12],[203.5,24]],'#D98B3A',1.6);
  fill(F.dors,'#8A6422');[[84,-27,88,-43],[91,-27,95,-41],[98,-26,102,-35]].forEach(a=>open([[a[0],a[1]],[a[2],a[3]]],'#5E4315',1));[[86,-33],[92,-36],[97,-31],[90,-30],[103,-30]].forEach(p=>dot(p[0],p[1],1.3,'#20170A'));
  fill(F.adip,'#C8431F');fill(F.pelv,'#D98B3A');open([[97,22],[103,30],[113,37]],'#FBF3DC',1.8);fill(F.anal,'#D98B3A');open([[129,17],[135,25],[144,32]],'#FBF3DC',1.8);
  path(body);c.save();c.clip();Z.forEach(z=>fill(zone(z[1]-(z[1]?0:.1),z[2]+(z[2]==1?.1:0)),z[0]));
  if(!lo)spots.forEach(p=>{dot(p[0],p[1],p[2]+(p[3]?1.7:1.2),p[3]?'#F6E3B4':'#C79A48');dot(p[0],p[1],p[2],p[3]?'#C22F1B':'#1B140A')});else spots.filter((p,i)=>i%2==0).forEach(p=>{dot(p[0],p[1],p[2]+2,p[3]?'#F6E3B4':'#C79A48');dot(p[0],p[1],p[2]+.7,p[3]?'#C22F1B':'#1B140A')});
  // Head: cheek, gill cover, jaw.
  fill(spline([[0,-1],[12,-5],[26,-8],[38,-7],[44,2],[41,14],[30,19],[10,14],[0,7]],true),'#B98631');fill(spline([[0,4],[14,6],[28,10],[36,18],[20,20],[2,12]],true),'#EFCB84');
  c.restore();open(spline([[39,-14],[45,-5],[46,5],[42,15],[36,19]]),'#4B3212',2);open(spline([[31,-8],[34,0],[32,9]]),'#7C5719',1.2);
  open(spline([[1,3.5],[9,4.5],[18,7],[24,11]]),'#3A270D',1.7);head.forEach(p=>dot(p[0],p[1],p[2],'#1B140A'));
  dot(16,-4.5,3.9,'#F3C85A');dot(16,-4.5,2.3,'#0C0A06');dot(15.2,-5.3,.8,'#fff');
  fill(F.pect,'#DB8F3C');open([[48,20],[58,28],[66,34]],'#A8671F',1);
  c.restore();c.globalAlpha=1}

  // ---- The rise, in seconds: the fly is down, the trout takes it, and everything is still again.
  const LAND = 2.7, SIP = 4.5, END = 10.5, CURVE = .9;
  // The trout rolls around a circle that just clears the water, bent to fit it. R and c (how far down the middle is) are for a trout drawn at size 1.
  const R = 100 / CURVE, DEEP = R - 13, MOUTH = R * S(.27);   // MOUTH: from the top of the roll to where it takes the fly
  const rings = [   // when, how far left of the fly, how bright, how fast, how long it lasts, how broad
    [LAND, -12, .34, 15, 1.7, .6], [SIP, 0, .8, 30, 4.2, 1.25], [SIP + .3, 0, .6, 27, 4, 1], [SIP + .68, 0, .4, 24, 3.8, .8], [SIP + 1.42, 69, .42, 20, 3, .8]];
  const under = document.createElement("canvas");

  // One moment: x, y is where the fly is taken, s the size of the trout, z the screen's pixels for each of ours.
  function moment(c, t, x, y, s, z) {
    const k = s / .42;
    // Seen from the bank a ring is a flat ellipse, its line broad at the sides and fine at the front and back. The far half goes behind the trout.
    const half = (front) => {
      for (const [at, left, bright, speed, life, broad] of rings) {
        const u = t - at, p = u / life;
        if (u <= 0 || p >= 1) continue;
        const r = (3 + speed * u * (1 - .22 * p) * 1.25) * k, w = 1.5 * broad * (1 - p * .45) * k, a = bright * Math.min(1, u * 7) * Math.pow(1 - p, 1.5), from = front ? 0 : Math.PI;
        for (const [off, color, alpha] of [[-w * 1.5, "#06231A", a * .8], [0, "#DDEBE2", a]]) {
          const g = Math.max(.5, r + off);
          c.globalAlpha = alpha; c.fillStyle = color; c.beginPath();
          c.ellipse(x - left * s, y, g + w / 2, g * .27 + w * .28, 0, from, from + Math.PI);
          c.ellipse(x - left * s, y, Math.max(.1, g - w / 2), Math.max(.1, g * .27 - w * .28), 0, from + Math.PI, from, true); c.fill();
        }
      }
      c.globalAlpha = 1;
    };
    half(false);
    const u = t - SIP;
    if (u > -.95 && u < 2.1) {
      // Up to the fly, slowing as it gets there; then over and down.
      const turn = u < 0 ? -1.95 + .87 * (1 - Math.pow(1 - (1 + u / .95), 1.6)) : -1.08 + 3 * smooth(u / 2.1);
      const g = under.getContext("2d"), w = 300 * s, h = 200 * s;
      under.width = Math.ceil(w * z); under.height = Math.ceil(h * z); g.scale(z, z);
      trout(g, w / 2 - R * s * S(turn), h / 2 + (DEEP - R * Math.cos(turn)) * s, s, -turn, CURVE, S(t * 7) * .1, s < .34);
      // Plain to see above the water; below it, the trout fades into the green.
      const m = g.createLinearGradient(0, 0, 0, h);
      for (const [at, a] of [[0, 1], [.509, 1], [.521, .34], [.715, .07], [.835, 0]]) m.addColorStop(at, `rgba(0,0,0,${a})`);
      g.globalCompositeOperation = "destination-in"; g.fillStyle = m; g.fillRect(0, 0, w, h);
      c.globalAlpha = Math.min(1, (u + .95) * 2.6, (2.1 - u) * 3); c.drawImage(under, x - MOUTH * s - w / 2, y - h / 2, w, h); c.globalAlpha = 1;
    }
    half(true);
    if (u < .03) mayfly(c, t, x, y, k);
  }
  function mayfly(c, t, x, y, k) {
    const p = Math.min(1, t / LAND), q = 1 - Math.pow(1 - p, 2.2), a = Math.min(1, t * 1.6), w = p < 1 ? .25 + .75 * Math.abs(S(t * 20)) : 1;   // w: how far up the wings are
    const fx = x + 5 * k * (1 - Math.max(0, t - LAND) / (SIP - LAND)) + (1 - q) * 64 * k + S(t * 2.6) * 6 * k * (1 - q), fy = y - (1 - q) * y * .62 - S(t * 3.7) * 3 * k * (1 - q);
    if (p > .8) { c.globalAlpha = .25 * (p - .8) * 5; c.fillStyle = "#F3EEDB"; c.beginPath(); c.ellipse(fx, fy + 3.4 * k, 3.4 * k, k, 0, 0, 7); c.fill(); }   // its reflection
    c.save(); c.translate(fx, fy - k); c.scale(-k * .95, k * .95); c.globalAlpha = a; c.fillStyle = "#F3EEDB";
    c.beginPath(); c.moveTo(-1.5, -.5); c.quadraticCurveTo(-5.5, -5 - 5 * w, -1.2, -5 - 6 * w); c.quadraticCurveTo(2.6, -6, 1.6, -.5); c.fill();
    c.globalAlpha = a * .7; c.beginPath(); c.moveTo(1, -.5); c.quadraticCurveTo(.6, -4 - 4 * w, 4, -3 - 4.5 * w); c.quadraticCurveTo(5, -3, 2.6, -.5); c.fill();
    c.globalAlpha = a; c.strokeStyle = "#EBC07A"; c.lineCap = "round"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-3.4, -.4); c.quadraticCurveTo(0, .9, 4, -.8); c.stroke();
    c.lineWidth = .6; c.beginPath(); c.moveTo(4, -.8); c.lineTo(9, -4.6); c.moveTo(4, -.8); c.lineTo(9.4, -2.8); c.stroke(); c.restore();
  }

  // ---- Where it goes: in the middle of what the words leave free, as big as that allows. Null where there is no room.
  function place(box) {
    const b = box.getBoundingClientRect(), phone = b.width < 640, h2 = box.querySelector("h2");
    if (!b.width || !h2) return null;
    const title = h2.getBoundingClientRect(), y = phone ? title.bottom - b.top - title.height * .27 : b.height * .66;
    let words = 0;
    for (const el of box.querySelectorAll("h2,a,p")) {
      const r = document.createRange(); r.selectNodeContents(el);
      for (const l of r.getClientRects()) if (l.bottom > b.top + y - (phone ? 20 : 60) && l.top < b.top + y + (phone ? 6 : 30)) words = Math.max(words, l.right - b.left);
    }
    const free = b.width + 18 - words, s = Math.min(phone ? .31 : .5, (free - 24) / 330);
    return s < .22 ? null : { x: words + free / 2 + 24 * s, y, s };
  }

  let canvas = null, spot = null, t = -.8, last = 0, going = false;
  const find = () => { const c = document.querySelector("#v-home .hero-fish"); return c && c.offsetWidth ? c : null; };
  function fit() {
    const box = canvas.parentNode, z = Math.min(3, devicePixelRatio || 1);
    spot = place(box); canvas.width = Math.round(canvas.offsetWidth * z); canvas.height = Math.round(canvas.offsetHeight * z);
    canvas.getContext("2d").setTransform(z, 0, 0, z, 0, 0);
  }
  function frame(now) {
    // The app draws the home page again when its news comes in, and then the canvas is a new one.
    const c = find(), dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!c || t > END) { going = false; if (c && c === canvas) canvas.getContext("2d").clearRect(0, 0, c.offsetWidth, c.offsetHeight); return; }
    if (c !== canvas) { canvas = c; fit(); }
    const b = c.getBoundingClientRect();
    if (b.top > -b.height * .4 && b.bottom < innerHeight + b.height * .4) t += dt;   // it waits until it can be seen
    const g = c.getContext("2d"); g.clearRect(0, 0, c.offsetWidth, c.offsetHeight);
    if (spot && t > 0) moment(g, t, spot.x, spot.y, spot.s, Math.min(3, devicePixelRatio || 1));
    requestAnimationFrame(frame);
  }
  const start = () => { if (!going && find()) { going = true; last = performance.now(); requestAnimationFrame(frame); } };
  // Every page of the app shares this file, so it waits for the home page to be there.
  const home = document.getElementById("v-home");
  if (!home) return;
  new MutationObserver(() => { if (t < 0) start(); }).observe(home, { childList: true, attributes: true, attributeFilter: ["hidden"] });
  addEventListener("resize", () => { if (canvas && canvas.isConnected) fit(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (canvas && canvas.isConnected) fit(); start(); });
  home.addEventListener("click", (e) => { if (e.target.closest(".hero") && !e.target.closest("a") && !going && !String(getSelection())) { t = 0; start(); } });
})();

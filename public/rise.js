// Trout rising in the open green beside a page's title: a fly lands, a trout sips it and rolls back under, and the rings spread until
// the green is plain again. One comes up every ten seconds while the green can be seen, and straight away when the green is tapped.
// A brook trout, the native one, is always first on the home page; after that brook, brown, rainbow and cutthroat take turns. The fly is
// a mayfly or a caddis, and now and then the trout misses it. When a big known hatch is on (HATCHES), every other fly is that insect, and
// once the trout has gone down the insect and its river show where it was, as a link to the Fly Picker set to that river.
// It is only decoration: nothing is drawn for people who ask for less motion, or where the words leave no room for it. It finds the
// green by its color, so a page needs nothing but this script (lib/pages.js and src/club.html load it).
(function () {
  "use strict";
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const mix = (a, b, p) => a + (b - a) * p, S = Math.sin, rnd = (i) => { const x = S(i * 127.1 + 3.7) * 43758.5; return x - Math.floor(x); };
  const smooth = (p) => { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); };

  // ---- The brown trout, 200 long, nose at 0, back up, facing left: smooth curves through points, bent along a spine.
  const spline=(P,closed,n=6)=>{const o=[],L=P.length,g=i=>closed?P[(i+L)%L]:P[Math.max(0,Math.min(L-1,i))];for(let i=0;i<(closed?L:L-1);i++){const a=g(i-1),b=g(i),c=g(i+1),d=g(i+2);for(let k=0;k<n;k++){const u=k/n,u2=u*u,u3=u2*u;o.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*u+(2*a[j]-5*b[j]+4*c[j]-d[j])*u2+(3*b[j]-a[j]-3*c[j]+d[j])*u3)))}}if(!closed)o.push(P[L-1]);return o};
  const TOP=[[0,.5],[4,-4],[13,-9.5],[27,-16.5],[45,-23],[66,-26.5],[86,-27],[108,-24],[130,-18.5],[150,-13],[166,-10],[180,-11]],BOT=[[180,11],[166,10],[150,12],[132,16],[112,20.5],[90,23.5],[68,23.5],[48,20.5],[36,17.5],[29,12],[22,7.2],[10,4.2],[1,2.4]];
  const body=spline([...TOP,...BOT],true),line=(f,a=0,b=180,s=6)=>{const o=[];for(let x=a;x<=b;x+=s)o.push([x,f(x)]);return o};
  const at=(P,x)=>{for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i];if((x-a[0])*(x-b[0])<=0)return mix(a[1],b[1],(x-a[0])/((b[0]-a[0])||1))}return P[P.length-1][1]};
  const up=x=>at(TOP,x),dn=x=>at([...BOT].reverse(),x);
  // Flat bands of color from the back down, like the ridge.
  const zone=(p,q)=>[...line(x=>mix(up(x),dn(x),p)-.3,2,180),...line(x=>mix(up(x),dn(x),q)+.3,2,180).reverse()];
  // What tells the four apart. bands: colors from the back to the belly and where each ends. spot: [inside, ring around it], red: the same for the red ones.
  // most: where the spots crowd (0 the head, 1 the tail). edge: the front of the lower fins.
  const KIND={
    brown:{bands:[['#4B3A17',.2],['#7A5A1E',.4],['#A97A2A',.62],['#D59F43',.8],['#F1D293',1]],spot:['#1B140A','#C79A48'],red:['#C22F1B','#F6E3B4'],most:.5,n:46,
      tail:'#9A6420',rays:'#6F4716',rim:'#D98B3A',dors:'#8A6422',adip:'#C8431F',low:'#D98B3A',edge:'#FBF3DC',cheek:'#B98631',jaw:'#EFCB84',gill:'#4B3212',eye:'#F3C85A'},
    // The native: pale squiggles on its back, red spots ringed in blue, an orange belly, and white edges on its fins.
    brook:{bands:[['#4A5A2C',.2],['#5E6E37',.42],['#7C7F42',.6],['#C98236',.78],['#EE7A2C',1]],spot:['#E4D68C',null],red:['#D5341F','#9CC3D2'],most:.5,n:40,worms:'#C9C98A',
      tail:'#8A6A32',rays:'#4D4A22',rim:'#E0782F',dors:'#6E7338',adip:'#8A7A3A',low:'#E4582A',edge:'#FFFFFF',line:'#1B140A',cheek:'#6F7539',jaw:'#F0B765',gill:'#2F3A1B',eye:'#F3C85A'},
    // Silver, with the pink stripe and small black spots all the way onto the tail.
    rainbow:{bands:[['#4F6444',.2],['#7E9673',.36],['#D9647A',.57],['#C9D6D0',.8],['#F4F6F0',1]],spot:['#1A2117',null],most:.6,n:64,small:1,tailSpots:1,
      tail:'#83946F',rays:'#56673F',rim:'#A9B592',dors:'#74876A',adip:'#5F7351',low:'#D8A893',edge:'#FFFFFF',cheek:'#CF6478',jaw:'#E6ECE5',gill:'#4A5A45',eye:'#E9D9A0'},
    // Gold, its spots crowded toward the tail, and the red slash under its jaw.
    cutthroat:{bands:[['#7A6528',.2],['#AD8B3A',.42],['#D9AC4C',.64],['#EDC66F',.82],['#F7E2AC',1]],spot:['#17120A',null],most:.95,n:38,tailSpots:1,slash:'#E2321A',
      tail:'#B07A30',rays:'#7A5220',rim:'#D9913F',dors:'#A07C36',adip:'#96722E',low:'#E2703A',edge:'#F7C79A',cheek:'#CF7B42',jaw:'#F2D08A',gill:'#5A3D17',eye:'#F3C85A'}};
  const fin=(P,n=5)=>spline(P,true,n);
  const F={tail:fin([[176,-10],[188,-15],[202,-25],[207,-25.5],[204.5,-12],[203,0],[204.5,12],[206.5,26],[201,25],[187,15],[176,10]]),
  dors:fin([[78,-26],[82,-38],[87,-46],[92,-46.5],[99,-38],[108,-31],[112,-23]]),adip:fin([[142,-14.5],[146,-20],[152,-23],[155,-21],[152,-16],[150,-12]]),
  pect:fin([[43,15],[52,19],[66,29],[72,35],[66,37],[53,31],[43,22]]),pelv:fin([[98,21],[106,24],[117,33],[119,37],[112,37],[102,30],[96,23]]),anal:fin([[131,15],[137,20],[146,29],[149,33],[143,32],[134,25],[128,17]])};
  for(const name in KIND){
    const K=KIND[name],far=K.small?6.6:8.2;K.spots=[];
    for(let i=0;K.spots.length<K.n&&i<1400;i++){
      const x=50+rnd(i)*126,v=.07+rnd(i+500)**1.25*.56,y=mix(up(x),dn(x),v);
      if(K.most>.5&&rnd(i+300)>.12+K.most*((x-50)/126)**1.3+(.9-K.most)*.7||K.worms&&v<.26)continue;
      if(K.spots.every(p=>Math.hypot(p[0]-x,(p[1]-y)*1.15)>far))K.spots.push([x,y,(K.small?.9:1.5)+rnd(i+90)*(K.small?.8:1.25),!!K.red&&v>.4&&rnd(i+7)>.45]);
    }
  }
  // The lower jaw, as long as the snout and hinged behind the eye, so the mouth runs back from the tip of the nose and can open for the fly.
  const JAW=spline([[1.2,2.6],[.4,4.6],[4,8.4],[14,13],[26,17],[37,19],[33,12],[24,7.4],[11,4.2]],true),HINGE=[28,9.5];
  const head=[[13,-5,1],[21,-10,1.2],[27,-5,1.1],[30,-12,1.3],[33,-1,1.3],[34,-15,1.1]];
  const SLIM=.78;   // how deep the body is, next to the drawing above
  // curve bends it along its length, wag swings the tail, and lo draws fewer, bigger spots for a small fish.
  function trout(c,K,x,y,s,ang,curve,wag,lo,gape=0){
  // The spine: how far each part has turned, added up from the middle.
  const A=[],step=5,N=44,mid=18,th=i=>{const u=(i*step-90)/100;return curve*u+wag*Math.max(0,(i*step-60)/140)**1.6};let px=0,py=0;A[mid]=[0,0];
  for(let i=mid;i<N;i++){const a=th(i+.5);px+=Math.cos(a)*step;py+=S(a)*step;A[i+1]=[px,py]}px=py=0;for(let i=mid;i>0;i--){const a=th(i-.5);px-=Math.cos(a)*step;py-=S(a)*step;A[i-1]=[px,py]}
  const m=([X,Y])=>{Y*=SLIM;const i=Math.max(0,Math.min(N-1,X/step|0)),u=X/step-i,a=th(X/step);return [mix(A[i][0],A[i+1][0],u)-S(a)*Y,mix(A[i][1],A[i+1][1],u)+Math.cos(a)*Y]};
  const path=P=>{c.beginPath();P.forEach((p,i)=>{const q=m(p);i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1])});c.closePath()},fill=(P,f)=>{path(P);c.fillStyle=f;c.fill()},open=(P,st,w)=>{c.beginPath();P.forEach((p,i)=>{const q=m(p);i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1])});c.strokeStyle=st;c.lineWidth=w;c.stroke()},dot=(X,Y,r,f)=>{const q=m([X,Y]);c.beginPath();c.arc(q[0],q[1],r,0,7);c.fillStyle=f;c.fill()};
  c.save();c.translate(x,y);c.rotate(ang);c.scale(s,s);c.lineCap=c.lineJoin='round';
  fill(F.tail,K.tail);[-16,-8,0,8,16].forEach(v=>open([[180,v*.5],[200,v*1.15]],K.rays,1.1));open([[204,-24],[203,-12],[201.5,0],[203,12],[203.5,24]],K.rim,1.6);
  if(K.tailSpots)[[186,-9],[193,-16],[192,-4],[199,-10],[187,5],[195,9],[200,17]].forEach(p=>dot(p[0],p[1],lo?1.9:1.3,K.spot[0]));
  fill(F.dors,K.dors);[[84,-27,88,-43],[91,-27,95,-41],[98,-26,102,-35]].forEach(a=>open([[a[0],a[1]],[a[2],a[3]]],K.rays,1));[[86,-33],[92,-36],[97,-31],[90,-30],[103,-30]].forEach(p=>dot(p[0],p[1],1.3,K.worms||'#20170A'));
  fill(F.adip,K.adip);
  // The lower fins: a pale front edge, and on a brook trout a black line behind it.
  [[F.pelv,[[97,22],[103,30],[113,37]]],[F.anal,[[129,17],[135,25],[144,32]]]].forEach(([f,e])=>{fill(f,K.low);if(K.line)open(e.map(p=>[p[0]+2.2,p[1]-.6]),K.line,1.4);open(e,K.edge,K.line?2.3:1.8)});
  const drop=P=>P.map(([X,Y])=>{const a=-gape*Math.max(0,Math.min(1,(HINGE[0]+4-X)/10)),u=X-HINGE[0],v=Y-HINGE[1];return [HINGE[0]+u*Math.cos(a)-v*S(a),HINGE[1]+u*S(a)+v*Math.cos(a)]});
  if(gape>.02){const far=drop([[9,5]])[0];fill([...spline([[7,2],[14,(far[1]+4)/2],far],false),...drop([[22,8.5]]),[28,11],[26,5]],'#8E4A40')};
  fill(drop(JAW),K.jaw);if(K.slash)open(drop(spline([[9,9.5],[18,12.5],[28,15.5],[35,17]])),K.slash,lo?4.6:3.2);
  path(body);c.save();c.clip();K.bands.forEach((b,i)=>{const from=i?K.bands[i-1][1]:-.1;fill(zone(from,b[1]+(i==4?.1:0)),b[0])});
  if(K.worms)for(let i=0;i<(lo?9:16);i++){const X=36+i*(lo?15:8.6),Y=mix(up(X),dn(X),.1+rnd(i+20)*.13);open(spline([[X-3.4,Y+1],[X-1,Y-1.6],[X+1.4,Y+1.2],[X+4,Y-.8]],false,3),K.worms,lo?2:1.3)}
  K.spots.forEach((p,i)=>{if(lo&&i%2)return;const [ink,ring]=p[3]?K.red:K.spot,more=lo?.7:0;if(ring)dot(p[0],p[1],p[2]+(p[3]?1.7:1.2)+more*.6,ring);dot(p[0],p[1],p[2]+more,ink)});
  // Head: cheek, gill cover, jaw.
  fill(spline([[0,-1],[12,-5],[26,-8],[38,-7],[44,2],[41,14],[30,19],[10,14],[0,7]],true),K.cheek);
  c.restore();open(spline([[39,-14],[45,-5],[46,5],[42,15],[36,19]]),K.gill,2);open(spline([[31,-8],[34,0],[32,9]]),K.gill,1);
  open(spline([[.6,2.5],[10,4],[20,6.6],[26.5,10.2]]),'#3A270D',1.5);head.forEach(p=>dot(p[0],p[1],p[2],K.worms||'#1B140A'));
  dot(16,-4.5,3.9,K.eye);dot(16,-4.5,2.3,'#0C0A06');dot(15.2,-5.3,.8,'#fff');
  fill(F.pect,K.low);open([[48,20],[58,28],[66,34]],K.line?K.edge:K.rays,K.line?1.8:1);
  c.restore();c.globalAlpha=1}

  // ---- The flies. look: the insect's shape, wings, body and size. The mayflies with months are the ones hatching around here then.
  const FLIES = {
    mayfly: ["mayfly", "#F3EEDB", "#EBC07A", 1], caddis: ["caddis", "#D9B37A", "#7F8F4E", 1],
    olive: ["mayfly", "#CBD6D8", "#9CAF55", .9, [1, 2, 3, 10, 11, 12]], hendrickson: ["mayfly", "#B9C2C6", "#C58B6A", 1.05, [3, 4]], marchbrown: ["mayfly", "#D8BE93", "#B9854A", 1.15, [4]],
    sulphur: ["mayfly", "#FAEFC0", "#F5A93A", 1, [4, 5, 6]], drake: ["mayfly", "#A9B2B8", "#A5523A", 1.2, [5, 6, 7, 8, 9]], gordon: ["mayfly", "#B4BFC6", "#D6BE85", 1.1],
    grannom: ["caddis", "#A08A6A", "#6F8A3F", 1.05], sally: ["sally", "#F2E36F", "#E8C93C", 1] };
  // The big known hatches, and only those: [river, its name here, first and last day (month.day), the insect's look, its name here, its name in the source].
  // Each is our reading of a dated or sourced note the Fly Picker already holds for that river (hatch_notes in data/flypicker.json); tests/hatches.test.mjs
  // fails if the note isn't there. Leave a gap in the year empty rather than stretch one to fill it.
  const HATCHES = [
    ["south_holston", "South Holston", 11.20, 2.28, "olive", "Blue-winged olives", "blue-winged olive"],
    ["little_river", "Little River", 2.15, 4.05, "gordon", "Quill gordons", "quill gordon"],
    ["watauga", "Watauga", 4.01, 4.30, "grannom", "Grannom caddis", "grannom"],
    ["holston", "Holston", 4.10, 5.15, "caddis", "Caddis", "caddis"],
    ["clinch", "Clinch", 5.01, 6.15, "sulphur", "Sulphurs", "sulphur"],
    ["toccoa", "Toccoa", 5.01, 5.31, "sulphur", "Sulphurs", "sulphur"],
    ["little_river", "Little River", 5.05, 7.15, "sally", "Yellow sallies", "yellow sallies"],
    ["watauga", "Watauga", 5.10, 6.30, "sulphur", "Sulphurs", "sulphur"],
    ["south_holston", "South Holston", 5.01, 9.15, "sulphur", "Sulphurs", "sulphur"],
    ["hiwassee", "Hiwassee", 6.01, 6.30, "drake", "Isonychia", "isonychia"],
  ];
  const MONTH = "January February March April May June July August September October November December".split(" ");
  const slug = (river) => "/rivers/" + river.replace("_", "-");
  // What's on today. A river's own page speaks only for that river.
  function hatching(now = new Date(), path = location.pathname) {
    const day = now.getMonth() + 1 + now.getDate() / 100, on = HATCHES.filter(([, , a, b]) => a <= b ? day > a - .001 && day < b + .001 : day > a - .001 || day < b + .001);
    return path.startsWith("/rivers/") ? on.filter((h) => slug(h[0]) === path) : on;
  }

  // ---- The rise, in seconds: the fly is down, the trout takes it, and the next one starts.
  const LAND = 2.7, SIP = 3.9, END = 10, CURVE = .9;
  // How far round the roll the trout is, u seconds from the take. It never stops: it comes up, takes the fly on the way past and goes over, its speed
  // changing smoothly. Each leg is [from, to, how long, speed going in, speed coming out].
  const UP = [-1.95, -1.08, .95, .72, 1.12], OVER = [-1.08, 1.92, 2.1, 1.12, 1.15];
  const leg = ([a, b, long, v, w], p) => { const q = p * p, r = q * p; return a * (2 * r - 3 * q + 1) + v * long * (r - 2 * q + p) + b * (3 * q - 2 * r) + w * long * (r - q); };
  // The trout rolls around a circle that just clears the water, bent to fit it. R and c (how far down the middle is) are for a trout drawn at size 1.
  const R = 100 / CURVE, DEEP = R - 13, MOUTH = R * S(.27);   // MOUTH: from the top of the roll to where it takes the fly
  const rings = [   // when, how far left of the fly, how bright, how fast, how long it lasts, how broad
    [LAND, -12, .34, 15, 1.7, .6], [SIP, 0, .8, 30, 4.2, 1.25], [SIP + .3, 0, .6, 27, 4, 1], [SIP + .68, 0, .4, 24, 3.8, .8], [SIP + 1.42, 69, .42, 20, 3, .8]];
  const under = document.createElement("canvas");

  // One moment: x, y is where the fly is taken, s the size of the trout, z the screen's pixels for each of ours.
  function moment(c, rise, t, x, y, s, z) {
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
      const turn = u < 0 ? leg(UP, 1 + u / .95) : leg(OVER, u / 2.1);
      const g = under.getContext("2d"), w = 300 * s, h = 200 * s;
      under.width = Math.ceil(w * z); under.height = Math.ceil(h * z); g.scale(z, z);
      trout(g, KIND[rise.fish], w / 2 - R * s * S(turn), h / 2 + (DEEP - R * Math.cos(turn)) * s, s, -turn, CURVE, S(t * 7) * .1, s < .34, .62 * smooth((u + .42) / .3) * (1 - smooth((u - .02) / .2)));
      // Plain to see above the water; below it, the trout fades into the green.
      const m = g.createLinearGradient(0, 0, 0, h);
      for (const [at, a] of [[0, 1], [.509, 1], [.521, .34], [.715, .07], [.835, 0]]) m.addColorStop(at, `rgba(0,0,0,${a})`);
      g.globalCompositeOperation = "destination-in"; g.fillStyle = m; g.fillRect(0, 0, w, h);
      c.globalAlpha = Math.min(1, (u + .95) * 2.6, (2.1 - u) * 3); c.drawImage(under, x - MOUTH * s - w / 2, y - h / 2, w, h); c.globalAlpha = 1;
    }
    half(true);
    if (rise.miss ? u < 1.4 : u < .03) fly(c, rise, t, x, y, k);
  }
  const petal = (c, x0, y0, ...p) => { c.beginPath(); c.moveTo(x0, y0); for (let i = 0; i < p.length; i += 4) c.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); c.fill(); };
  const hair = (c, x0, y0, x1, y1) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  function fly(c, rise, t, x, y, k) {
    const [shape, wing, body, size] = FLIES[rise.fly], caddis = shape === "caddis", off = rise.miss ? Math.max(0, t - SIP + .1) : 0;   // off: how long ago it got away
    const p = Math.min(1, t / LAND), q = 1 - Math.pow(1 - p, 2.2), sat = Math.max(0, t - LAND) / (SIP - LAND), flying = p < 1 || off > 0;
    const w = flying ? .25 + .75 * Math.abs(S(t * (caddis ? 26 : 20))) : 1;   // how far up the wings are
    // A mayfly rides the water still; a caddis comes down in a flutter and skates in short runs.
    const run = caddis ? 14 * (1 - (smooth(sat * 3) + smooth(sat * 3 - 1.1) + smooth(sat * 3 - 2)) / 3) : 5 * (1 - sat);
    const fx = x + run * k + (1 - q) * 64 * k + S(t * (caddis ? 5.2 : 2.6)) * 6 * k * (1 - q) - (8 * off - 16 * off * off) * k;
    const fy = y - (1 - q) * y * .62 - S(t * (caddis ? 7.1 : 3.7)) * 3 * k * (1 - q) - (46 * off + 8 * off * off + S(off * 9) * 2) * k, a = Math.min(1, t * 1.6, (1.5 - off) * 1.6);
    if (p > .8 && !off) { c.globalAlpha = .25 * (p - .8) * 5; c.fillStyle = "#F3EEDB"; c.beginPath(); c.ellipse(fx, fy + 3.4 * k, 3.4 * k, k, 0, 0, 7); c.fill(); }   // its reflection
    c.save(); c.translate(fx, fy - k); c.globalAlpha = a; c.lineCap = "round"; c.scale(size, size);
    if (caddis) {
      c.scale(k, k); c.strokeStyle = body; c.lineWidth = 2; hair(c, -3, -.6, 3, -.9);
      c.fillStyle = wing;
      if (flying) { petal(c, 1.5, -1, 1, -5 - 5 * w, -4, -4 - 6 * w, -5, -2, 1.5, -1); c.globalAlpha = a * .7; petal(c, 2, -1, 4, -4 - 5 * w, 0, -3 - 5 * w, -1, -2, 2, -1); }
      else { petal(c, 3.4, -1.6, -1, -6.4, -7.6, -3.4, -7, -1, -6, -.2, 0, .2, 3.4, -1.6); c.strokeStyle = "#8A6230"; c.lineWidth = .7; hair(c, 1.4, -1.8, -6.2, -1.9); hair(c, -1.4, -3.4, -6.6, -2.8); }   // wings folded like a tent
      c.globalAlpha = a; c.strokeStyle = "#E6CFA4"; c.lineWidth = .6; hair(c, 3.2, -1.6, 9.4, -5.6); hair(c, 3.2, -1.6, 10, -3.4);   // long feelers
    } else if (shape === "sally") {   // a small stonefly: wings flat along its back, held up only to fly
      c.scale(k, k); c.strokeStyle = body; c.lineWidth = 2; hair(c, -4, -.8, 3.6, -1);
      c.fillStyle = wing;
      if (flying) { petal(c, 1.5, -1, 2, -5 - 5 * w, -3, -5 - 6 * w, -4, -2, 1.5, -1); c.globalAlpha = a * .7; petal(c, 2.4, -1, 5, -4 - 5 * w, 1, -3 - 5 * w, 0, -2, 2.4, -1); }
      else petal(c, 2.6, -1.8, -2, -4.2, -8, -2, -3, -.4, 2.6, -1.8);
      c.globalAlpha = a; c.strokeStyle = wing; c.lineWidth = .6; hair(c, 3.6, -1.2, 8, -4); hair(c, 3.6, -1.2, 8.6, -2.4); if (flying) { hair(c, -4, -.8, -7.5, -2); hair(c, -4, -.8, -7.5, .2); }
    } else {
      c.scale(-k * .95, k * .95); c.fillStyle = wing;
      petal(c, -1.5, -.5, -5.5, -5 - 5 * w, -1.2, -5 - 6 * w, 2.6, -6, 1.6, -.5); c.globalAlpha = a * .7; petal(c, 1, -.5, .6, -4 - 4 * w, 4, -3 - 4.5 * w, 5, -3, 2.6, -.5);
      c.globalAlpha = a; c.strokeStyle = body; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-3.4, -.4); c.quadraticCurveTo(0, .9, 4, -.8); c.stroke();
      c.lineWidth = .6; hair(c, 4, -.8, 9, -4.6); hair(c, 4, -.8, 9.4, -2.8);   // tails
    }
    c.restore();
  }

  // ---- Where it goes. The green is the run of parts at the top of the page that have its color: a title, and often the sentence under it.
  const GREEN = "rgb(15, 61, 46)", PARTS = "#v-home .hero,.view-h,.tm-lede,main .band,main h1,main .lede,main .fx-crumb";
  function green() {
    const parts = [];
    for (const el of document.querySelectorAll(PARTS)) {
      const r = el.getBoundingClientRect(), last = parts[parts.length - 1];
      if (!r.height || getComputedStyle(el).backgroundColor !== GREEN || parts.some((p) => p.el.contains(el))) continue;
      if (last && Math.abs(r.top - last.r.bottom) > 30) break;
      parts.push({ el, r });
    }
    return parts.length ? parts : null;
  }
  // The roomiest open stretch on the right that the words, links and buttons leave, and the biggest trout that fits it. Null where there is none.
  function place(parts) {
    const top = parts[0].r.top, h = parts[parts.length - 1].r.bottom - top, left = parts[0].r.left, edge = Math.min(document.documentElement.clientWidth, parts[0].r.right + 18), wide = edge - left, most = innerWidth < 640 ? .29 : parts[0].el.classList.contains("hero") ? .5 : .41, boxes = [];
    for (const { el } of parts) {
      const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), r = document.createRange();
      while (words.nextNode()) if (words.currentNode.data.trim()) { r.selectNodeContents(words.currentNode); boxes.push(...r.getClientRects()); }
      for (const b of el.querySelectorAll("button,img,svg,input,select")) boxes.push(b.getBoundingClientRect());
    }
    // The same spot on every page, so it doesn't jump about from tab to tab: a set distance from the right edge on a phone, right of the middle on a
    // computer, level with the title. Where words are in the way it moves as little as it can, and only then gets smaller.
    const phone = innerWidth < 640, screen = document.documentElement.clientWidth, home = parts[0].el.classList.contains("hero"), goalX = phone ? screen - 62 : screen / 2 + 260, title = (parts.find((p) => /^H\d$/.test(p.el.tagName)) || parts[0]).el;
    const line = (title.querySelector("h1,h2") || title).getBoundingClientRect(), text = getComputedStyle(title.querySelector("h1,h2") || title), goalY = home ? h * (phone ? .5 : .66) : line.top - top + parseFloat(text.paddingTop) + parseFloat(text.fontSize) * .62;
    let best = null;
    for (let y = 18; y < h - 10; y += 2) for (let s = most; s >= .215; s -= .03) {
      if (y - 58 * s < 2 || y + 44 * s > h) continue;
      const near = boxes.filter((b) => b.width && b.bottom > top + y - 58 * s && b.top < top + y + 44 * s).sort((a, b) => a.left - b.left), half = 150 * s + 6;
      let from = left + wide * .3;
      for (const b of [...near, { left: edge, right: edge }]) {
        if (b.left - from >= half * 2) {
          const x = Math.max(from + half, Math.min(b.left - half, goalX)), score = s * 260 - Math.abs(x - goalX) * .5 - Math.abs(y - goalY) * .45;
          if (!best || score > best.score) best = { score, s, x, y: y + top + scrollY, from, to: b.left };
        }
        from = Math.max(from, b.right);
      }
    }
    if (!best) return null;
    return { s: best.s, x: best.x + 24 * best.s, y: best.y, top: top + scrollY, h, from: best.from, to: best.to, boxes: boxes.map((b) => [b.left, b.right, b.top + scrollY + 3, b.bottom + scrollY - 3]) };
  }

  // ---- Who comes up next
  const ORDER = ["brook", "brown", "rainbow", "cutthroat"];
  let turn = 0, count = 0, rise = null;
  const atHome = () => !!document.querySelector("#v-home:not([hidden]) .hero"), pick = (list) => list[Math.floor(Math.random() * list.length)];
  function next(first) {
    if (first) { turn = atHome() ? 0 : Math.floor(Math.random() * 4); count = 0; }
    // Every other fly is the big hatch, when one is on. The rest are a mayfly, in the colors of one that hatches this month, or a caddis.
    const big = count % 2 ? [] : hatching(), month = new Date().getMonth() + 1, now = Object.keys(FLIES).filter((f) => FLIES[f][4] && FLIES[f][4].includes(month));
    const hatch = big.length ? big[(new Date().getDate() + count / 2) % big.length] : null;
    // The first trout always gets its fly.
    rise = { fish: ORDER[turn++ % 4], hatch, fly: hatch ? hatch[4] : Math.random() < .5 ? pick(now.length ? now : ["mayfly"]) : "caddis", miss: !first && Math.random() < .3 };
    count++; say();
  }
  // The insect and its river, where the trout went down. It says when, not "now": it comes from hatch charts, not from someone on the water today.
  const note = document.createElement("a");
  note.id = "fly-hatch"; note.tabIndex = -1; note.setAttribute("aria-hidden", "true");   // comes and goes, and the Fly Picker says it in full
  note.style.cssText = "position:absolute;z-index:1;display:none;padding:6px 4px;border-radius:8px;font:400 .84rem/1.25 var(--sans,inherit);color:#DCE7E1;text-align:center;text-decoration:none;white-space:nowrap;transition:opacity .7s";
  note.addEventListener("click", () => { if (window.flyTrack) flyTrack("hatch_note", { hatch: rise.hatch[5] }); });
  function say() {
    note.style.opacity = 0; note.style.display = "none";
    if (!rise.hatch || !spot) return;
    const [river, name, , , , insect] = rise.hatch, when = "in " + MONTH[new Date().getMonth()];
    note.href = "/picker?river=" + river; note.style.display = "block"; note.style.pointerEvents = "none";
    if (!note.isConnected) document.body.appendChild(note);
    // Two lines or three, full size or a little smaller: the first that fits, as near the rings as the page's own words allow. Otherwise just the fly.
    for (const [rows, size] of [[[name + " " + when], .84], [[name + " " + when], .78], [[name, when], .84], [[name, when], .78]]) {
      note.style.fontSize = size + "rem"; note.textContent = "";
      const b = document.createElement("b"); b.textContent = insect; b.style.cssText = "font-weight:600;color:#EBC07A"; note.append(b);
      for (const row of rows) note.append(document.createElement("br"), row);
      const w = note.offsetWidth, h = note.offsetHeight, mid = spot.x - 14 * spot.s - w / 2, lo = spot.from + 4, hi = spot.to - w - 4;
      if (hi < lo) continue;
      const clear = (x, y) => y > spot.top + 2 && y + h < spot.top + spot.h - 2 && !spot.boxes.some((q) => q[0] < x + w + 4 && q[1] > x - 4 && q[2] < y + h && q[3] > y);
      for (let d = 0; d < 60; d += 2) for (const y of [spot.y - h / 2 - d, spot.y - h / 2 + d]) for (const x of [Math.max(lo, Math.min(hi, mid)), hi, lo]) {
        if (clear(x, y)) { note.style.left = x + scrollX + "px"; note.style.top = y + "px"; return; }
      }
    }
    note.style.display = "none";
  }
  function tell() { const on = t > SIP + 2 && t < 9.2; if (on !== (note.style.opacity === "1")) { note.style.opacity = on ? 1 : 0; note.style.pointerEvents = on ? "auto" : "none"; } }

  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  canvas.setAttribute("aria-hidden", "true"); canvas.id = "fly-rise";
  canvas.style.cssText = "position:absolute;z-index:1;pointer-events:none;max-width:none";
  let spot = null, measured = "", title = null, t = -.8, last = 0, going = false, seen = false;
  const pixels = () => Math.min(3, devicePixelRatio || 1);
  // Looks again at where the green is; when that has changed, the canvas moves. It only ever covers the open stretch, never the words.
  function fit() {
    const parts = green(), now = parts ? parts.map((p) => [p.el.textContent.length, p.r.left, p.r.top + scrollY, p.r.width, p.r.height].map(Math.round).join()).join("|") + innerWidth : "";
    if (now === measured) return;
    measured = now; spot = parts && place(parts);
    if (!spot) { canvas.remove(); note.remove(); title = null; return; }
    if (title !== parts[0].el.textContent) { title = parts[0].el.textContent; t = -.8; next(true); }   // another page of the app
    const w = spot.to - spot.from, z = pixels();
    canvas.width = Math.round(w * z); canvas.height = Math.round(spot.h * z); ctx.setTransform(z, 0, 0, z, 0, 0);
    Object.assign(canvas.style, { left: spot.from + scrollX + "px", top: spot.top + "px", width: w + "px", height: spot.h + "px" });
    if (!canvas.isConnected) document.body.appendChild(canvas);
    say();
  }
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!seen || !spot) { going = false; return; }
    t += dt;
    if (t >= END) { t = 0; next(); }
    tell();
    ctx.clearRect(0, 0, spot.to - spot.from, spot.h);
    if (t > 0) moment(ctx, rise, t, spot.x - spot.from, spot.y - spot.top, spot.s, pixels());
    requestAnimationFrame(frame);
  }
  const start = () => { if (!going && seen && spot) { going = true; last = performance.now(); requestAnimationFrame(frame); } };
  new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; start(); }, { threshold: .5 }).observe(canvas);
  const look = () => { if (!document.hidden) { fit(); start(); } };
  look(); setInterval(look, 1000); addEventListener("resize", look);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(look);
  // A tap on the green brings the next one up now, unless one is on its way.
  document.addEventListener("click", (e) => {
    if (!spot || t < 7.5 || e.target.closest("a,button,input,select,label") || String(getSelection())) return;
    if (e.pageY > spot.top && e.pageY < spot.top + spot.h) { t = 0; next(); }
  });
})();

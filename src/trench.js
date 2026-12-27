// The trench. A grid of solid and open samples, two per terminal row, carved
// from a seed. Everything else in the game is a question about distance
// through open water, answered by field().
export const W = 132, H = 150, SIZE = W*H;
export const FAR = 65535;

export function random(seed) {
  let a = seed>>>0;
  return () => {
    a = (a+0x6d2b79f5)>>>0;
    let t = Math.imul(a^a>>>15,1|a);
    t = t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}

// Distances in half samples along open water, so sound turns corners. A
// ring of buckets keeps this linear: steps cost 2 straight and 3 diagonal.
const ring = Array.from({length:4},()=>[]);
export function field(solid,x,y,reach=1e4,out=new Uint16Array(SIZE)) {
  out.fill(FAR);
  for (const bucket of ring) bucket.length = 0;
  const start = Math.round(y)*W+Math.round(x), limit = Math.min(FAR-4,reach*2);
  if (solid[start]) return out;
  out[start] = 0;
  ring[0].push(start);
  for (let d=0, idle=0; d<=limit && idle<4; d++) {
    const bucket = ring[d&3];
    if (!bucket.length) { idle++; continue; }
    idle = 0;
    for (const i of bucket) {
      if (out[i]!==d) continue;
      for (let k=0;k<8;k++) {
        const j = i+STEP[k], next = d+COST[k];
        if (solid[j] || out[j]<=next) continue;
        if (k>3 && solid[i+SIDE_A[k-4]] && solid[i+SIDE_B[k-4]]) continue;
        out[j] = next;
        ring[next&3].push(j);
      }
    }
    bucket.length = 0;
  }
  return out;
}
const STEP = [1,-1,W,-W,W+1,W-1,1-W,-W-1], COST = [2,2,2,2,3,3,3,3];
const SIDE_A = [W,W,-W,-W], SIDE_B = [1,-1,1,-1];
export const steps = STEP;

/** Walk a field back toward its source. Returns the sample reached. */
export function descend(dist,x,y,stop=0) {
  let i = Math.round(y)*W+Math.round(x);
  if (dist[i]===FAR) return null;
  while (dist[i]>stop) {
    let best = i;
    for (const s of STEP) if (dist[i+s]<dist[best]) best = i+s;
    if (best===i) break;
    i = best;
  }
  return {x:i%W,y:Math.floor(i/W)};
}

export function sees(solid,x0,y0,x1,y1) {
  const n = Math.ceil(Math.max(Math.abs(x1-x0),Math.abs(y1-y0)));
  for (let k=1;k<n;k++) {
    if (solid[Math.round(y0+(y1-y0)*k/n)*W+Math.round(x0+(x1-x0)*k/n)]) return false;
  }
  return true;
}

/** Can the hull, seven samples by three, sit here? */
export function fits(solid,x,y) {
  x = Math.round(x); y = Math.round(y);
  if (x<4 || y<3 || x>W-5 || y>H-4) return false;
  for (let j=-1;j<=1;j++) for (let i=-3;i<=3;i++) if (solid[(y+j)*W+x+i]) return false;
  return true;
}

function carve(solid,x,y,rx,ry) {
  for (let j=Math.ceil(-ry);j<=ry;j++) for (let i=Math.ceil(-rx);i<=rx;i++) {
    const cx = Math.round(x+i), cy = Math.round(y+j);
    if (cx<2 || cy<2 || cx>W-3 || cy>H-3 || (i/rx)**2+(j/ry)**2>1) continue;
    solid[cy*W+cx] = 0;
  }
}

function tunnel(solid,a,b,r,rnd,wander) {
  const n = Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/2), p = rnd()*6.28, f = 2+rnd()*3;
  for (let k=0;k<=n;k++) {
    const t = k/n, ease = Math.sin(Math.PI*t);
    const x = a.x+(b.x-a.x)*t+Math.sin(p+t*f*3)*wander*ease;
    const y = a.y+(b.y-a.y)*t+Math.cos(p+t*f*2)*wander*0.5*ease;
    const wide = r*(0.8+rnd()*0.5);
    carve(solid,x,y,wide+1,wide*0.8);
  }
}

// Each stratum has its own rock. Narrower and more branching with depth.
const shapes = [
  {r:6.5,wander:7,legs:4,rooms:4,room:10,loops:1,rough:.10},
  {r:5.2,wander:10,legs:5,rooms:5,room:8,loops:2,rough:.17},
  {r:4.1,wander:2,legs:7,rooms:6,room:6,loops:3,rough:.02,square:true},
  {r:4.8,wander:9,legs:6,rooms:6,room:11,loops:2,rough:.13},
  {r:5.6,wander:8,legs:5,rooms:6,room:13,loops:3,rough:.08},
];

export function trench(seed,level) {
  for (let attempt=0;attempt<40;attempt++) {
    const made = attemptTrench(random(Math.imul(seed^0x5bd1e995,level*7919+attempt*104729+1)),shapes[level-1]);
    if (made) return made;
  }
  throw Error('No trench for seed '+seed);
}

function attemptTrench(rnd,{r,wander,legs,rooms,room,loops,rough,square}) {
  let solid = new Uint8Array(SIZE).fill(1);
  const between = (a,b)=>a+rnd()*(b-a);
  const spine = [{x:between(40,W-40),y:9}];
  let side = rnd()<.5 ? 1 : -1;
  for (let i=1;i<=legs;i++) {
    spine.push({x:W/2+side*between(12,46),y:9+(H-24)*i/legs+between(-4,4)});
    side = -side;
  }
  function link(a,b) {
    if (!square) return tunnel(solid,a,b,r,rnd,wander);
    const corner = rnd()<.5 ? {x:b.x,y:a.y} : {x:a.x,y:b.y};
    tunnel(solid,a,corner,r,()=>.5,0);
    tunnel(solid,corner,b,r,()=>.5,0);
  }
  carve(solid,spine[0].x,spine[0].y,10,6);
  for (let i=1;i<spine.length;i++) link(spine[i-1],spine[i]);
  const halls = [];
  for (let i=0;i<rooms;i++) {
    const from = spine[1+Math.floor(rnd()*(spine.length-1))];
    const to = {x:Math.max(16,Math.min(W-17,from.x+(rnd()<.5?-1:1)*between(24,60))),
      y:Math.max(18,Math.min(H-16,from.y+between(-22,22)))};
    link(from,to);
    carve(solid,to.x,to.y,room*between(.9,1.25),room*between(.6,.9));
    halls.push(to);
  }
  for (let i=0;i<loops && halls.length>1;i++)
    link(halls[Math.floor(rnd()*halls.length)],halls[Math.floor(rnd()*halls.length)]);

  // Roughen the walls, then let the rock settle twice.
  if (rough) for (let i=W*3;i<SIZE-W*3;i++) if (i%W>2 && i%W<W-3 && rnd()<rough) solid[i] ^= 1;
  if (rough) for (let pass=0;pass<2;pass++) {
    const next = solid.slice();
    for (let y=2;y<H-2;y++) for (let x=2;x<W-2;x++) {
      const i = y*W+x;
      let n = 0;
      for (const s of STEP) n += solid[i+s];
      next[i] = n>4 ? 1 : n<4 ? 0 : solid[i];
    }
    solid = next;
  }

  // Find everywhere the hull can actually go, and measure the swim.
  const wall = new Uint8Array(SIZE).fill(1);
  for (let y=3;y<H-3;y++) for (let x=4;x<W-4;x++) if (fits(solid,x,y)) wall[y*W+x] = 0;
  let start;
  for (let y=5;y<26 && !start;y++) for (let dx=0;dx<30 && !start;dx++)
    for (const x of [Math.round(spine[0].x)+dx,Math.round(spine[0].x)-dx])
      if (x>4 && x<W-5 && !wall[y*W+x]) { start = {x,y}; break; }
  if (!start) return null;
  const swim = field(wall,start.x,start.y);
  const open = [];
  for (let i=0;i<SIZE;i++) if (swim[i]!==FAR) open.push(i);
  if (open.length<900) return null;
  const at = i=>({x:i%W,y:Math.floor(i/W)});
  const bell = at(open.reduce((a,b)=>Math.floor(b/W)*2+swim[b]/12>Math.floor(a/W)*2+swim[a]/12 ? b : a));
  if (bell.y<H*0.72) return null;

  // Drop every prize as far as possible from the ones already placed.
  const placed = [start,bell], reach = [swim,field(wall,bell.x,bell.y)];
  function place(min=0) {
    let best, score = -1;
    for (let n=0;n<70;n++) {
      const i = open[Math.floor(rnd()*open.length)];
      const near = Math.min(...reach.map(f=>f[i]));
      if (near>score) { score = near; best = i; }
    }
    if (score<min*2) return null;
    const p = at(best);
    placed.push(p);
    reach.push(field(wall,p.x,p.y));
    return p;
  }
  function anywhere(clear) {
    for (let n=0;n<300;n++) {
      const p = at(open[Math.floor(rnd()*open.length)]);
      if (swim[p.y*W+p.x]>clear*2) return p;
    }
    return at(open[open.length-1]);
  }

  // Rim samples are the rock you can hear: solid, with water beside it.
  const rim = [], face = [];
  for (let y=1;y<H-1;y++) for (let x=1;x<W-1;x++) {
    const i = y*W+x;
    if (!solid[i]) continue;
    const step = STEP.find(s=>!solid[i+s]);
    if (step!==undefined) { rim.push(i); face.push(i+step); }
  }
  // Then a few samples further in, each quieter than the last.
  const depth = new Uint8Array(SIZE);
  for (const i of rim) depth[i] = 1;
  for (let layer=2,from=0;layer<=4;layer++) for (let k=from,n=(from=rim.length);k<n;k++) for (const s of STEP.slice(0,4)) {
    const i = rim[k]+s, x = i%W, y = (i-x)/W;
    if (x<1 || y<1 || x>W-2 || y>H-2 || !solid[i] || depth[i]) continue;
    depth[i] = layer;
    rim.push(i); face.push(face[k]);
  }
  return {solid,wall,start,bell,rim,face,depth,swim,place,anywhere,rnd};
}

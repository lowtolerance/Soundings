// Pixels. Two samples per row, drawn as palette indices so one array can
// recolor a whole stratum.
export const RGB = (r,g,b)=>0x1000000|r<<16|g<<8|b;
const mix = (a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
export const WATER = 16, AMBER = 20, RED = 28, GREEN = 36, HULL = 44, VIOLET = 52, ORANGE = 60;

const strata = [
  {rock:[30,96,132],hot:[170,240,250],sea:[5,16,28]},
  {rock:[44,104,84],hot:[214,244,190],sea:[6,18,18]},
  {rock:[92,92,128],hot:[236,220,255],sea:[12,11,24]},
  {rock:[128,108,88],hot:[255,240,214],sea:[17,12,13]},
  {rock:[96,44,66],hot:[255,190,190],sea:[12,4,12]},
];
const ramps = {[AMBER]:[255,190,70],[RED]:[255,72,64],[GREEN]:[110,255,176],[HULL]:[255,244,214],[VIOLET]:[196,120,255],[ORANGE]:[255,140,60]};

export function palette(level,classic,dim=false) {
  const out = new Array(68).fill(0);
  if (classic) {
    // Sixteen colors: rock you remember is blue, rock you hear is bright.
    [0,4,4,4,4,8,8,6,6,6,6,14,14,14,15,15].forEach((c,i)=>{ out[i] = c; });
    [0,0,0].forEach((c,i)=>{ out[WATER+i] = c; });
    for (const [base,dark,lit] of [[AMBER,3,11],[RED,1,9],[GREEN,2,10],[HULL,7,15],[VIOLET,5,13],[ORANGE,3,11]])
      for (let i=0;i<8;i++) out[+base+i] = i<1 ? 0 : i<4 ? dark : lit;
    return out;
  }
  const {rock,hot,sea} = strata[level-1];
  for (let i=1;i<16;i++) out[i] = RGB(...(i<9 ? mix(sea.map(v=>v*1.6),rock,i/9) : mix(rock,hot,(i-8)/7)));
  out[0] = out[WATER] = RGB(2,3,6);
  out[WATER+1] = RGB(...sea);
  out[WATER+2] = RGB(...sea.map(v=>Math.round(v*1.35)));
  for (const [base,c] of Object.entries(ramps)) for (let i=0;i<8;i++) out[+base+i] = RGB(...mix(sea,c,(i+.4)/7.4));
  if (dim) return out.map(c=>RGB(...[16,8,0].map(n=>Math.round((c>>n&255)*.45))));
  return out;
}

// Letters pick a ramp; the caller supplies the brightness.
const ink = {a:AMBER,r:RED,g:GREEN,h:HULL,v:VIOLET,o:ORANGE};
export const sprites = {
  boat:['  hh   ','hhhhhhG','hhhhhhG',' hhhhh '],
  tape:['aaaa','aAaa'],
  cell:['ggg','ggg'],
  jelly:[' vvv ','vvVvv',' v v ','v  v '],
  bell:['   g   ','  ggg  ',' gGGGg ',' gGGGg ','ggggggg'],
  buoy:['aa','AA'],
  wreck:[' o  o ','oooooo',' ooooo'],
  other:['  oo   ','oooooO ','ooooooO',' ooooo '],
  merrow:['       gg          ','      gggg    g    ','  ggggggggggg gg   ','gggggg   gggg  ggg ','ggggg     ggggggGgg','  ggggggggggg ggg  '],
};
export function sprite(plot,rows,x,y,bright,flip=false) {
  const w = rows[0].length, left = Math.round(x)-(w>>1), top = Math.round(y)-(rows.length>>1);
  for (let j=0;j<rows.length;j++) for (let i=0;i<w;i++) {
    const c = rows[j][flip ? w-1-i : i];
    if (!c || c===' ') continue;
    const strong = c<'a';
    plot(left+i,top+j,ink[c.toLowerCase()]+Math.max(1,Math.min(7,Math.round(bright*(strong ? 7 : 5.4)))));
  }
}
export function eel(plot,x,y,dir,t,bright) {
  for (let k=9;k>=0;k--) {
    const px = Math.round(x+dir*(3-k)), py = Math.round(y+Math.sin(t*7-k*.85)*(.4+k*.16));
    const b = Math.max(1,Math.round(bright*(k===0 ? 7 : 5.5-k*.35)));
    plot(px,py,RED+b);
    if (k>0 && k<6) plot(px,py+1,RED+Math.max(1,b-2));
  }
}
export function warden(plot,x,y,dir,t,bright) {
  const jaw = 1.5+Math.sin(t*1.6)*1.5;
  for (let i=-16;i<=12;i++) {
    const half = i<-6 ? (i+17)*.42 : 5.2*Math.sqrt(Math.max(0,1-((i-1)/12)**2));
    const lift = Math.sin(t*1.4+i*.18)*1.2*(i<0 ? 1 : .3);
    for (let j=-Math.ceil(half);j<=half;j++) {
      const mouth = i>4 && Math.abs(j-1)<jaw*(i-4)/7;
      if (mouth && i%2) continue;
      const edge = Math.abs(j)>half-1.2;
      plot(Math.round(x+dir*i),Math.round(y+j+lift),RED+Math.max(1,Math.round(bright*(mouth ? 7 : edge ? 5 : 2))));
    }
  }
  plot(Math.round(x+dir*4),Math.round(y-3),HULL+Math.max(1,Math.round(7*bright)));
}

const font = {S:'###|#..|###|..#|###',O:'###|#.#|#.#|#.#|###',U:'#.#|#.#|#.#|#.#|###',N:'##.|#.#|#.#|#.#|#.#',D:'##.|#.#|#.#|#.#|##.',I:'#|#|#|#|#',G:'###|#..|#.#|#.#|###'};
/** The title as rock: a list of [x,y] samples, scaled to the space. */
export function wordmark(text,sx,sy) {
  const points = [];
  let x = 0;
  for (const c of text) {
    const rows = font[c].split('|');
    rows.forEach((row,j)=>[...row].forEach((on,i)=>{
      if (on==='#') for (let a=0;a<sx;a++) for (let b=0;b<sy;b++) points.push([(x+i)*sx+a,j*sy+b]);
    }));
    x += rows[0].length+1;
  }
  return {points,width:(x-1)*sx,height:5*sy};
}

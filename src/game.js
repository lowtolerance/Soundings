// The rules. No terminal, no clock and no audio device in here: step() moves
// time forward and events queue up for whoever is listening.
import { W, H, SIZE, FAR, field, descend, sees, fits, trench, random } from './trench.js';

export const STEP_MS = 50;
export const depths = [140,360,780,1610,3200];
const dt = STEP_MS/1000;
const PING_SPEED = 46;

// How far a noise carries to something that is listening.
const loud = {ping:78, thrust:12, clang:46, buoy:92, other:60};

export const refits = ['hull','cell','buoys','screws','coil','lamp'];

export function createGame({seed,random:roll = random(seed^0x9e3779b9)}={}) {
  const g = {
    seed, level:0, phase:'dive', time:0,
    x:0, y:0, vx:0, vy:0, face:1, course:null,
    hull:5, maxHull:5, cell:100, air:0, lamp:false, buoys:2, noise:0,
    quiet:1, coil:1, beam:1, pings:0, value:0, tapes:[], haul:0,
    waves:[], things:[], events:[], contacts:[], others:new Map(), wrecks:[],
    message:null, tape:null, cause:null, dread:0, safe:0, refit:null, revision:0,
  };
  const emit = (type,data)=>{ if (g.events.length<64) g.events.push({type,...data}); };
  const say = (key,values={})=>{ g.message = {key,values,at:g.time}; };
  const cue = (id,x=g.x,gain=1)=>emit('sound',{id,gain,pan:Math.max(-1,Math.min(1,(x-g.x)/34))});

  g.enter = level => {
    const map = trench(seed,level);
    Object.assign(g,{level,map,x:map.start.x,y:map.start.y,vx:0,vy:0,course:null,noise:0,dread:0,
      waves:[],contacts:[],things:[],phase:'dive',safe:0,lamp:g.lamp && g.cell>0,revision:g.revision+1});
    g.heard = new Uint8Array(SIZE);
    g.glow = new Float32Array(SIZE);
    g.light = new Uint8Array(SIZE);
    g.others.clear();
    const add = (kind,p,extra)=>p && g.things.push({kind,x:p.x,y:p.y,seen:null,t:map.rnd()*9,...extra});
    add(level===5 ? 'merrow' : 'bell',map.bell);
    add('tape',map.place(12),{log:level+'a'});
    add('tape',map.place(12),{log:level+'b'});
    add('cell',map.place(10));
    for (let i=0;i<[2,2,1,2,1][level-1];i++) { const p = map.anywhere(24); add('jelly',p,{hx:p.x,hy:p.y}); }
    for (let i=0;i<[0,1,2,2,2][level-1];i++) add('eel',map.anywhere(44),{state:'sleep',speed:9.5+level*.6,ears:1,bite:level>3 ? 2 : 1});
    if (level===3 || level===4) add('mimic',map.place(8),{speed:22,ears:0,bite:2,state:'wait'});
    if (level===5) add('warden',map.anywhere(80),{state:'sleep',speed:7.5,ears:3,bite:9});
    for (const w of g.wrecks) if (w.level===level && !w.taken) add('wreck',w,{value:w.value,wreck:w});
    // The hull always knows the rock it is resting against.
    listen(g.x,g.y,'thrust',18,.5);
    shine();
    say('enter.'+level);
    emit('enter',{level});
  };

  // One noise. It lights the rock as it passes, and it wakes what it reaches.
  function listen(x,y,kind,reach,power,source) {
    const dist = field(g.map.solid,x,y,Math.max(reach,loud[kind]*3));
    if (reach>6) {
      g.waves.push({dist,r:0,reach,kind,power,speed:kind==='thrust' ? 30 : PING_SPEED,hit:new Set(),x,y});
      if (g.waves.length>7) g.waves.shift();
    }
    const carries = loud[kind]*(kind==='thrust' ? g.quiet : 1);
    for (const t of g.things) {
      if (!t.ears || t.state==='fed' || t.leave>g.time) continue;
      const d = dist[Math.round(t.y)*W+Math.round(t.x)]/2;
      if (d>carries*t.ears || (t.deaf>g.time && kind==='thrust')) continue;
      // A louder or closer sound wins. Buoys always do.
      if (t.state==='hunt' && kind!=='buoy' && t.lure>g.time) continue;
      if (t.state!=='hunt') {
        cue(t.kind==='warden' ? 'warden' : 'wake',t.x,Math.max(.25,1-d/90));
        if (source==='self' || kind==='buoy') say(t.kind==='warden' ? 'warden' : 'woke',{dir:toward(t)});
      }
      Object.assign(t,{state:'hunt',dist,lost:0,lure:kind==='buoy' ? g.time+7 : 0});
    }
    return dist;
  }

  /** Compass word 0-7 for where a thing is, by the way the sound arrives. */
  function toward(p,dist = field(g.map.solid,g.x,g.y)) {
    const near = descend(dist,p.x,p.y,18) ?? p;
    return Math.round(Math.atan2(near.y-g.y,near.x-g.x)/(Math.PI/4)+8)%8;
  }
  g.toward = toward;

  g.ping = () => {
    if (g.phase!=='dive') return;
    if (g.cell<=0) return say('nocell');
    if (g.waves.some(w=>w.kind==='ping' && w.r<16)) return;
    g.cell = Math.max(0,g.cell-2);
    g.noise = 100;
    g.pings++;
    g.contacts = [];
    const wave = listen(g.x,g.y,'ping',64*g.coil,1,'self');
    g.report = {dist:wave,at:g.time+64*g.coil/PING_SPEED};
    cue('ping');
    emit('noise',{x:Math.round(g.x),y:Math.round(g.y),level:g.level});
  };

  g.push = (dx,dy) => {
    if (g.phase!=='dive') return;
    g.course = null;
    thrust(dx,dy,5.2);
  };
  function thrust(dx,dy,power) {
    const drive = g.cell>0 ? power : power*.55;
    g.vx = Math.max(-15,Math.min(15,g.vx+dx*drive));
    g.vy = Math.max(-13,Math.min(13,g.vy+dy*drive));
    if (dx) g.face = Math.sign(dx);
    g.noise = Math.min(100,Math.max(g.noise,12*g.quiet)+7*g.quiet);
    if (!(g.lastThrust>g.time-.45)) {
      g.lastThrust = g.time;
      listen(g.x,g.y,'thrust',11,.42,'self');
      cue('thrust',g.x,.6*g.quiet);
    }
  }
  g.steer = (x,y) => {
    if (g.phase==='dive') g.course = {x:Math.max(4,Math.min(W-5,x)),y:Math.max(4,Math.min(H-5,y)),until:g.time+9};
  };
  g.brake = () => { g.course = null; };

  g.toggleLamp = () => {
    if (g.phase!=='dive') return;
    if (!g.lamp && g.cell<=0) return say('nocell');
    g.lamp = !g.lamp;
    cue('click');
    say(g.lamp ? 'lamp.on' : 'lamp.off');
  };

  g.throwBuoy = (dx=g.face,dy=0,power=1) => {
    if (g.phase!=='dive') return;
    if (!g.buoys) return say('nobuoy');
    g.buoys--;
    const n = Math.hypot(dx,dy) || 1, v = 15+15*power;
    g.things.push({kind:'buoy',x:g.x,y:g.y,vx:dx/n*v,vy:dy/n*v,t:0,fuse:1.1,left:4,seen:null});
    cue('click');
    g.message = null;
  };

  function hurt(n,cause,x) {
    if (g.safe>g.time) return;
    g.safe = g.time+1.6;
    g.hull = Math.max(0,g.hull-n);
    cue(cause==='wall' ? 'clang' : 'bite',x);
    emit('hurt',{n});
    if (!g.hull) {
      g.phase = 'dead';
      g.cause = cause;
      cue('death');
      emit('dead',{x:Math.round(g.x),y:Math.round(g.y),level:g.level,value:g.value});
    } else say('hit.'+cause,{hull:g.hull});
  }

  // A glancing touch rolls the hull around a corner instead of stopping it.
  function slide(axis,next) {
    const other = axis==='x' ? 'y' : 'x';
    const drift = other==='x' ? g.vx : g.vy, lean = Math.sign(g.course ? g.course[other]-g[other] : drift) || 1;
    for (const n of Math.abs(drift)<1.2 ? [1,-1,2,-2,3,-3] : [1,2,3]) {
      const off = n*lean;
     
      const there = g[other]+off, nudge = g[other]+Math.sign(off)*7*dt;
      const [ax,ay,bx,by] = axis==='x' ? [next,there,g.x,nudge] : [there,next,nudge,g.y];
      if (!fits(g.map.solid,ax,ay) || !fits(g.map.solid,bx,by)) continue;
      g[other] = nudge;
      g[axis==='x' ? 'vx' : 'vy'] *= .93;
      return true;
    }
    return false;
  }

  function move() {
    if (g.course) {
      const dx = g.course.x-g.x, dy = g.course.y-g.y, d = Math.hypot(dx,dy);
      if (d<2.5 || g.time>g.course.until) g.course = null;
      else {
        // Slow into the mark. A course is the quiet way to travel.
        const want = Math.min(9.5,d*.9), wx = dx/d*want-g.vx, wy = dy/d*want-g.vy;
        if (Math.hypot(wx,wy)>2.4) thrust(wx/9,wy/9,5.2);
        if (Math.abs(dx)>2) g.face = Math.sign(dx);
      }
    }
    const drag = Math.exp(-.85*dt);
    g.vx *= drag; g.vy *= drag;
    for (const axis of ['x','y']) {
      const v = axis==='x' ? 'vx' : 'vy', next = g[axis]+g[v]*dt;
      const ok = axis==='x' ? fits(g.map.solid,next,g.y) : fits(g.map.solid,g.x,next);
      if (ok) { g[axis] = next; continue; }
      if (slide(axis,next)) continue;
      const speed = Math.abs(g[v]);
      g[v] *= -.35;
      if (speed>1.5) g.course = null;
      if (speed>11.5) {
        listen(g.x,g.y,'clang',26,.7,'self');
        g.noise = 100;
        hurt(1,'wall',g.x+(axis==='x' ? Math.sign(-g[v])*8 : 0));
      } else if (speed>3 && !(g.lastScrape>g.time-.5)) {
        g.lastScrape = g.time;
        cue('scrape',g.x,.5);
      }
    }
  }

  function waves() {
    for (const w of g.waves) {
      const from = w.r*2;
      w.r += w.speed*dt;
      const to = w.r*2, {rim,face} = g.map, strength = w.power*Math.max(.25,1-w.r/(w.reach*1.25));
      for (let k=0;k<rim.length;k++) {
        const d = w.dist[face[k]];
        if (d>=from && d<to) {
          g.glow[rim[k]] = Math.max(g.glow[rim[k]],strength);
          g.heard[rim[k]] = 1;
        }
      }
      for (let i=0;i<SIZE;i++) if (w.dist[i]>=from && w.dist[i]<to) g.heard[i] = 1;
      for (const t of g.things) {
        const d = w.dist[Math.round(t.y)*W+Math.round(t.x)];
        if (d>=to || w.hit.has(t) || t.kind==='buoy') continue;
        w.hit.add(t);
        // An echo tells you where a thing was. It may have moved since.
        t.seen = {x:t.x,y:t.y,at:g.time,power:w.power};
        if (t.kind==='mimic' && t.state==='wait' && w.kind==='ping') drift(t);
        if (w.kind==='ping') {
          const kind = t.kind==='mimic' && t.state==='wait' ? 'tape' : t.kind;
          g.contacts.push({kind,dist:Math.round(d/2),dir:toward(t,w.dist)});
          cue('echo.'+(kind==='tape' || kind==='cell' || kind==='wreck' ? 'small' : kind==='bell' || kind==='merrow' ? 'bell' : 'soft'),t.x,Math.max(.2,1-d/150));
        }
      }
      if (w.kind==='other') for (const o of g.others.values()) if (o.wave===w) o.lit = g.time;
    }
    g.waves = g.waves.filter(w=>w.r<w.reach);
    if (g.report && g.time>=g.report.at) {
      const {dist} = g.report, end = g.things.find(t=>t.kind==='bell' || t.kind==='merrow');
      g.contacts.sort((a,b)=>a.dist-b.dist);
      say('report',{contacts:g.contacts.slice(0,3),way:toward(end,dist)});
      g.report = null;
    }
    for (const i of g.map.rim) if (g.glow[i]) g.glow[i] = Math.max(0,g.glow[i]-dt*.24);
  }

  function drift(t) {
    for (let n=0;n<12;n++) {
      const x = t.x+(roll()-.5)*9, y = t.y+(roll()-.5)*6;
      if (fits(g.map.solid,x,y) && sees(g.map.solid,t.x,t.y,x,y)) { t.x = x; t.y = y; return; }
    }
  }

  function swim(t,dist,speed) {
    // Take the next few samples down the slope of the sound.
    let i = Math.round(t.y)*W+Math.round(t.x);
    if (dist[i]===FAR) return false;
    let gx = t.x, gy = t.y;
    for (let n=0;n<3;n++) {
      let best = i;
      for (const s of [1,-1,W,-W,W+1,W-1,1-W,-W-1]) if (dist[i+s]<dist[best]) best = i+s;
      if (best===i) break;
      i = best;
      gx = i%W; gy = Math.floor(i/W);
    }
    const dx = gx-t.x, dy = gy-t.y, d = Math.hypot(dx,dy);
    if (d<.3) return false;
    const x = t.x+dx/d*speed*dt, y = t.y+dy/d*speed*dt;
    if (g.map.solid[Math.round(y)*W+Math.round(x)]) { t.x = gx; t.y = gy; }
    else { t.x = x; t.y = y; }
    t.dir = Math.sign(dx) || t.dir || 1;
    return dist[i]>5;
  }

  function creatures() {
    let dread = 0;
    const solid = g.map.solid;
    for (const t of g.things) {
      t.t += dt;
      const d = Math.hypot(t.x-g.x,t.y-g.y), clear = d<30 && sees(solid,g.x,g.y,t.x,t.y);
      if (clear && (d<8 || (g.lamp && lit(t,d)))) t.seen = {x:t.x,y:t.y,at:g.time,power:1};
      if (t.kind==='jelly') {
        const x = t.hx+Math.sin(t.t*.35)*9, y = t.hy+Math.sin(t.t*.52+1)*5;
        if (!solid[Math.round(y)*W+Math.round(x)]) { t.x = x; t.y = y; }
        if (d<4.2) hurt(1,'jelly',t.x);
      } else if (t.kind==='eel' || t.kind==='warden' || t.kind==='mimic') {
        const big = t.kind==='warden', hush = g.noise<9 && !g.lamp;
        if (t.state==='wait' && clear && d<10) {
          Object.assign(t,{state:'hunt',lunge:g.time+.9,ears:1,dist:field(solid,g.x,g.y,60),lost:0,kind:'eel',was:'mimic'});
          say('mimic');
          cue('wake',t.x);
        }
        if (t.state==='hunt') {
          // It has no eyes. Close by it feels a turning screw or a warm
          // lamp, but a hull that drifts is only another stone.
          if (clear && d<(hush ? 3.4 : big ? 20 : 15) && !(t.lure>g.time)) {
            t.lost = 0;
            if (!(t.look>g.time)) { t.look = g.time+.35; t.dist = field(solid,g.x,g.y,80); }
          }
          const speed = t.lunge>g.time ? 22 : t.speed;
          if (!swim(t,t.dist,speed)) {
            t.lost += dt;
            // It loses interest and wanders off somewhere else to listen.
            if (t.lost>1.6) roam(t);
          }
          dread = Math.max(dread,Math.min(1,Math.max(.25,1.35-d/42))*(big ? 1 : .85));
          if (d<(big ? 7 : 5) && hush && !(t.lunge>g.time)) {
            if (!(t.nosed>g.time)) {
              t.nosed = g.time+8;
              say(big ? 'nosed.big' : 'nosed');
              cue('nose',t.x);
              t.leave = g.time+1.8;
            } else if (g.time>t.leave) roam(t);
          } else if (d<(big ? 6.5 : 3.8)) {
            hurt(t.bite,big ? 'warden' : 'eel',t.x);
            if (g.phase==='dead') return;
            Object.assign(t,{state:'fed',rest:g.time+6});
            const push = d || 1;
            g.vx += (g.x-t.x)/push*8; g.vy += (g.y-t.y)/push*8;
          }
        } else if (t.state==='roam') {
          if (!swim(t,t.dist,t.speed*.65) || g.time>t.until) t.state = 'sleep';
        } else if (t.state==='fed' && g.time>t.rest) roam(t,false);
      } else if (t.kind==='buoy') {
        for (const [axis,v] of [['x','vx'],['y','vy']]) {
          const nx = t.x+(axis==='x' ? t[v]*dt : 0), ny = t.y+(axis==='y' ? t[v]*dt : 0);
          if (solid[Math.round(ny)*W+Math.round(nx)]) t[v] *= -.3;
          else t[axis] += t[v]*dt;
          t[v] *= Math.exp(-1.2*dt);
        }
        t.seen = {x:t.x,y:t.y,at:g.time,power:1};
        t.fuse -= dt;
        if (t.fuse<=0) {
          t.fuse = 1.5;
          if (t.left--<=0) t.gone = true;
          else { listen(t.x,t.y,'buoy',34,.75,'buoy'); cue('buoy',t.x,Math.max(.25,1-d/70)); }
        }
      } else if (t.kind==='tape' && d<5) {
        t.gone = true;
        g.tapes.push(t.log);
        g.value += g.level*100;
        g.tape = t.log;
        g.phase = 'tape';
        cue('tape');
        emit('tape',{log:t.log});
      } else if (t.kind==='cell' && d<5) {
        t.gone = true;
        g.cell = Math.min(100,g.cell+45);
        cue('pickup');
        say('gotcell',{cell:Math.round(g.cell)});
      } else if (t.kind==='wreck' && d<5) {
        t.gone = true;
        t.wreck.taken = true;
        g.value += t.value;
        cue('pickup');
        say('wreck',{name:t.wreck.user,value:t.value});
      } else if ((t.kind==='bell' || t.kind==='merrow') && d<7) {
        if (!t.away) {
          g.vx = g.vy = 0;
          g.course = null;
          g.phase = t.kind==='bell' ? 'bell' : 'merrow';
          cue('bell');
          if (t.kind==='bell' && !t.offer) {
            t.offer = [...refits].sort(()=>roll()-.5).slice(0,3);
            g.cell = Math.min(100,g.cell+30);
            g.hull = Math.min(g.maxHull,g.hull+1);
            g.buoys++;
          }
          g.offer = t.offer;
          t.away = true;
        }
      } else if (t.away && d>12) t.away = false;
    }
    g.things = g.things.filter(t=>!t.gone);
    g.dread += (dread-g.dread)*.12;
  }

  function roam(t,tell=true) {
    const to = g.map.anywhere(20);
    Object.assign(t,{state:'roam',dist:field(g.map.solid,to.x,to.y),until:g.time+14,deaf:g.time+7});
    if (tell) say('lost');
  }

  function lit(t,d) {
    if (d>19*g.beam) return false;
    return Math.abs(Math.atan2(t.y-g.y,(t.x-g.x)*g.face))<.62;
  }

  // Rays from the hull: a lamp ahead, and a hand's breadth felt all round.
  function shine() {
    const {solid} = g.map;
    g.light.fill(0);
    function ray(angle,reach,full) {
      const dx = Math.cos(angle)*.7, dy = Math.sin(angle)*.7;
      for (let r=0,x=g.x,y=g.y,deep=0;r<reach && deep<3;r+=.7,x+=dx,y+=dy) {
        const i = Math.round(y)*W+Math.round(x);
        if (i<0 || i>=SIZE) return;
        g.light[i] = Math.max(g.light[i],full*(1-r/reach));
        g.heard[i] = 1;
        if (solid[i]) deep++;
      }
    }
    for (let k=0;k<44;k++) ray(k/7,7,110);
    if (g.lamp) for (let a=-.6;a<=.6;a+=.02) ray(g.face>0 ? a : Math.PI-a,19*g.beam,255);
  }

  g.step = () => {
    if (g.phase!=='dive') return;
    g.time += dt;
    g.noise = Math.max(0,g.noise-dt*(g.noise>30 ? 75 : 20));
    if (g.cell>0) {
      g.cell = Math.max(0,g.cell-dt*(.13+(g.lamp ? .5/g.beam : 0)));
      if (!g.cell) { g.lamp = false; g.air = 45; say('dark'); cue('click'); }
      else if (g.cell<20 && !g.warned) { g.warned = true; say('low'); cue('alarm'); }
      if (g.cell>25) g.warned = false;
    } else {
      g.air -= dt;
      if (g.air<=0) { g.safe = 0; hurt(99,'air',g.x); return; }
    }
    move();
    waves();
    creatures();
    shine();
  };

  g.resume = () => { if (['tape','bell','merrow'].includes(g.phase)) g.phase = 'dive'; g.tape = null; };
  g.surface = () => { g.phase = 'surfaced'; emit('end',{won:false}); };
  g.finish = answered => {
    g.phase = answered ? 'answered' : 'left';
    g.value += 1500;
    if (answered) cue('ping');
    emit('end',{won:true});
  };
  g.descend = kind => {
    if (kind==='hull') g.hull = Math.min(g.maxHull = 7,g.hull+2);
    if (kind==='cell') g.cell = 100;
    if (kind==='buoys') g.buoys += 2;
    if (kind==='screws') g.quiet *= .6;
    if (kind==='coil') g.coil *= 1.35;
    if (kind==='lamp') g.beam *= 1.45;
    g.enter(g.level+1);
  };

  /** Another caller made a noise in the same water. */
  g.hear = (user,level,x,y) => {
    if (level!==g.level || g.phase==='dead' || !g.map || !Number.isInteger(x) || !Number.isInteger(y) ||
        x<1 || y<1 || x>W-2 || y>H-2 || g.map.solid[y*W+x]) return;
    if (g.others.size>=16 && !g.others.has(user)) return;
    const dist = listen(x,y,'other',60,.8,'other');
    g.others.set(user,{x,y,lit:g.time,wave:g.waves.at(-1)});
    if (dist[Math.round(g.y)*W+Math.round(g.x)]<220) {
      say('other',{name:user,dir:toward({x,y})});
      cue('ping',x,.4);
    }
  };
  g.wreck = w => {
    if (g.wrecks.length>=24 || !Number.isInteger(w.x) || !Number.isInteger(w.y) || !(w.level>=1 && w.level<=5)) return;
    g.wrecks.push(w);
    if (w.level===g.level && w.x>1 && w.y>1 && w.x<W-2 && w.y<H-2 && !g.map.solid[w.y*W+w.x])
      g.things.push({kind:'wreck',x:w.x,y:w.y,t:0,seen:null,value:w.value,wreck:w});
  };
  g.enter(1);
  return g;
}

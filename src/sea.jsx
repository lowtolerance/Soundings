import {Layer, Surface, createSurface, drawing, subcells, useContainerSize, useMemo} from '@lowtolerance/taf'
import {FAR, H, W, random} from './trench.js'
import {AMBER, HULL, RGB, WATER, eel, palette, sprite, sprites, warden} from './art.js'

const waveColor = {ping:RGB(150,255,255),thrust:RGB(90,130,160),clang:RGB(255,90,70),buoy:RGB(255,210,90),other:RGB(255,150,70)}

// Masks stay under half coverage. Below that TAF tints the cell it lands on
// and leaves its glyph alone, so light never rubs out the fine rock beneath.
const TINT = 124, LAMP = RGB(255,226,150)

function buffers(w,h) {
  const make = ()=>({frame:createSurface(w,h),mask:new Uint8Array(w*h)})
  const edge = make(), red = drawing(edge.frame,{bg:RGB(255,30,24)})
  red.fill(0,0,w,h,RGB(255,30,24))
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const d = Math.max(Math.abs(2*x/(w-1)-1),Math.abs(2*y/(h-1)-1))
    edge.mask[y*w+x] = Math.round(TINT*Math.max(0,d-.45)/.55)
  }
  return {art:subcells(w,h,0),sound:make(),beam:make(),edge}
}

export function camera(g,w,h) {
  const axis = (at,view,world)=>view>=world ? Math.round((world-view)/2) : Math.max(0,Math.min(world-view,Math.round(at-view/2)))
  return {x:axis(g.x,w,W),y:axis(g.y,h*2,H)}
}

const grit = Float32Array.from({length:W*H},random(4242))
const fade = [0,1,.72,.45,.25], base = [0,3.2,2,1,.4]
function paintSea(g,{art,sound,beam},w,h,aim,still) {
  const cam = camera(g,w,h), {solid,depth} = g.map
  const plot = (x,y,c)=>art.plot(x-cam.x,y-cam.y,c)
  for (let vy=0;vy<h*2;vy++) for (let vx=0;vx<w;vx++) {
    const x = vx+cam.x, y = vy+cam.y
    let c = 0
    if (x>=0 && y>=0 && x<W && y<H) {
      const i = y*W+x, light = g.light[i]/255
      if (solid[i]) {
        const deep = depth[i] || 4, grain = grit[i]
        const v = Math.max(g.glow[i],light)*fade[deep]
        c = g.heard[i] ? Math.max(deep<3 ? 1 : 0,Math.min(15,Math.round(base[deep]+12*v+(grain-.5)*(deep>1 ? 2.4 : 1)*(.4+v)))) : 0
      } else c = WATER+(g.heard[i] ? 1+(grit[i]>.97 ? 1 : 0) : 0)
    }
    art.plot(vx,vy,c)
  }

  // The rings. One coverage byte per cell, from the distance field itself.
  sound.mask.fill(0)
  if (g.waves.length) for (let row=0;row<h;row++) for (let col=0;col<w;col++) {
    const x = col+cam.x, y = row*2+cam.y
    if (x<0 || y<0 || x>=W || y>=H) continue
    let best = 0, kind
    for (const wave of g.waves) {
      const d = wave.dist[y*W+x]
      if (d===FAR) continue
      const behind = wave.r-d/2, width = wave.kind==='thrust' ? 2.4 : 7
      if (behind<0 || behind>=width) continue
      const v = (1-behind/width)*wave.power*Math.max(.5,1-wave.r/wave.reach)
      if (v>best) { best = v; kind = wave.kind }
    }
    if (!best) continue
    sound.mask[row*w+col] = Math.round(TINT*Math.min(1,best*1.5))
    sound.frame.set(col,row,'█',waveColor[kind],waveColor[kind],0)
  }

  beam.mask.fill(0)
  const glow = (x,y,r,color,power)=>{
    for (let j=-r;j<=r;j++) for (let i=-r;i<=r;i++) {
      const col = Math.round(x)+i-cam.x, row = Math.floor((Math.round(y)+j-cam.y)/2), t = 1-Math.hypot(i,j)/r
      if (t<=0 || col<0 || row<0 || col>=w || row>=h) continue
      const at = row*w+col, v = Math.round(TINT*t*power)
      if (v>beam.mask[at]) { beam.mask[at] = v; beam.frame.set(col,row,'█',color,color,0) }
    }
  }

  if (g.lamp) for (let row=0;row<h;row++) for (let col=0;col<w;col++) {
    const x = col+cam.x, y = row*2+cam.y
    if (x<0 || y<0 || x>=W || y>=H-1) continue
    const v = Math.max(g.light[y*W+x],g.light[(y+1)*W+x])
    if (v<2 || solid[y*W+x]) continue
    beam.mask[row*w+col] = Math.round(TINT*.8*v/255)
    beam.frame.set(col,row,'█',LAMP,LAMP,0)
  }

  // The simulation and the sonar continue. Only decorative pulses stand still.
  const motion = still ? 0 : g.time
  for (const t of g.things) {
    const age = t.seen ? g.time-t.seen.at : 99, fixed = ['tape','cell','bell','merrow','wreck'].includes(t.kind) || (t.kind==='mimic' && t.state==='wait')
    let b = t.seen ? Math.max(fixed ? .42 : 0,1-age/3.4)*Math.max(.7,t.seen.power) : 0
    const at = t.seen ?? t
    if (t.kind==='jelly') {
      const near = Math.hypot(t.x-g.x,t.y-g.y)<32 && g.heard[Math.round(t.y)*W+Math.round(t.x)]
      if (near) { glow(t.x,t.y,8,RGB(150,70,240),.75); sprite(plot,sprites.jelly,t.x,t.y,.75) }
      else if (b>.05) sprite(plot,sprites.jelly,at.x,at.y,b)
      continue
    }
    if (b<=.05) continue
    if (t.kind==='eel') eel(plot,at.x,at.y,t.dir ?? 1,motion,b)
    else if (t.kind==='warden') warden(plot,at.x,at.y,t.dir ?? 1,motion,b)
    else sprite(plot,sprites[t.kind==='mimic' ? 'tape' : t.kind],at.x,at.y,b*(fixed ? .8+.2*Math.sin(motion*3) : 1))
    if (t.kind==='bell' || t.kind==='merrow') glow(at.x,at.y,11,RGB(40,200,130),b*.6)
    if (t.kind==='tape' || t.kind==='mimic') glow(at.x,at.y,5,RGB(255,170,50),b*.5)
  }
  for (const o of g.others.values()) {
    const b = 1-(g.time-o.lit)/4
    if (b>0) { sprite(plot,sprites.other,o.x,o.y,b); glow(o.x,o.y,8,RGB(255,130,50),b*.6) }
  }
  if (g.course && (still || Math.floor(g.time*4)%2)) for (const [i,j] of [[0,0],[-1,0],[1,0],[0,1],[0,-1]])
    plot(Math.round(g.course.x)+i,Math.round(g.course.y)+j,AMBER+3)
  if (aim) for (let k=2;k<9;k++) plot(Math.round(g.x+aim.x*k/8),Math.round(g.y+aim.y*k/8),AMBER+6)
  if (g.phase!=='dead') {
    const protectedHull = still ? .75 : Math.floor(g.time*10)%2 ? .35 : 1
    sprite(plot,sprites.boat,g.x,g.y,g.safe>g.time ? protectedHull : 1,g.face<0)
    if (g.noise>9 && (still || g.time%.2<.1)) plot(Math.round(g.x)-g.face*4,Math.round(g.y),HULL+4)
    if (!g.lamp) glow(g.x,g.y,7,RGB(60,120,140),.4)
  }
}

// Dialogs dim the water through its palette. A translucent Layer would mix
// each block with the invisible ink of the blank cell beneath it, and gray.
/** The water. Four composited surfaces over one distance field. */
export function Sea({g,classic,dim=false,still=false,beat=0,aim,describe,onPointer,onDrag,onKey}) {
  const {cols:w,rows:h} = useContainerSize()
  const layers = useMemo(()=>w>1 && h>1 ? buffers(w,h) : null,[w,h])
  const colors = useMemo(()=>palette(g.level,classic,dim),[g.level,classic,dim])
  if (!layers) return null
  paintSea(g,layers,w,h,aim,still)
  const {art,sound,beam,edge} = layers
  return <Layer w={w} h={h} bg={0}>
    <Surface id="sea" frame={art.frame} palette={colors} focusable autoFocus
      w={w} h={h} accessibleLabel="Sea" describe={describe}
      onPointer={e=>onPointer(e,camera(g,w,h))} onDrag={onDrag ? e=>onDrag(e,camera(g,w,h)) : undefined} onKey={onKey} />
    <Surface zIndex={1} frame={beam.frame} mask={beam.mask} blend="screen" opacity={dim ? .4 : 1} pointerEvents="none" decorative />
    <Surface zIndex={2} frame={sound.frame} mask={sound.mask} blend="add" opacity={dim ? .4 : 1} pointerEvents="none" decorative />
    {g.dread>.03 && !dim && <Surface zIndex={3} frame={edge.frame} mask={edge.mask} blend="screen"
      opacity={Math.min(1,g.dread*(.55+.45*beat))} pointerEvents="none" decorative />}
  </Layer>
}

// TAF running inside the page: the same app function, a TerminalSession and a
// cell transport that paints to a canvas. No server.
import {EventEmitter} from 'node:events'
import {runApp} from '@lowtolerance/taf/runtime'
import {TerminalSession} from '@lowtolerance/taf/session'
import {createSettings} from '@lowtolerance/taf/settings'
import {createReader} from '@lowtolerance/taf/ui/semantics'
import {defineBank} from '@lowtolerance/taf-audio/bank'
import {createPageAudio} from '@lowtolerance/taf-audio/web/page'
import soundings, {sounds} from '../dist/app.js'

const $ = id=>document.getElementById(id)
const canvas = $('screen'), ctx = canvas.getContext('2d',{alpha:false}), stage = $('stage')
const base16 = ['#020306','#c4473f','#3da66b','#c08a3a','#2f5f8f','#a05fd0','#2b93a6','#b9c6cc','#5f7480','#ff5f52','#6effb0','#ffc85a','#5f93d8','#d08aff','#7fe9f7','#ffffff']
const ink = (c,other)=>c<0 ? other : c<16 ? base16[c] : c<256 ? '#888' : '#'+(c&0xffffff).toString(16).padStart(6,'0')

let frame, painted, queued = false, cw = 9, ch = 18, dpr = 1
const wire = Object.assign(new EventEmitter(),{
  cells:true, cols:80, rows:25, closed:false,
  reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,
  // One frame in flight. The session keeps only the newest while we paint.
  write(next) { frame = next; if (!queued) { queued = true; requestAnimationFrame(paint) } return false },
  close() { this.closed = true; this.emit('close') },
})

const blocks = {'█':[0,0,1,1],'▀':[0,0,1,.5],'▄':[0,.5,1,.5],'▌':[0,0,.5,1],'▐':[.5,0,.5,1],'■':[.12,.3,.76,.44],'·':[.4,.46,.2,.1],'∙':[.38,.44,.24,.12],'_':[0,.88,1,.08]}
const lines = {'─':'lr','│':'tb','┌':'rb','┐':'lb','└':'rt','┘':'lt','═':'lr','║':'tb','╔':'rb','╗':'lb','╚':'rt','╝':'lt'}
function paint() {
  queued = false
  if (!frame) return
  const {cols,rows} = frame, fresh = !painted || painted.cols!==cols || painted.rows!==rows
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  let font
  for (let i=0;i<frame.ch.length;i++) {
    const g = frame.ch[i], f = frame.fg[i], b = frame.bg[i], a = frame.at[i]
    if (!fresh && painted.ch[i]===g && painted.fg[i]===f && painted.bg[i]===b && painted.at[i]===a) continue
    if (g==='') continue
    const c = i%cols, r = (i-c)/cols, x = Math.round(c*cw), y = Math.round(r*ch)
    const w = Math.round((c+1)*cw)-x, h = Math.round((r+1)*ch)-y
    ctx.fillStyle = ink(b,base16[0]); ctx.fillRect(x,y,w,h)
    if (g===' ') continue
    ctx.fillStyle = ink(f,base16[7])
    const block = blocks[g]
    if (block) { const top = Math.round(block[1]*h); ctx.fillRect(x+block[0]*w,y+top,Math.ceil(block[2]*w),block[3]===.5 ? h-(block[1] ? top : h-Math.round(h/2)) : Math.max(1,Math.round(block[3]*h))); continue }
    const edge = lines[g]
    if (edge) {
      const n = Math.max(1,Math.round(dpr)), mx = x+(w>>1), my = y+(h>>1), gap = '═║╔╗╚╝'.includes(g) ? [-2*n,n] : [0]
      for (const o of gap) for (const side of edge) {
        if (side==='l') ctx.fillRect(x,my+o,mx-x+n+Math.abs(o),n)
        if (side==='r') ctx.fillRect(mx-Math.abs(o),my+o,x+w-mx+Math.abs(o),n)
        if (side==='t') ctx.fillRect(mx+o,y,n,my-y+n+Math.abs(o))
        if (side==='b') ctx.fillRect(mx+o,my-Math.abs(o),n,y+h-my+Math.abs(o))
      }
      continue
    }
    const want = (a&1 ? '600 ' : '500 ')+Math.round(ch*.74)+'px "IBM Plex Mono", Menlo, Consolas, monospace'
    if (want!==font) ctx.font = font = want
    ctx.fillText(g,x+w/2,y+h/2+ch*.03)
  }
  painted = frame
  setTimeout(()=>wire.emit('drain'),0)
}

function fit() {
  const box = stage.getBoundingClientRect()
  if (box.width<10 || box.height<10) return
  dpr = Math.min(3,devicePixelRatio||1)
  const want = box.width<560 ? Math.max(8,box.width/42) : Math.max(9,Math.min(13,box.width/104))
  const cols = Math.max(36,Math.min(132,Math.floor(box.width/want)))
  const rows = Math.max(14,Math.min(56,Math.floor(box.height/(box.width/cols*1.95))))
  canvas.width = Math.round(box.width*dpr); canvas.height = Math.round(box.height*dpr)
  cw = canvas.width/cols; ch = canvas.height/rows
  painted = undefined
  if (cols!==wire.cols || rows!==wire.rows) { wire.cols = cols; wire.rows = rows; wire.emit('resize',{cols,rows}) }
  else if (frame && !queued) { queued = true; requestAnimationFrame(paint) }
}

// Audio needs a gesture. Until then the engine keeps silent time.
let audio
try { audio = createPageAudio({bank:defineBank(sounds)}) } catch (error) { console.warn('Silent:',error.message) }
const wake = ()=>{ if (audio && !audio.running) audio.start() }

const send = key=>{ wake(); wire.emit('key',key) }
const names = {ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Enter:'enter',Escape:'escape',Tab:'tab',Backspace:'backspace',Home:'home',End:'end'}
canvas.addEventListener('keydown',e=>{
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const name = names[e.key]
  if (name) send(e.key==='Tab' && e.shiftKey ? {name:'backtab',shift:true} : {name})
  else if ([...e.key].length===1) send({name:'char',ch:e.key})
  else return
  e.preventDefault()
})

let held
const cell = e=>{
  const r = canvas.getBoundingClientRect()
  return {col:Math.max(0,Math.min(wire.cols-1,Math.floor((e.clientX-r.left)/r.width*wire.cols))),row:Math.max(0,Math.min(wire.rows-1,Math.floor((e.clientY-r.top)/r.height*wire.rows)))}
}
const point = (action,at,extra)=>frame?.pointerRevision && wire.emit('pointer',{kind:'pointer',action,...at,revision:frame.pointerRevision,button:0,deltaRows:0,shift:false,ctrl:false,alt:false,...extra})
canvas.addEventListener('pointerdown',e=>{
  if (e.button) return
  wake(); canvas.focus({preventScroll:true})
  held = cell(e); held.from = {x:e.clientX,y:e.clientY}; held.revision = frame?.pointerRevision
  canvas.setPointerCapture(e.pointerId)
  point('press',{col:held.col,row:held.row})
  e.preventDefault()
})
canvas.addEventListener('pointermove',e=>{
  if (!held || (!held.moved && Math.hypot(e.clientX-held.from.x,e.clientY-held.from.y)<14)) return
  const at = cell(e)
  if (at.col===held.col && at.row===held.row) return
  held.moved = true; held.col = at.col; held.row = at.row
  if (frame?.pointerDrag) point('move',at)
})
const lift = e=>{ if (!held) return; point('release',{col:held.col,row:held.row}); held = undefined }
canvas.addEventListener('pointerup',lift)
canvas.addEventListener('pointercancel',()=>{ if (held && frame?.pointerDrag) point('cancel',{col:held.col,row:held.row}); held = undefined })

// The console below the screen sends ordinary TAF keys.
for (const button of document.querySelectorAll('[data-key],[data-ch]')) {
  const {key,ch:char} = button.dataset, press = ()=>send(char ? {name:'char',ch:char} : {name:key})
  let timer
  const stop = ()=>{ clearInterval(timer); timer = undefined; button.classList.remove('down') }
  button.addEventListener('pointerdown',e=>{
    e.preventDefault(); press(); button.classList.add('down')
    clearInterval(timer)
    if (key) timer = setInterval(press,230)
  })
  for (const type of ['pointerup','pointercancel','pointerleave']) button.addEventListener(type,stop)
  button.addEventListener('click',e=>{ if (e.detail===0) press() })
}

const adapter = {
  load(key) { try { return localStorage.getItem('soundings:'+key) ?? undefined } catch { return undefined } },
  save(key,before,value) {
    if (this.load(key)!==before) return false
    try { localStorage.setItem('soundings:'+key,value); return true } catch { return false }
  },
}
const read = createReader()
const session = new TerminalSession(wire,{mouse:true,onSemantics(items) {
  const {text,announcement} = read(items)
  // The big button pings in the water and selects everywhere else.
  const sea = items.some(i=>i.role==='surface' && i.label!=='' && i.focused), es = items.some(i=>i.language==='es')
  const words = es ? ['Ping','Elegir','Foco','Boya'] : ['Ping','Select','Lamp','Buoy']
  if ($('ping').textContent!==words[sea ? 0 : 1]) $('ping').textContent = words[sea ? 0 : 1]
  $('lamp').textContent = words[2]; $('buoy').textContent = words[3]
  if ($('reading').textContent!==text) $('reading').textContent = text
  if (announcement) $('live').textContent = announcement
}})
new ResizeObserver(fit).observe(stage)
fit()
document.fonts?.load('500 16px "IBM Plex Mono"').then(()=>{ painted = undefined; fit() }).catch(()=>{})
canvas.focus({preventScroll:true})
runApp(session,soundings,{
  page:true, probe:globalThis.__probe, audio:audio?.service, away:()=>document.hidden,
  locale:navigator.language,
  data:createSettings({adapter}).open({tenant:'page',app:'soundings',user:'diver',kind:'data'}),
}).catch(error=>{ $('live').textContent = 'Soundings stopped: '+error.message; console.error(error) })

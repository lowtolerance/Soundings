import {
  AudioProvider, Button, Column, Container, LocaleProvider, Panel, Row, Status, Text, Timeline,
  createTheme, runView, themes, useAudio, useCue, useEffect, useRef,
} from '@lowtolerance/taf'
import {createLocale} from '@lowtolerance/taf/locale'
import {createGame, depths, STEP_MS} from './game.js'
import {fits} from './trench.js'
import {Sea} from './sea.js'
import {Bell, End, Help, Merrow, Tape, Title, usePhrases} from './screens.js'
import {catalogs, phrases} from './text.js'

export {sounds} from './sounds.js'
export const topics = {noise:'soundings.noise.v1',loss:'soundings.loss.v1',feed:'soundings.feed.v1'}

const theme = createTheme({button:{fg:14,bg:0},focus:{fg:0,bg:14},status:{fg:15,bg:0},base:{fg:7,bg:0}},themes.ocean)
const wipe = {id:'arrival',tracks:[{target:'sea',transition:'wipe',durationMs:900}]}
const sizes = {side:{minCols:104,minRows:18},short:{maxRows:15}}
const moves = {up:[0,-1],down:[0,1],left:[-1,0],right:[1,0],w:[0,-1],s:[0,1],a:[-1,0],d:[1,0]}

/** Today's trench is the same rock for every caller, everywhere. */
export const today = (date=new Date())=>date.getUTCFullYear()*10000+(date.getUTCMonth()+1)*100+date.getUTCDate()

// Plays whatever the last steps produced, after the frame that shows it.
function Sounds({g,wanted,channels}) {
  const audio = useAudio(), heart = useRef(0)
  const music = useCue('deep',{channel:'music',state:wanted && channels?.music !== false ? 'playing' : 'stopped'})
  useCue('drone',{channel:'ambience',state:wanted && channels?.ambience !== false ? 'playing' : 'stopped'})
  const chase = useCue('hunt',{channel:'music',state:wanted && channels?.music !== false && g?.phase==='dive' && g.dread>.12 ? 'playing' : 'stopped'})
  useEffect(()=>{
    if (!g) return
    for (const e of g.events) if (wanted && channels?.effects!==false && !channels?.blocked && e.type==='sound') audio.play(e.id,{gain:e.gain,pan:e.pan})
    g.events = g.events.filter(e=>e.type!=='sound')
    music?.adjust?.({gain:1-.7*g.dread})
    chase?.adjust?.({gain:.35+.65*g.dread})
    // The red at the edge of the screen beats on the tracker's own kick.
    const at = chase?.position
    if (at?.hits?.[5]) heart.current = g.time
    g.beat = at ? Math.max(0,1-(g.time-heart.current)*3) : undefined
  })
  return null
}

const bar = (value,max,w)=>{
  const n = Math.max(0,Math.min(w,Math.ceil(value/max*w-.01)))
  return '■'.repeat(n)+'·'.repeat(w-n)
}
function Gauges({g,cols}) {
  const {text} = usePhrases(), roomy = cols>=64, w = roomy ? 10 : 5
  const dark = g.cell<=0, noisy = g.noise>40
  return <Row h={1} gap={roomy ? 2 : 1}>
    <Text h={1} w={text('hull').length+2+g.maxHull} fg={g.hull<3 ? 9 : 7}>{' '+text('hull')+' '+bar(g.hull,g.maxHull,g.maxHull)}</Text>
    <Text h={1} w={text(dark ? 'air' : 'cell').length+1+w} fg={dark || g.cell<20 ? 9 : 10}>{text(dark ? 'air' : 'cell')+' '+bar(dark ? g.air : g.cell,dark ? 45 : 100,w)}</Text>
    <Text h={1} w={text('noise').length+1+w} fg={noisy ? 9 : g.noise>9 ? 11 : 3}>{text('noise')+' '+bar(g.noise<9 ? 0 : g.noise,100,w)}</Text>
    {roomy && <Text h={1} grow={1} align="end" fg={11}>{text('value',{n:g.value})+' '}</Text>}
  </Row>
}

// Two rows on a narrow screen. The status names the whole line for a reader.
function Message({value,cols,fg}) {
  const w = cols-2, narrow = cols<64
  let cut = value.length
  if (narrow && cut>w) { cut = value.lastIndexOf(' ',w); if (cut<1) cut = w }
  return <Column h={narrow ? 2 : 1}>
    <Status h={1} fg={fg} bg={0} accessibleLabel={value||undefined}>{' '+value.slice(0,cut)}</Status>
    {narrow && <Text h={1} fg={fg} decorative overflow="ellipsis">{value.slice(cut)||' '}</Text>}
  </Column>
}

function words(locale,message,limit) {
  const {text} = locale
  if (!message) return ''
  const {key,values} = message
  if (key==='report') {
    const list = values.contacts.slice(0,limit).map(c=>contact(text,c)).join(', ')
    return text(list ? 'report' : 'report.none',{list:list[0]?.toUpperCase()+list.slice(1),way:text('dir.'+values.way)})
  }
  return text(key,{...values,...(values.dir!==undefined && {dir:text('dir.'+values.dir)})})
}
const contact = (text,c)=>`${text('kind.'+c.kind)} ${text('dir.'+c.dir)} ${c.dist}`

function Side({g}) {
  const {text} = usePhrases()
  return <Column grow={1}>
    <Panel h={9} title={text('contacts')} kind="single" fg={6}>
      <Column>{g.contacts.length ? g.contacts.slice(0,7).map((c,i)=>
        <Text key={i} h={1} fg={c.kind==='tape' || c.kind==='wreck' ? 11 : c.kind==='bell' || c.kind==='cell' || c.kind==='merrow' ? 10 : c.kind==='jelly' ? 13 : 9} overflow="ellipsis">{contact(text,c)}</Text>)
        : <Text h={1} fg={8}>{text('nothing')}</Text>}</Column>
    </Panel>
    {g.tapes.length>0 && <Panel grow={1} title="Merrow" kind="single" fg={6}>
      <Column gap={1}>{g.tapes.slice(-2).map(log=><Text key={log} wrap="word" fg={3}>{text('log.'+log)}</Text>)}</Column>
    </Panel>}
  </Column>
}

// Only contacts the last ping has revealed, and tapes found on this dive.
// Keep the same pages on resize. Each contact gets two rows even at 36x14.
function DiveLog({g,app,act,cols,rows}) {
  const {text} = usePhrases()
  const sonar = Math.max(1,Math.ceil(g.contacts.length/3))
  const page = app.logPage, total = sonar+g.tapes.length
  const tape = g.tapes[page-sonar], entries = g.contacts.slice(page*3,page*3+3)
  const title = tape ? text('tapeshort',{n:(Number(tape[0])-1)*2+(tape[1]==='a' ? 1 : 2)}) : text('contacts')
  return <Column h={rows} w={cols} align="center" justify="center">
    <Status h={1} fg={11} align="center">{text('paused')}</Status>
    <Text h={1} fg={15} align="center">{text('feed',{depth:depths[g.level-1]+Math.round(g.y),hull:g.hull,pings:g.pings})}</Text>
    <Panel h={10} w={Math.min(68,cols)} title={title+'  '+(page+1)+'/'+total} fg={6} kind="single">
      <Column>
        {tape ? <Text wrap="word" h={8} fg={11}>{text('log.'+tape)}</Text> :
          entries.length ? entries.map((c,i)=><Text h={2} key={i} wrap="word" fg={14}>{contact(text,c)}</Text>) :
          <Text h={4} fg={7} wrap="word">{text('nothing')+'   '+text('help.brief')}</Text>}
      </Column>
    </Panel>
    <Row h={1} w={cols} justify="center" gap={1}>
      {total>1 && <Button id="older" accessibleLabel={text('prev')} onActivate={()=>act.page(-1)}>{'<'}</Button>}
      <Button id="resume" autoFocus onActivate={act.resume}>{text('resume')}</Button>
      {total>1 && <Button id="newer" accessibleLabel={text('next')} onActivate={()=>act.page(1)}>{'>'}</Button>}
    </Row>
    <Text h={1} fg={6} align="center">{total>1 ? text('browse') : text('value',{n:g.value})}</Text>
  </Column>
}

function Dive({g,ctx,app,act,modal}) {
  const locale = usePhrases(), {text} = locale, {cols,rows} = ctx
  const still = app.still || app.turns
  const beat = still ? .5 : g.beat ?? Math.max(0,Math.sin(g.time*7))
  const fresh = g.message && (app.turns || g.time-g.message.at<7)
  const drag = ctx.drag?.target==='sea' ? ctx.drag : undefined
  const aim = drag && {x:drag.col-drag.startCol,y:(drag.row-drag.startRow)*2}
  const label = (key,word)=>cols>=52 ? key+' '+word : word
  return <Container w={cols} h={rows} breakpoints={sizes}>
    <Column grow={1}>
      <Row h={1}>
        <Text h={1} grow={1} fg={15}>{' '+text('name.'+g.level)+'   '+text('depth',{n:depths[g.level-1]+Math.round(g.y)})}</Text>
        <Text h={1} w={cols>=52 ? 40 : 14} align="end" fg={app.paused ? 11 : 8}>{(app.paused ? text('paused') : cols>=80 ? text('keys') : text('value',{n:g.value}))+' '}</Text>
      </Row>
      <Row grow={1}>
        <Container grow={1}>
          <Timeline spec={wipe} revision={g.revision}>
            <Sea g={g} classic={app.classic} dim={modal} still={still} beat={beat} aim={aim}
              describe={()=>describe(g,locale)} onPointer={act.pointer} onDrag={app.drag ? act.drag : undefined} onKey={act.key} />
          </Timeline>
        </Container>
        <Column w={0} hidden responsive={{side:{w:30,hidden:false}}}><Side g={g} /></Column>
      </Row>
      <Message value={fresh ? words(locale,g.message,cols<64 ? 2 : 3) : ''} cols={cols} fg={g.dread>.3 ? 9 : 14} />
      <Gauges g={g} cols={cols} />
      <Row h={1} gap={1} justify="center">
        <Button id="ping" accessibleLabel={text('ping')} onActivate={act.ping}>{label('SPACE',text('ping'))}</Button>
        <Button id="lamp" accessibleLabel={text('lamp')} onActivate={act.lamp}>{label('F',text(g.lamp ? 'dim' : 'lamp'))}</Button>
        <Button id="buoy" accessibleLabel={text('buoys',{n:g.buoys})} onActivate={act.buoy}>{label('B',text('buoys',{n:g.buoys}))}</Button>
        <Button id="quit" accessibleLabel={text('menu')} onActivate={act.quit}>{label('ESC',text('menu'))}</Button>
      </Row>
    </Column>
  </Container>
}

// What a listener needs: where the water is, and what answered last.
function describe(g,{text}) {
  const dirs = [[8,0],[6,6],[0,7],[-6,6],[-8,0],[-6,-6],[0,-7],[6,-6]]
    .flatMap(([x,y],i)=>fits(g.map.solid,g.x+x,g.y+y) && fits(g.map.solid,g.x+x/2,g.y+y/2) ? [text('dir.'+i)] : [])
  const near = g.dread>.2 ? text('hunted') : g.contacts.length ? g.contacts.slice(0,4).map(c=>contact(text,c)).join(', ') : text('clear')
  return text('view',{name:text('name.'+g.level),depth:depths[g.level-1]+Math.round(g.y),hull:g.hull,cell:Math.round(g.cell),
    open:dirs.length ? text('open',{dirs:dirs.join(', ')}) : text('shut'),list:near})
}

/** @param {any} ui */
export default function soundings(ui,{seed}={}) {
  const services = ui.services ?? {}, port = services.interop, store = services.data
  const caps = ui.capabilities
  const plain = !!caps?.plain || services.plain===true
  const pointer = !plain && (caps?.pointer ?? true)
  const roll = services.random ?? Math.random
  const app = {
    screen:'title', g:null, turns:plain, drag:pointer && (caps?.drag ?? true), paused:false, logPage:null, still:false, classic:false, locale:null,
    last:null, since:0, phase:'', record:false, sound:true, random:false,
    save:{best:0,dives:0,tapes:[],...(store?.read().data ?? {})},
  }
  const setLocale = tag=>{
    app.locale = createLocale({locale:tag,catalogs})
    app.text = phrases(app.locale).text
  }
  setLocale(/^es/i.test(services.locale ?? '') ? 'es' : 'en')
  let offers, view, line, refresh = ()=>{}

  function start(random) {
    app.random = random
    app.seed = seed ?? (random ? 1+Math.floor(roll()*2e9) : today())
    app.g = createGame({seed:app.seed,random:roll})
    Object.assign(app,{screen:'dive',paused:false,phase:'dive',record:false})
    listenIn(null)
    if (port) {
      port.enter()
      line?.close()
      line = port.shareView?.(topics.feed,'Dive',{ttlMs:60000})
    }
  }
  function remember() {
    const g = app.g, won = g.phase!=='dead'
    app.record = won && g.value>app.save.best
    const change = old=>{
      const was = {best:0,dives:0,tapes:[],...old}
      return {best:Math.max(was.best,won ? g.value : 0),dives:was.dives+1,tapes:[...new Set([...was.tapes,...g.tapes])].sort()}
    }
    app.save = change(app.save)
    try { store?.update(1,change) } catch { /* A full or closed store never costs anyone the ending. */ }
  }

  // The hub. A ping crosses to every boat in the same trench, wakes what is
  // near it over there, and lights a silhouette where it was sent.
  function listenIn(offer) {
    view?.handle.close()
    view = undefined
    if (offer) try {
      const handle = port.openView(offer.view.token,'pip',()=>refresh())
      if (handle) view = {user:offer.user,handle}
    } catch { /* The host may have withdrawn spectator access. */ }
  }
  // Read on paint. A revoked view sends one final invalidation without data.
  function feed() {
    const lines = view?.handle.read()?.lines
    return lines ? {user:view.user,line:lines[0]} : null
  }
  const numbers = (value,n)=>{ const out = value.split(' ').map(Number); return out.length===n && out.every(Number.isInteger) ? out : null }
  if (port) {
    port.subscribe(topics.noise,e=>{
      const n = numbers(e.text,4)
      if (n && app.g && n[0]===app.seed) app.g.hear(e.user,n[1],n[2],n[3])
    })
    port.subscribe(topics.loss,e=>{
      const n = numbers(e.text,5)
      if (!n || !app.g || n[0]!==app.seed || n[4]<0 || n[4]>3000) return
      app.g.wreck({user:e.user,level:n[1],x:n[2],y:n[3],value:n[4]})
      app.g.message = {key:'wreckof',values:{name:e.user,n:depths[n[1]-1]},at:app.g.time}
      refresh()
    })
    port.subscribe(topics.feed,e=>{
      if (!e.view?.modes.includes('pip')) return
      offers = {user:e.user,view:e.view}
      if (app.g?.phase==='dead') { listenIn(offers); refresh() }
    })
  }

  function advance(ms) {
    const g = app.g
    if (g && app.screen==='dive' && !app.paused && !services.away?.()) for (let n=0;n<ms;n+=STEP_MS) g.step()
    settle()
  }
  function settle() {
    const g = app.g
    if (!g) return
    for (const e of g.events) if (port) {
      if (e.type==='noise') port.publish(topics.noise,[app.seed,e.level,e.x,e.y].join(' '))
      if (e.type==='dead') port.publish(topics.loss,[app.seed,e.level,e.x,e.y,e.value].join(' '))
    }
    g.events = g.events.filter(e=>e.type==='sound')
    if (g.phase!==app.phase) {
      app.phase = g.phase
      app.since = app.clock ?? 0
      if (['dead','surfaced','answered','left'].includes(g.phase)) {
        remember()
        line?.close()
        line = undefined
        if (g.phase==='dead' && offers) listenIn(offers)
      }
    }
    if (line && !(app.fed>g.time-1 && app.fed<=g.time)) {
      app.fed = g.time
      line.update([app.text('feed',{depth:depths[g.level-1]+Math.round(g.y),hull:g.hull,pings:g.pings})])
      port.renew()
    }
  }
  /** In still water a key buys a fixed slice of time. */
  const spend = ms=>{ if (app.turns) advance(ms) }

  const pageCount = ()=>Math.max(1,Math.ceil(app.g.contacts.length/3))+app.g.tapes.length
  const act = {
    review() { app.logPage = 0; app.paused = true },
    resume() { app.logPage = null; app.paused = false; app.last = null },
    page(delta) {
      const count = pageCount()
      app.logPage = (app.logPage+delta+count)%count
    },
    ping() { app.g.ping(); spend(1500) },
    lamp() { app.g.toggleLamp(); spend(200) },
    buoy() { app.g.throwBuoy(app.g.face,.3); spend(900) },
    async quit() {
      if (!app.g || app.screen!=='dive') return
      app.paused = true
      const {text} = app
      if (await app.ctx.confirm(text('quit'),{accept:text('yes'),cancel:text('no'),title:text('title')})) { app.screen = 'title'; app.g = null; line?.close(); line = undefined; port?.leave() }
      app.paused = false
    },
    pointer(e,cam) {
      if (e.action==='wheel') return false
      app.g.steer(e.col+cam.x,e.row*2+1+cam.y)
      spend(900)
    },
    drag(e,cam) {
      if (e.action!=='end') return
      const dx = e.col-e.startCol, dy = (e.row-e.startRow)*2
      if (Math.hypot(e.startCol+cam.x-app.g.x,e.startRow*2+cam.y-app.g.y)<9 && Math.hypot(dx,dy)>4) {
        app.g.throwBuoy(dx,dy,Math.min(1,Math.hypot(dx,dy)/40))
        spend(900)
      } else app.g.steer(e.col+cam.x,e.row*2+1+cam.y)
    },
    key(event) {
      const {key} = event, name = key.name==='char' ? key.ch.toLowerCase() : key.name, g = app.g
      if (!g || g.phase!=='dive') return
      const handled = ()=>event.preventDefault()
      if (name==='p' && !app.paused) { act.review(); return handled() }
      if (app.paused) return
      if (moves[name]) { g.push(...moves[name]); spend(500); return handled() }
      if (name===' ' || name==='enter') { act.ping(); return handled() }
      if (name==='f') { act.lamp(); return handled() }
      if (name==='b') { act.buoy(); return handled() }
      if (name==='x') { g.brake(); spend(300); return handled() }
      if (name==='.') { spend(1000); return handled() }
    },
  }

  function render(ctx) {
    const {cols,rows,exit,motion} = ctx, clock = Math.round(ctx.animationMs)
    refresh = ctx.invalidate
    app.ctx = ctx
    app.clock = clock
    app.classic = ctx.encoding==='cp437' || caps?.color===16
    const channels = ui.capabilities?.audio
    const available = !plain && !!services.audio && (channels?.supported ?? true)
    app.still = motion.mode!=='full'
    const elapsed = app.last===null ? 0 : clock-app.last
    // Do not spend oxygen or send a command while the play area is hidden.
    app.small = cols<36 || rows<14
    if (app.small) { app.last = null; return <Text wrap="word">{app.text('small',{cols:36,rows:14})}</Text> }
    if (app.last===null || app.turns || app.screen!=='dive' || app.paused || elapsed>=STEP_MS) {
      const run = Math.min(1000,Math.floor(elapsed/STEP_MS)*STEP_MS)
      app.last = app.last===null ? clock : app.last+Math.floor(elapsed/STEP_MS)*STEP_MS
      if (!app.turns) advance(run)
    }
    settle()
    const {text} = app, g = app.g
    const items = [
      {id:'daily',label:text('menu.daily'),act:()=>start(false)},
      {id:'random',label:text('menu.random'),act:()=>start(true)},
      {id:'howto',label:text('menu.help'),act:()=>{ app.screen = 'help' }},
      {id:'still',label:text('menu.still',{state:text(app.turns ? 'on' : 'off')}),act:()=>{ app.turns = plain || !app.turns }},
      ...(available ? [{id:'sound',label:text('menu.sound',{state:text(app.sound ? 'on' : 'off')}),act:()=>{ app.sound = !app.sound; services.audio?.mute(!app.sound) }}] : []),
      {id:'language',label:text('menu.language'),act:()=>setLocale(app.locale.locale==='es' ? 'en' : 'es')},
      ...(services.page ? [] : [{id:'leavegame',label:text('menu.quit'),act:()=>exit()}]),
    ]
    const timing = {ms:clock,since:app.since,still:app.still || app.turns,cols,rows}
    const modal = g && g.phase!=='dive'
    // A dialog can open under a hand that is still pinging. Give it a beat.
    const go = fn=>()=>{ if (!app.turns && clock-app.since<450) return; fn(); settle() }
    return <AudioProvider value={services.audio}><LocaleProvider value={app.locale}>
      <Column w={cols} h={rows} language={app.locale.locale}>
        {app.screen!=='dive' && <Title {...timing} classic={app.classic} save={app.save} port={port} items={items} />}
        {app.logPage!==null && <DiveLog g={g} app={app} act={act} cols={cols} rows={rows} />}
        {app.screen==='dive' && app.logPage===null && <Dive g={g} ctx={ctx} app={app} act={act} modal={modal} />}
      </Column>
      {app.screen==='help' && <Help cols={cols} rows={rows} turns={app.turns} pointer={pointer} drag={app.drag} done={()=>{ app.screen = 'title' }} />}
      {app.screen==='dive' && g.phase==='tape' && <Tape key={g.tape} log={g.tape} {...timing} done={go(g.resume)} />}
      {app.screen==='dive' && g.phase==='bell' && <Bell g={g} {...timing} up={go(g.surface)} down={kind=>go(()=>g.descend(kind))()} stay={go(g.resume)} />}
      {app.screen==='dive' && g.phase==='merrow' && <Merrow g={g} {...timing} finish={answer=>go(()=>g.finish(answer))()} />}
      {app.screen==='dive' && ['dead','surfaced','answered','left'].includes(g.phase) && <End g={g} {...timing} record={app.record} feed={feed()}
        again={go(()=>start(app.random))} home={go(()=>{ listenIn(null); app.screen = 'title'; app.g = null; port?.leave() })} />}
      <Sounds g={g} channels={channels} wanted={available && app.sound && !channels?.muted} />
    </LocaleProvider></AudioProvider>
  }

  services.probe?.(app)

  return runView(ui,render,{
    pointer, theme, tickMs:80, motion:{fps:12,...(services.still && {mode:'reduced'})},
    async onKey(event,ctx) {
      const {key} = event, name = key.name==='char' ? key.ch.toLowerCase() : key.name
      if (app.small) {
        if (!services.page && (name==='q' || name==='escape')) ctx.exit()
        return
      }
      if (app.logPage!==null) {
        if (name==='p' || name==='escape') act.resume()
        else if (name==='left' || name==='up' || name==='pageup') act.page(-1)
        else if (name==='right' || name==='down' || name==='pagedown') act.page(1)
        return
      }
      if (app.screen==='dive') return name==='escape' || name==='q' ? act.quit() : act.key(event)
      if (name==='l') setLocale(app.locale.locale==='es' ? 'en' : 'es')
      if ((name==='q' || name==='escape') && !services.page) ctx.exit()
    },
  }).finally(()=>{ listenIn(null); line?.close() })
}

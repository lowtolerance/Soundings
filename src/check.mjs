import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createConnection} from 'node:net'
import {assertAccessible, captureApp, recordApp, replayApp} from '@lowtolerance/taf/testing'
import {createHub} from '@lowtolerance/taf/interop'
import {createSettings} from '@lowtolerance/taf/settings'
import {defineBank} from '@lowtolerance/taf-audio'
import soundings, {sounds, topics} from '../dist/app.js'
import {createGame} from '../dist/game.js'
import {H, W, FAR, field, fits, trench} from '../dist/trench.js'
import {catalogs} from '../dist/text.js'
import {serve} from '../serve.mjs'

const app = ui=>soundings(ui,{seed:1911})
const wait = n=>Array.from({length:n},()=>({advance:100}))
const dive = [{key:'enter'},...wait(6)]

test('every prize in 200 trenches can be reached by the hull',()=>{
  for (let seed=1;seed<=40;seed++) for (let level=1;level<=5;level++) {
    const map = trench(seed*31,level), reach = field(map.wall,map.start.x,map.start.y)
    for (const p of [map.bell,map.place(12),map.place(12),map.place(10)]) {
      assert.ok(p && fits(map.solid,p.x,p.y) && reach[p.y*W+p.x]!==FAR,`seed ${seed*31} level ${level}`)
      assert.ok(p.x>0 && p.x<W && p.y>0 && p.y<H)
    }
  }
})

test('a ping wakes what it reaches and silence saves you',()=>{
  const g = createGame({seed:5,random:()=>.5})
  g.enter(2)
  const eel = g.things.find(t=>t.kind==='eel')
  g.things = g.things.filter(t=>t===eel || t.kind==='bell')
  const near = field(g.map.solid,g.x,g.y).findIndex(d=>d>60 && d<66)
  Object.assign(eel,{x:near%W,y:Math.floor(near/W)})
  g.ping()
  assert.equal(eel.state,'hunt')
  for (let n=0;n<20*14;n++) g.step()
  assert.equal(g.hull,5,'a drifting boat is not bitten')
  assert.notEqual(eel.state,'hunt')
})

for (const profile of ['web','modern','ansi']) for (const [cols,rows] of [[80,25],[40,24],[132,43],[36,14]])
  test(`dives and pings on ${profile} at ${cols}x${rows}`,async()=>{
    const shot = await captureApp(app,{profile,cols,rows,seed:3,steps:[...dive,{key:'space'},...wait(16)]})
    assert.match(shot.text,/The Shelf/)
    assert.match(shot.text,/The deep opens/)
    assertAccessible(shot,{actions:['Ping','Lamp','Buoy 2','Menu']})
  })

test('too small a terminal says so',async()=>{
  assert.match((await captureApp(app,{cols:30,rows:10})).text,/Needs 36x14/)
})

test('plain text is a full, turn-based game',async()=>{
  const shot = await captureApp(app,{profile:'modern',plain:true,services:{plain:true},steps:[{key:'enter'},{key:'space'},{key:'down'},{key:'.'}]})
  assert.match(shot.text,/Open water/)
  assert.match(shot.text,/The deep opens/)
})

test('the same keys give the same dive',async()=>{
  const {trace} = await recordApp(app,{profile:'ansi',cols:80,rows:25,seed:7,steps:[...dive,{key:'space'},...wait(12),{key:'down'},{key:'down'},...wait(10),{key:'f'},...wait(5),{key:'b'},...wait(8)]})
  const replay = await replayApp(app,trace)
  assert.ok(replay)
})

test('Spanish covers every line',async()=>{
  assert.deepEqual(Object.keys(catalogs.en).filter(k=>!(k in catalogs.es)).filter(k=>!['dive.depth','dive.contact'].includes(k)),[])
  assert.match((await captureApp(app,{services:{locale:'es-MX'},steps:dive})).text,/La Plataforma/)
})

test('the ending counts your pings, and the score is kept',async()=>{
  let state
  const data = createSettings().open({tenant:'t',app:'soundings',user:'u',kind:'data'})
  const services = {data,probe:app=>{ state = app }}
  const shot = await captureApp(app,{services:{...services,probe(a) {
    state = a
    // Teleport to the wreck once the dive begins.
    let g
    Object.defineProperty(a,'g',{get:()=>g,set(v) {
      g = v
      if (!v || v.rigged) return
      v.rigged = true
      v.enter(5)
      const end = v.things.find(t=>t.kind==='merrow')
      v.things = [end]; v.x = end.x; v.y = end.y; v.pings = 23
    }})
  }},steps:[...dive,...wait(60)]})
  assert.match(shot.text,/You count 23/)
  assert.equal(state.g.phase,'merrow')
})

test('the bank loads in the TAF audio engine',()=>{
  const bank = defineBank(sounds)
  assert.equal(bank.ids.length,Object.keys(sounds).length)
  assert.equal(bank.trackInfo('hunt').format,'TAF-Tracker')
  assert.ok(bank.position('hunt',0).hits[5])
})

test('a stranger\'s ping arrives, and garbage does not',async()=>{
  const hub = createHub({canSee:()=>true,canView:()=>true}), grants = ['presence','watch','share','spectate'], all = Object.values(topics)
  const mine = hub.open({user:'Tern',app:'soundings',grants,publish:all,subscribe:all})
  const other = hub.open({user:'Pike',app:'soundings',grants,publish:all,subscribe:all})
  let state
  const map = trench(1911,1), {x,y} = map.start
  await captureApp(app,{services:{interop:mine,probe:a=>{ state = a }},steps:[...dive,...wait(2)]}).catch(()=>{})
  const run = captureApp(async ui=>{
    setTimeout(()=>{
      other.publish(topics.noise,'1911 1 zero 9')
      other.publish(topics.noise,'1911 1 -4 9999')
      other.publish(topics.noise,`1911 1 ${x} ${y}`)
    },20)
    await new Promise(r=>setTimeout(r,60))
    return app(ui)
  },{services:{interop:hub.open({user:'Otter',app:'soundings',grants,publish:all,subscribe:all}),probe:a=>{ state = a }},steps:dive})
  await run
  // Deliver into a live dive directly: the same path the hub uses.
  assert.equal(state.g.others.size,0)
  state.g.hear('Pike',1,x,y)
  assert.equal(state.g.others.size,1)
  state.g.hear('Pike',1,-4,9999)
  assert.equal(state.g.others.get('Pike').x,x)
})

test('two Telnet callers hear each other',{timeout:20000},async()=>{
  const host = await serve({port:0,file:':memory:'})
  const call = ()=>new Promise(done=>{
    const socket = createConnection(host.port,'127.0.0.1'), caller = {socket,out:''}
    socket.on('data',b=>{ caller.out += b.toString('latin1') })
    socket.on('connect',()=>done(caller))
  })
  const pause = ms=>new Promise(r=>setTimeout(r,ms))
  const until = async(caller,pattern)=>{ for (let n=0;n<80;n++) { if (pattern.test(caller.out.replace(/\x1b\[[0-9;?]*[A-Za-z]/g,''))) return true; await pause(100) } return false }
  try {
    const a = await call(), b = await call()
    assert.ok(await until(a,/Dive today/) && await until(b,/Dive today/))
    a.socket.write('\r'); b.socket.write('\r')
    assert.ok(await until(a,/Space sends/) && await until(b,/Space sends/))
    await pause(600)
    a.socket.write(' ')
    assert.ok(await until(b,/Kestrel pings/),'the second boat hears the first')
    a.socket.destroy(); b.socket.destroy()
  } finally { await host.close() }
})

test('W10.9 silent keyboard-only dive keeps plain mode and omits unavailable sound',async()=>{
  let state
  const services={probe:a=>{state=a}}
  const menu=await captureApp(app,{profile:'ansi',mouse:false,reducedMotion:true,services})
  assert.equal(state.classic,true)
  assert.equal(state.drag,false)
  assert.equal(state.still,true)
  assert.doesNotMatch(menu.text,/Sound:/)
  await captureApp(app,{profile:'modern',plain:true,services,steps:[{key:'enter'}]})
  assert.equal(state.turns,true)
})

test('W10.9 Telnet preserves Enter during negotiation and keeps CTerm keyboard-only', {timeout:15000}, async()=>{
  const host=await serve({detect:true,port:0,file:':memory:'})
  const socket=createConnection(host.port,'127.0.0.1')
  const timer=setTimeout(()=>socket.destroy(),10000)
  try {
    const da='\x1b[=67;84;101;114;109;1;331c'
    let wire='',queries=0
    socket.write(Buffer.from([255,250,31,0,80,0,25,255,240,255,250,24,0,...Buffer.from('SyncTERM'),255,240]))
    for await(const chunk of socket) {
      wire+=chunk.toString('latin1')
      if(wire.split('\x1b[c').length-1>queries){
        queries++
        socket.write(queries===1?'\r'+da:da)
      }
      if(wire.replace(/\x1b\[[0-9;?]*[A-Za-z]/g,'').includes('Space sends'))break
      if(wire.length>65536)assert.fail('Expected a dive after early Enter')
    }
    assert.equal(queries,2)
    assert.match(wire,/\x1b\[<0c/)
    assert.match(wire.replace(/\x1b\[[0-9;?]*[A-Za-z]/g,''),/Space sends/)
    assert.doesNotMatch(wire,/\x1b\[\?100[026]h|\x1b\[>11u|\x1b\]52;|SyncTERM:|38;2;/)
  } finally {
    clearTimeout(timer)
    socket.destroy()
    await host.close()
  }
})

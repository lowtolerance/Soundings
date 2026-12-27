// Several callers, one trench. node serve.mjs [port], then telnet localhost 2323
// in as many windows as you like. Pings cross between boats through TAF's hub.
import {createServer} from 'node:net'
import {parseArgs} from 'node:util'
import {DatabaseSync} from 'node:sqlite'
import {runApp} from '@lowtolerance/taf/runtime'
import {detectClient} from '@lowtolerance/taf/term/client'
import {TerminalSession} from '@lowtolerance/taf/session'
import {createHub} from '@lowtolerance/taf/interop'
import {createInvocation} from '@lowtolerance/taf/host'
import {createSettings, sqliteSettings} from '@lowtolerance/taf/settings'
import {telnetTransport} from '@lowtolerance/taf/transport/telnet'
import soundings, {topics} from './dist/app.js'

const boats = ['Kestrel','Marigold','Tern','Juniper','Otter','Sallow','Pike','Heron','Linnet','Bramble']
const all = Object.values(topics)

/** Start the host. Returns {port, close}. Identities here are only boat names;
 * a real board passes the signed-in caller instead. */
export function serve({detect=false,plain=false,reducedMotion=false,linkBytesPerSecond,
  port=2323,host='127.0.0.1',file='soundings.db',locale}={}) {
  if (linkBytesPerSecond!==undefined && (!Number.isSafeInteger(linkBytesPerSecond) || linkBytesPerSecond<1))
    throw RangeError('Expected positive linkBytesPerSecond')
  const hub = createHub({canSee:()=>true,canView:()=>true})
  const db = new DatabaseSync(file), data = createSettings({adapter:sqliteSettings(db)})
  const free = [...boats], sessions = new Set()
  const server = createServer(socket=>telnetTransport(socket,{allowPlaintext:true},async wire=>{
    const user = free.shift()
    if (!user) return wire.close()
    sessions.add(wire)
    let session,visit
    try {
      if (!plain && detect===true) await detectClient(wire,{allow:{mouse:true}})
      if (reducedMotion) wire.reducedMotion = true
      session = new TerminalSession(wire,{plain,linkBytesPerSecond})
      visit = createInvocation({tenant:'local',user,app:'soundings',generation:1,signal:session.signal},{
        data, interop:{hub,grants:['presence','watch','share','spectate'],publish:all,subscribe:all},
      })
      await runApp(session,soundings,{...visit.services,locale})
    }
    catch (error) { if (!wire.closed) console.error(user+':',error.message) }
    finally { visit?.dispose(); session?.close(); wire.close(); sessions.delete(wire); free.push(user) }
  }))
  return new Promise((done,fail)=>{
    server.once('error',fail)
    server.listen(port,host,()=>done({port:server.address().port,hub,close() {
      for (const session of sessions) session.close()
      return new Promise(end=>server.close(()=>{ db.close(); end() }))
    }}))
  })
}
if (import.meta.main ?? process.argv[1]?.endsWith('serve.mjs')) {
  const {values,positionals} = parseArgs({allowPositionals:true,options:{
    detect:{type:'boolean'},plain:{type:'boolean'},'reduced-motion':{type:'boolean'},'bytes-per-second':{type:'string'},
  }})
  const budget = values['bytes-per-second']
  const {port} = await serve({port:Number(positionals[0]??2323),detect:values.detect,plain:values.plain,
    reducedMotion:values['reduced-motion'],linkBytesPerSecond:budget===undefined ? undefined : Number(budget)})
  console.log('Soundings: telnet 127.0.0.1 '+port+'  (CP437 or UTF-8, 80x25 or larger)')
}

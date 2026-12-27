import {
  Animate, Button, Column, FocusScope, Layer, Panel, Row, Sprite, Status, Surface, Text,
  particleFrames, subcells, useEffect, useLocale, useMemo, useState,
} from '@lowtolerance/taf'
import {RGB, wordmark} from './art.js'
import {depths} from './game.js'
import {phrases} from './text.js'

export const usePhrases = ()=>phrases(useLocale())

const snow = particleFrames({cols:70,rows:12,count:26,steps:24,stepMs:260,seed:1911,dy:1,glyph:'∙',fg:8})
const LOOP = 5200

/** The wordmark is rock too. A ring crosses it every few seconds. */
function Wordmark({w,ms,still,classic,label}) {
  const wide = w>=74, mark = useMemo(()=>wordmark('SOUNDINGS',wide ? 2 : 1,2),[wide])
  const art = useMemo(()=>subcells(mark.width,mark.height/2+1,0),[mark])
  const r = (ms%LOOP)/LOOP*mark.width*2.1, cx = mark.width*.5
  for (const [x,y] of mark.points) {
    const d = Math.hypot(x-cx,(y-5)*1.6), late = r-d
    const lit = still ? .8 : late<0 ? .16 : Math.max(.2,1-late/(mark.width*.9))
    art.plot(x,y,classic ? (lit>.75 ? 15 : lit>.45 ? 14 : lit>.22 ? 6 : 4)
      : RGB(Math.round(16+150*lit*lit),Math.round(34+206*lit),Math.round(54+196*lit)))
  }
  return <Surface frame={art.frame} center w={mark.width} h={mark.height/2+1} describe={()=>label} />
}

function useBoats(port) {
  const [count,setCount] = useState(0)
  useEffect(()=>{
    if (!port) return
    const read = ()=>setCount(port.snapshot().length)
    const stop = port.watch(read)
    read()
    return ()=>stop()
  },[port])
  return count
}
export function Boats({port,fg=3}) {
  const {text} = usePhrases(), count = useBoats(port)
  return count ? <Text h={1} align="center" fg={fg}>{text('online',{count})}</Text> : null
}

const entrance = ids=>({staggerMs:70,children:ids.map(target=>({target,transition:'wipe',durationMs:260}))})

export function Title({cols,rows,ms,still,classic,save,port,items}) {
  const {text} = usePhrases()
  const steps = useMemo(()=>[entrance(items.map(i=>'row-'+i.id))],[items.length])
  const tall = rows>=20
  return <Layer w={cols} h={rows}>
    {!still && <Sprite id="snow" zIndex={-1} x={Math.max(0,Math.floor((cols-70)/2))} y={tall ? rows-13 : 1} w={70} h={12} sequence={snow} decorative />}
    <Column w={cols} h={rows} justify="center">
      <Layer h={6}><Wordmark w={cols} ms={ms} still={still} classic={classic} label={text('logo')} /></Layer>
      <Text wrap="word" align="center" h={cols<48 ? 2 : 1} fg={6}>{text("tagline")}</Text>
      {tall && <Text h={1} decorative> </Text>}
      <Animate id="arrive" steps={steps}>
        <FocusScope id="menu" arrows="vertical" h={items.length}>
          {items.map(({id,label,act})=><Row key={id} id={'row-'+id} h={1} justify="center">
            <Button id={id} w={32} autoFocus={id==='daily'} onActivate={act}>{label}</Button>
          </Row>)}
        </FocusScope>
      </Animate>
      {tall && <Text h={1} decorative> </Text>}
      <Text h={1} align="center" fg={8}>{save.dives ? text('best',{best:save.best,tapes:save.tapes.length,dives:save.dives}) : text('first')}</Text>
      <Boats port={port} />
    </Column>
  </Layer>
}

function Dialog({id,title,cols,rows,w=56,content,onEscape,kind='single',children}) {
  const width = Math.min(cols-2,w), pad = width>40 && rows>=content+4 ? 1 : 0, high = Math.min(rows,content+2+pad*2)
  return <Animate id={'open-'+id} steps={[{target:id,transition:'wipe',durationMs:240}]}>
    <Panel id={id} modal center kind={kind} title={title} w={width} h={high} padding={pad} bg={0} zIndex={5}
      onKey={e=>{ if (e.key.name==='escape') { e.preventDefault(); onEscape() } }}>{children}</Panel>
  </Animate>
}
const linesOf = (value,width)=>value.split('\n').reduce((n,line)=>{
  let used = 0, count = 1
  for (const word of line.split(' ')) {
    if (used && used+1+word.length>width) { count++; used = word.length } else used += (used ? 1 : 0)+word.length
  }
  return n+count
},0)

/** Prose that arrives like a voice on tape. The reader gets it whole. */
function Voice({text:value,ms,since,still,fg=15,w}) {
  const shown = still ? value.length : Math.min(value.length,Math.floor((ms-since)/19))
  return <Text wrap="word" h={linesOf(value,w)} fg={fg} accessibleLabel={value}>{value.slice(0,shown)||' '}</Text>
}

export function Tape({log,ms,since,still,cols,rows,done}) {
  const {text} = usePhrases(), w = Math.min(cols-2,58), body = text('log.'+log)
  const inner = w-(w>40 ? 4 : 2), n = (Number(log[0])-1)*2+(log[1]==='a' ? 1 : 2)
  return <Dialog id="tape" title={text('tapehead',{n})} cols={cols} rows={rows} w={w} content={linesOf(body,inner)+4} onEscape={done}>
    <Column gap={1}>
      <Text h={1} fg={3} decorative>{reel(ms,inner,still)}</Text>
      <Voice text={body} ms={ms} since={since} still={still} fg={11} w={inner} />
      <Row h={1} justify="center"><Button id="keep" autoFocus onActivate={done}>{text('keep')}</Button></Row>
    </Column>
  </Dialog>
}
function reel(ms,w,still) {
  const t = still ? 0 : Math.floor(ms/90)
  return Array.from({length:w},(_,i)=>'▁▂▃▄▅▄▃▂'[Math.abs(Math.round(3.5+3.5*Math.sin((i+t)*.9)*Math.sin((i-t*2)*.31)))]??'▁').join('').replace(/[▁▂▃▅]/g,c=>c==='▅' ? '█' : c==='▃' ? '▄' : '_')
}

export function Bell({g,cols,rows,up,down,stay}) {
  const {text} = usePhrases(), w = Math.min(cols-2,54), body = text('bell.text'), inner = w-(w>40 ? 4 : 2)
  return <Dialog id="bell" title={text('bell.title')} kind="double" cols={cols} rows={rows} w={w} content={linesOf(body,inner)+6+(rows>16 ? 1 : 0)} onEscape={stay}>
    <Column gap={rows>16 ? 1 : 0}>
      <Text wrap="word" h={linesOf(body,inner)}>{body}</Text>
      <FocusScope id="choices" arrows="vertical" autoFocus>
        <Button id="up" onActivate={up}>{text('bell.up',{value:g.value})}</Button>
        <Text h={1} fg={10}>{text('bell.down')}</Text>
        {g.offer.map(kind=><Button key={kind} id={'refit-'+kind} onActivate={()=>down(kind)}>{text('refit.'+kind)}</Button>)}
        <Button id="stay" onActivate={stay}>{text('bell.stay')}</Button>
      </FocusScope>
    </Column>
  </Dialog>
}

export function Merrow({g,ms,since,still,cols,rows,finish}) {
  const {text} = usePhrases(), w = Math.min(cols-2,60), inner = w-(w>40 ? 4 : 2)
  const body = (g.pings ? text('merrow.text',{count:g.pings}) : text('merrow.none'))+'\n\n'+text('merrow.switch')
  return <Dialog id="merrow" title={text('merrow.title')} kind="double" cols={cols} rows={rows} w={w} content={linesOf(body,inner)+2} onEscape={()=>{}}>
    <Column gap={1}>
      <Voice text={body} ms={ms} since={since} still={still} w={inner} />
      <FocusScope id="switch" as="row" arrows="horizontal" gap={2} justify="center" h={1}>
        <Button id="answer" onActivate={()=>finish(true)}>{text('merrow.answer')}</Button>
        <Button id="leave" onActivate={()=>finish(false)}>{text('merrow.leave')}</Button>
      </FocusScope>
    </Column>
  </Dialog>
}

export function Help({cols,rows,turns,pointer,drag,done}) {
  const {text} = usePhrases(), w = Math.min(cols-2,68), inner = w-(w>40 && rows>16 ? 4 : 2)
  const controls = [text('help.keys'),pointer && text('help.pointer'),drag && text('help.drag'),turns && text('helpstill')].filter(Boolean).join(' ')
  let body = [text('help.goal'),controls,text('help.sonar')].join('\n\n')
  if (linesOf(body,inner)+4>rows) body = [text('help.brief'),controls].join('\n')
  return <Dialog id="help" title={text('help.title')} cols={cols} rows={rows} w={w} content={linesOf(body,inner)+2} onEscape={done}>
    <Column>
      <Text wrap="word" h={Math.min(linesOf(body,inner),rows-4)}>{body}</Text>
      <Text h={1} decorative> </Text>
      <Row h={1} justify="center"><Button id="back" autoFocus onActivate={done}>{text('help.back')}</Button></Row>
    </Column>
  </Dialog>
}

export function End({g,ms,since,still,cols,rows,record,feed,again,home}) {
  const {text} = usePhrases(), w = Math.min(cols-2,60), inner = w-(w>40 ? 4 : 2), dead = g.phase==='dead'
  const body = text(dead ? 'cause.'+g.cause : 'end.'+g.phase+'.text')
  const time = Math.floor(g.time/60)+':'+String(Math.floor(g.time%60)).padStart(2,'0')
  return <Dialog id="end" title={text('end.'+g.phase)} kind={dead ? 'single' : 'double'} cols={cols} rows={rows} w={w}
    content={linesOf(body,inner)+3+(rows>15 ? 3 : 0)+(feed ? 3 : 0)} onEscape={home}>
    <Column gap={rows>15 ? 1 : 0}>
      <Voice text={body} ms={ms} since={since} still={still} w={inner} />
      <Text h={1} fg={6}>{text('stats',{depth:depths[g.level-1],pings:g.pings,tapes:g.tapes.length,time})}</Text>
      <Status h={1} fg={dead ? 9 : 10} bg={0}>{text(dead ? 'lostscore' : 'score',{score:g.value})+(record ? '   '+text('record') : '')}</Status>
      {feed && <Column h={2}>
        <Text h={1} fg={3}>{text('listening',{name:feed.user})}</Text>
        <Text h={1} fg={7}>{feed.line}</Text>
      </Column>}
      <FocusScope id="next" as="row" arrows="horizontal" gap={2} justify="center" h={1}>
        <Button id="again" autoFocus onActivate={again}>{text('again')}</Button>
        <Button id="home" onActivate={home}>{text('home')}</Button>
      </FocusScope>
    </Column>
  </Dialog>
}

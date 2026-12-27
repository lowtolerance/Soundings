// A touch click can have detail=0 just like a keyboard activation. Use the
// native click for a tap. After a long hold, suppress only its trailing click.
export function bindControl(button,send) {
  const {key,ch} = button.dataset
  const press = ()=>send(ch ? {name:'char',ch} : {name:key})
  let timer, repeated = false
  const stop = ()=>{
    clearInterval(timer)
    timer = undefined
    button.classList.remove('down')
  }
  button.addEventListener('pointerdown',e=>{
    if (e.button!==0) return
    stop()
    repeated = false
    button.classList.add('down')
    if (key) timer = setInterval(()=>{ repeated = true; press() },230)
    e.preventDefault()
  })
  button.addEventListener('pointerup',stop)
  for (const type of ['pointercancel','pointerleave','blur'])
    button.addEventListener(type,()=>{ stop(); repeated = false })
  button.addEventListener('keydown',()=>{ repeated = false })
  button.addEventListener('click',()=>{
    if (!repeated) press()
    repeated = false
  })
  return stop
}

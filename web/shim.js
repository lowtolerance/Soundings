import {Buffer} from 'buffer/index.js'
globalThis.Buffer ??= Buffer
globalThis.process ??= {env:{},platform:'browser'}
if (!globalThis.setImmediate) {
  const {port1,port2} = new MessageChannel(), jobs = []
  port1.onmessage = ()=>jobs.shift()?.()
  globalThis.setImmediate = (fn,...args)=>{ jobs.push(()=>fn(...args)); port2.postMessage(0) }
}
Promise.withResolvers ??= function () { let resolve, reject; const promise = new Promise((a,b)=>{ resolve = a; reject = b }); return {promise,resolve,reject} }

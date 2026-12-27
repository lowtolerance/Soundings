// Bundle the compiled app, TAF and the audio engine into one page.
import {build} from 'esbuild'
import {readFileSync, writeFileSync} from 'node:fs'
const out = await build({entryPoints:['web/main.js'],bundle:true,format:'iife',write:false,target:'es2022',minifyWhitespace:true,
  inject:['web/shim.js'],alias:{'node:events':'events','node:string_decoder':'string_decoder','node:crypto':'./web/crypto.js','node:fs/promises':'./web/empty.js','node:worker_threads':'./web/empty.js'},logLevel:'warning'})
const code = out.outputFiles[0].text.replaceAll('</script','<\\/script')
writeFileSync('web/index.html',readFileSync('web/shell.html','utf8').replace('/*BUNDLE*/',()=>code))
console.log('web/index.html',Math.round(code.length/1024)+' KB')

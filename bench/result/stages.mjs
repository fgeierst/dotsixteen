// Stages from a key press to the result, in the app: npm run build:solid && node bench/result/stages.mjs
import { deflateRawSync } from 'node:zlib'
import { chromium } from 'playwright'
import { serve } from '../lib/serve.mjs'
const s=await serve('builds/solid'), b=await chromium.launch(), med=a=>a.sort((x,y)=>x-y)[a.length>>1]
const link='/#dot=1'+deflateRawSync(JSON.stringify(['t','<h1>Hi</h1>\n<p>x</p>\n','h1 { color: teal }\n','let n = 1\nfor (const x of [1]) n += x\n'])).toString('base64url')
for(const cpu of [1,4]){
 const c=await b.newContext(), p=await c.newPage(), cdp=await c.newCDPSession(p)
 await p.addInitScript(()=>{ if(self!==top) return; const T=window.T={}; addEventListener('keydown',e=>{for(const k in T)delete T[k];T.key=e.timeStamp},true)
  addEventListener('input',()=>T.input??=performance.now(),true)
  const d=Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype,'srcdoc');Object.defineProperty(HTMLIFrameElement.prototype,'srcdoc',{...d,set(v){T.frame=performance.now();d.set.call(this,v)}})
  addEventListener('message',e=>{if(e.data==='painted'){T.painted=performance.now()}},true) })
 await p.goto(s.url+link); await p.waitForTimeout(1500); await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu})
 for(const f of ['CSS','HTML','JS']){ const R=[]
  const a=p.getByRole('textbox',{name:f+' code'}); await a.focus(); await a.evaluate(a=>a.setSelectionRange(a.value.length,a.value.length)); await p.waitForTimeout(500)
  for(let i=0;i<9;i++){ await p.keyboard.press('Space'); await p.waitForTimeout(700); R.push(await p.evaluate(()=>({...T}))) }
  const v=k=>med(R.map(k)).toFixed(1)
  console.log(cpu+'x',f,'key→input',v(r=>r.input-r.key),f==='CSS'?'':'| input→iframe created '+v(r=>r.frame-r.input)+' | iframe→painted '+v(r=>r.painted-r.frame),'| total',v(r=>r.painted-r.key)) }
 await c.close() }
await b.close(); s.close()

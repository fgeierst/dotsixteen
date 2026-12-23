// Ways to get an edit into the result, from sending it until painted: node bench/result/strategies.mjs
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
const srv=createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html'});r.end(readFileSync(new URL('strategies.html', import.meta.url)))}).listen(0)
const b=await chromium.launch(); console.log('chromium',b.version())
const p=await b.newPage(), c=await p.context().newCDPSession(p)
await p.goto('http://127.0.0.1:'+srv.address().port)
const bc=await b.newBrowserCDPSession()
p.on('pageerror',e=>console.log('ERR',e.message));for(const cpu of [1,4]){await c.send('Emulation.setCPUThrottlingRate',{rate:cpu});for(const n of [5,500])console.log('cpu',cpu+'x','rows',n,JSON.stringify(await p.evaluate(n=>run(n),n)))}
await p.evaluate(()=>{h.prepend(mk('hi'))});await p.waitForTimeout(200)
console.log((await bc.send('Target.getTargets')).targetInfos.map(t=>t.type+' '+t.url.slice(0,40)))
await b.close();srv.close()

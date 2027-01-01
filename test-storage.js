// Exercise the browser storage path above the old cap without billing cloud traffic.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const path=require('node:path')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  const page=await browser.newPage()
  await page.route('http://localhost:4799/**',route=>route.request().url().endsWith('sink.js')
   ?route.fulfill({path:path.join(__dirname,'sink.js'),contentType:'application/javascript'})
   :route.fulfill({body:'<title>Storage test</title>',contentType:'text/html'}))
  await page.goto('http://localhost:4799/')
  const result=await page.evaluate(async()=>{
   const worker=new Worker('/sink.js')
   const key=crypto.randomUUID()
   const post=msg=>new Promise((resolve,reject)=>{
    worker.onerror=()=>reject(Error('Worker failed'))
    worker.onmessage=e=>e.data.type==='failed'?reject(Error('Storage failed')):resolve(e.data)
    worker.postMessage(msg,msg instanceof ArrayBuffer?[msg]:[])
   })
   const chunk=3*1024*1024,blocks=171
   await post({type:'start',key,size:chunk*blocks})
   for(let i=0;i<blocks;i++){
    const part=new Uint8Array(chunk).fill(i)
    if((await post(part.buffer)).count!==(i+1)*chunk)throw Error('Incorrect length')
   }
   const saved=await post({type:'end'})
   const file=saved.file
   for(let i=0;i<blocks;i++){
    const part=new Uint8Array(await file.slice(i*chunk,(i+1)*chunk).arrayBuffer())
    if(part.length!==chunk||part.some(byte=>byte!==i))throw Error('Incorrect bytes')
   }
   if(saved.key){
    const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('relay-inbox')
    await dir.removeEntry(key)
   }
   return {size:file.size,disk:!!saved.key}
  })
  assert.deepEqual(result,{size:513*1024*1024,disk:true})
  console.log('513 MiB written to browser storage and verified byte for byte')
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})

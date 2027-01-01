require('dns').setDefaultResultOrder('ipv4first')
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'4783',RELAY_TEST:'1'}})
server.stderr.pipe(process.stderr)
;(async()=>{
 await once(server.stdout,'data')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
 const pc=await browser.newPage({viewport:{width:1280,height:900}})
 const mobile=await browser.newPage({viewport:{width:390,height:844},userAgent:'iPhone'})
 for(const p of [pc,mobile]){p.setDefaultTimeout(6000);p.on('pageerror',console.error)}
 await pc.goto('http://localhost:4783')
 await pc.waitForSelector('.device')
 await pc.waitForTimeout(1100);await pc.screenshot({path:'preview.png'})
  await pc.mouse.move(250,540)
 await pc.waitForFunction(()=>pointer.active&&Math.abs(pointer.x-250/1280)<.015)
 await pc.mouse.move(410,390,{steps:6})
 await pc.waitForTimeout(350)
 await pc.screenshot({path:'preview-pull.png'})
 assert.ok(await pc.evaluate(()=>masses.length===10&&Math.abs(pointer.x-410/1280)<.015))
  // Confirm a liquid bridge appears between nearby drops and breaks at distance.
 const bridge=await pc.evaluate(()=>{
  const x=canvas.width/2,y=Math.floor(canvas.height/2)
  function midpoint(gap){
   field.fill(0);curvature.fill(0);masses.length=0;pointer.active=false
   addMass(0,x-gap,y,40,.03);addMass(1,x+gap,y,40,.03)
   return field[y*canvas.width+Math.floor(x)]
  }
  const values=[midpoint(46),midpoint(60)]
  resetSky()
  return values
 })
 assert.ok(bridge[0]>.35&&bridge[1]<.31)
 await pc.click('#pair')
 const pin=await pc.textContent('code')
 const pair=await (await pc.request.get('http://localhost:4783/pair')).json()
 await pc.click('#close')
 await mobile.goto('http://127.0.0.1:4783/#'+pin)
 await mobile.waitForSelector('.device')
 await mobile.waitForTimeout(1100);await mobile.screenshot({path:'preview-mobile.png'})
 const bytes=require('crypto').randomBytes(2**20)
  await mobile.route('**/file?**',async route=>{
  await new Promise(resolve=>setTimeout(resolve,3000))
  await route.continue()
 })
 await mobile.setInputFiles('#picker',{name:'原 1.bin',mimeType:'application/octet-stream',buffer:bytes})
  await mobile.waitForTimeout(540);await mobile.screenshot({path:"preview-sending.png"});await mobile.waitForTimeout(1040)
 assert.ok(await mobile.evaluate(()=>document.body.classList.contains('sending')&&flights.some(f=>f.busy&&f.lastLoop>=1)))
 await pc.bringToFront()
 await pc.waitForFunction(()=>flights.some(f=>f.kind==='receive'&&performance.now()-f.start>500),null,{timeout:12000,polling:50})
 await pc.screenshot({path:'preview-receiving.png'})
 await pc.click('#activity');await pc.waitForSelector('.entry a')
 await pc.evaluate(()=>fluid('pair'))
 await pc.waitForFunction(()=>flights.some(f=>f.kind==='pair'&&f.lastLoop===0))
 await mobile.emulateMedia({reducedMotion:'reduce'})
 await mobile.waitForTimeout(150)
 assert.equal(await mobile.evaluate(()=>{fluid('pair');return flights.length}),0)
 const url='http://localhost:4783'+await pc.getAttribute('.entry a','href')
 assert.deepEqual(await (await pc.request.get(url)).body(),bytes)
 assert.equal((await fetch(url.replace("localhost","127.0.0.1"))).status,401)
 await pc.click('#clipboard');await pc.fill('textarea','hello ✅');await pc.click('#send')
 await mobile.click('#activity');await mobile.getByText('hello ✅').first().waitFor()
 if(pair.hook){
 const response=await fetch(pair.hook.replace(/^http:..[^/]+/,'http://127.0.0.1:4783'),{method:'POST',body:JSON.stringify({text:'private text'})})
 assert.equal(response.status,200)
 await pc.click('#activity');await pc.getByText('private text').first().waitFor()
 assert.equal((await (await mobile.request.get('http://127.0.0.1:4783/state')).json()).items.some(x=>x.text==='private text'),false)
 }
 await pc.click('#files')
 const recipient=await mobile.evaluate(()=>state.me.id)
 await pc.selectOption('#target',recipient)
 async function paste(names){
  await pc.evaluate(names=>{
   const dt=new DataTransfer()
   for(const name of names)dt.items.add(new File([new Uint8Array([0,1,255,60])],name))
   document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))
  },names)
 }
 await paste(['first.bin','second.bin'])
 await pc.waitForFunction(()=>state.items.some(x=>x.name==='second.bin'))
 await pc.click('#paste')
 await paste([])
 await pc.waitForFunction(()=>document.querySelector('#pasteNote').textContent.includes('No file'))
 await paste(['prompt.bin'])
 await mobile.waitForFunction(()=>state.items.some(x=>x.name==='prompt.bin'))
 for(const name of ['first.bin','second.bin','prompt.bin']){
  const item=await mobile.evaluate(name=>state.items.find(x=>x.name===name),name)
  assert.equal(item.to,recipient)
  const download=await mobile.request.get('http://127.0.0.1:4783/file?id='+item.id)
  assert.deepEqual(await download.body(),Buffer.from([0,1,255,60]))
 }
 console.log('Passed pairing, transfers, clipboard isolation and multi-file paste checks')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.kill())

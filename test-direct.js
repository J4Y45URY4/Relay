const {chromium}=require('playwright-core')
const {randomBytes}=require('node:crypto')
const assert=require('node:assert/strict')
const base=process.argv[2]
if(!base)throw Error('Pass the deployed Relay URL')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 const a=await browser.newPage({reducedMotion:'reduce'})
 const b=await browser.newPage({reducedMotion:'reduce',viewport:{width:390,height:844}})
 try{
  for(const page of [a,b]){
   page.setDefaultTimeout(35000)
   page.on('pageerror',e=>console.log(e.message))
   page.on('response',res=>{if(res.status()>=400)console.log(new URL(res.url()).pathname,res.status())})
  }
  await a.goto(base)
  await a.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async link=>{window.testLink=link}}})})
  await a.click('#pair')
  await a.click('#invite')
  const link=await a.evaluate(()=>window.testLink)
  assert.ok(link.startsWith(base+'/#join='))
  await b.goto(link)
  await b.click('#accept')
  await Promise.all([a,b].map(page=>page.waitForSelector('.device:nth-child(2)')))
  const bytes=randomBytes(2**20+539)
  await a.setInputFiles('#picker',{name:'browser-test.bin',mimeType:'application/octet-stream',buffer:bytes})
  await b.click('#activity')
  await b.waitForSelector('.entry a')
  const same=await b.evaluate(async()=>{
   const response=await fetch(document.querySelector('.entry a').href)
   return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await response.arrayBuffer())))
  })
  assert.deepEqual(Buffer.from(same),require('node:crypto').createHash('sha256').update(bytes).digest())
  await b.click('#clipboard')
  await b.fill('textarea','Direct sharing ✅')
  await b.click('#send')
  await a.click('#activity')
  await a.getByText('Direct sharing ✅').first().waitFor()
  console.log('Direct pairing, binary data integrity and reverse text transfer passed')
 }catch(e){
  for(const page of [a,b])console.log(await page.locator('article p').allTextContents())
  throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})

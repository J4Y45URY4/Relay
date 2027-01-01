const http = require('node:http'), os = require('node:os'), fs = require('node:fs')
const {randomBytes,randomInt}=require('node:crypto')
const {pipeline}=require('node:stream/promises')
const {spawn}=require('node:child_process')
const QR=require('qrcode')
const port=Number(process.env.PORT||4782)
const token=()=>randomBytes(24).toString('hex')
const pin=String(randomInt(100000,1000000)), configPath=__dirname+'/.relay.json'
const config=!process.env.RELAY_TEST&&fs.existsSync(configPath)?JSON.parse(fs.readFileSync(configPath)):{shortcut:token(),auto:false}
const shortcut=config.shortcut
function save(){if(!process.env.RELAY_TEST)fs.writeFileSync(configPath,JSON.stringify(config))}
save()
const ips=Object.entries(os.networkInterfaces()).sort(([a],[b])=>Number(/wi-fi|^ethernet$/i.test(b))-Number(/wi-fi|^ethernet$/i.test(a))).flatMap(([,list])=>list.filter(x=>!x.internal&&x.family==='IPv4').map(x=>x.address))
const urls=ips.map(ip=>'http://'+ip+':'+port)
const hosts=['localhost','127.0.0.1',...ips].map(ip=>ip+':'+port)
const dir=fs.mkdtempSync(os.tmpdir()+'/relay-')
const devices=new Map(), attempts=new Map()
let items=[],auto=config.auto
const check=(ok,status=400)=>{if(!ok)throw Object.assign(Error(),{status})}
async function json(req){
 let body=''
 req.setEncoding('utf8')
 for await(const part of req){body+=part;check(body.length<=100000,413)}
 try{return JSON.parse(body)}catch{check(false)}
}
function copyWindows(value){
 return new Promise(resolve=>{
 const p=spawn('powershell.exe',['-NoProfile','-NonInteractive','-STA','-Command','Add-Type -AssemblyName System.Windows.Forms; $v=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())); [Windows.Forms.Clipboard]::SetText($v)'],{windowsHide:true,stdio:['pipe','ignore','ignore'],timeout:8000})
 p.on('error',()=>resolve(false))
 p.stdin.on('error',()=>{})
 p.on('close',code=>resolve(code===0))
 p.stdin.end(Buffer.from(value).toString('base64'))
 })
}
function prune(){
 items=items.filter((item,i)=>{
 if(i<100&&Date.now()-item.time<3600000)return true
 if(item.size!=null)fs.rm(dir+'/'+item.id,{force:true},()=>{})
 return false
 })
}
setInterval(prune,30000).unref()
process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}))
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>process.exit())
const assets={'/':'index.html','/style.css':'style.css','/sky.js':'sky.js','/app.js':'app.js'}
http.createServer(async(req,res)=>{
 try{
 const host=req.headers.host
 check(hosts.includes(host)&&(!req.headers.origin||req.headers.origin==='http://'+host),403)
 const local=host==='localhost:'+port&&req.socket.remoteAddress==='127.0.0.1'
 const u=new URL(req.url,'http://'+host),path=u.pathname,post=req.method==='POST'
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'")
 const reply=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
 if(Object.hasOwn(assets,path)){
 res.setHeader('Content-Type',path==='/'?'text/html; charset=utf-8':path.endsWith('js')?'text/javascript':'text/css')
 return res.end(fs.readFileSync(__dirname+'/public/'+assets[path]))
 }
 const hook=path==='/clip/'+shortcut&&post
 if(post&&!hook)check(req.headers['x-relay']==='1',403)
 const key=req.headers.cookie?.match(/(?:^|; *)relay=(\w+)/)?.[1]
 let me=devices.get(key)
 if(path==='/join'&&post){
 const body=await json(req)
 if(!me){
 const ip=req.socket.remoteAddress
 const recent=(attempts.get(ip)||[]).filter(t=>Date.now()-t<60000)
 if(!local&&body.pin){
 check(recent.length<6,429)
 attempts.set(ip,[...recent,Date.now()])
 check(body.pin===pin,401)
 }
 check(local||body.pin===pin,401);const session=token()
 me={host:local,id:token(),name:String(body.name||'Device').slice(0,32),phone:!!body.phone}
 devices.set(session,me)
 res.setHeader('Set-Cookie','relay='+session+'; HttpOnly; SameSite=Strict; Path=/')
 }
 me.seen=Date.now()
 return reply({id:me.id})
 }
 if(hook)me={name:'iPhone Shortcut',id:'shortcut'}
 check(me,401)
 me.seen=Date.now()
 const visible=x=>(local&&x.to==="host")||!x.to||x.to===me.id||x.from===me.id
 if(path==='/state')return reply({me,local,auto,windows:process.platform==='win32',devices:[...devices.values()].filter(d=>Date.now()-d.seen<16000),items:items.filter(visible)})
 if(path==='/pair'){
 const base=urls[Number(u.searchParams.get('i'))||0]
 return reply({urls,pin,qr:base?await QR.toDataURL(base+'/#'+pin,{width:240,margin:1}):null,hook:local?base+'/clip/'+shortcut:undefined,hookQR:local&&base?await QR.toDataURL(base+'/clip/'+shortcut,{width:240,margin:1}):null})
 }
 if(path==='/settings'&&post){
 const data=await json(req)
 if(data.name?.trim())me.name=data.name.trim().slice(0,32)
 if(local){config.auto=auto=!!data.auto;save()}
 return reply({})
 }
 if(path==='/file'&&!post){
 const item=items.find(x=>x.id===u.searchParams.get('id')&&x.size!=null&&visible(x))
 check(item,404)
 res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(item.name).replace(/'/g,'%27'))
 res.setHeader('Content-Type','application/octet-stream')
 res.setHeader('Content-Length',item.size)
 return await pipeline(fs.createReadStream(dir+'/'+item.id),res)
 }
 check(post&&['/file','/text','/clip/'+shortcut].includes(path),404)
 const to=hook?'host':u.searchParams.get('to')||''
 const target=[...devices.values()].find(d=>d.id===to)
 check(hook||!to||target)
 const item={id:token(),from:me.id,sender:me.name,to,target:target?.name}
 if(path==='/file'){
 item.name=u.searchParams.get('name')?.replace(/[\x00-\x1f/\\]/g,'_').slice(0,255)
 check(item.name)
 item.size=Number(req.headers['content-length'])
 check(Number.isSafeInteger(item.size)&&item.size>=0)
 const file=dir+'/'+item.id
 try{
 const out=fs.createWriteStream(file)
 await pipeline(req,out)
 check(out.bytesWritten===item.size)
 }catch(e){fs.rm(file,{force:true},()=>{});throw e}
 }else{
 item.text=(await json(req)).text
 check(typeof item.text==='string'&&item.text.length>0)
 if(auto&&hook)item.copied=await copyWindows(item.text)
 }
 item.time=Date.now()
 items.unshift(item);prune()
 reply({ok:true,copied:item.copied})
 }catch(e){if(!res.headersSent)res.writeHead(e.status||500);res.end()}
}).listen(port,'0.0.0.0',()=>{
 const url='http://localhost:'+port
 console.log('Relay ready at '+url)
 if(process.argv.includes('--open'))spawn('explorer.exe',[url],{windowsHide:true}).on('error',()=>console.log('Open '+url+' in your browser'))
})

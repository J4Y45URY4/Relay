import {getStore} from '@netlify/blobs'
import {randomBytes,randomInt} from 'node:crypto'
const token=()=>randomBytes(20).toString('hex')
const valid=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x)
const hour=3600000
const check=(value,status=400)=>{if(!value)throw Object.assign(Error(),{status})}
const reply=value=>Response.json(value,{headers:{'Cache-Control':'no-store'}})
const clean=name=>String(name||'Device').trim().slice(0,32)||'Device'
const partSize=3*1024*1024
function member(body){
 return {id:token(),secret:token(),hook:token(),reader:token(),name:clean(body.name),phone:!!body.phone,seen:Date.now()}
}
function credentials(room,user){
 return {room,id:user.id,secret:user.secret}
}
async function change(store,key,fn){
 for(let i=0;i<8;i++){
  const record=await store.getWithMetadata(key,{type:'json'})
  check(record,401)
  const result=fn(record.data)
  const saved=await store.setJSON(key,record.data,{onlyIfMatch:record.etag})
  if(saved.modified)return result
 }
 check(false,409)
}
function visible(item,user){
 return !item.to||item.to===user.id||item.from===user.id
}
function publish(room,item){
 room.items=[item,...room.items.filter(x=>Date.now()-x.time<hour)].slice(0,100)
 room.updated=Date.now()
}
export default async function handler(req,context){
 try{
  check(req.method==='POST',405)
  const url=new URL(req.url),action=url.searchParams.get('action')
  const store=getStore({name:'relay-rooms',consistency:'strong'})
  const binary=action==='put'
  const body=binary?{}:await req.json()
  const now=Date.now()
  if(action==='create'){
   const room=token(),user=member(body)
   await store.setJSON('room/'+room,{members:[user],items:[],updated:now})
   return reply(credentials(room,user))
  }
  if(action==='join'){
   const source=(context.ip||'unknown').replace(/[^a-z0-9]/gi,'_')
   const attempts='attempts/'+source+'/'+Math.floor(now/60000)
   await store.setJSON(attempts,{count:0,expires:now+120000},{onlyIfNew:true})
   await change(store,attempts,x=>{check(x.count<6,429);x.count++})
   const pin=String(body.pin)
   check(/^[0-9]{6}$/.test(pin))
   const room=await change(store,'pin/'+pin,entry=>{
    check(!entry.used&&entry.expires>now,410)
    entry.used=true
    return entry.room
   })
   const user=member(body)
   await change(store,'room/'+room,data=>{data.members.push(user);data.updated=now})
   return reply(credentials(room,user))
  }
  const hook=action==='clip'
  const room=hook?url.searchParams.get('room'):req.headers.get('x-room')
  const secret=hook?url.searchParams.get('key'):req.headers.get('x-secret')
  check(valid(room)&&valid(secret),401)
  const key='room/'+room
  const auth=data=>{
   const user=data?.members.find(x=>(hook?x.hook:action==='latest'?x.reader:x.secret)===secret)
   check(user,401)
   return user
  }
  if(action==='nearby'){
   await change(store,key,d=>{
    const user=auth(d)
    const peer=d.members.find(x=>x.id===body.to)
    check(peer&&peer!==user)
    check(!body.sdp||(typeof body.sdp==='string'&&body.sdp.length<=16000))
    check(!body.nonce||valid(body.nonce))
    user.nearby=body.nonce?{to:peer.id,nonce:body.nonce,reply:valid(body.reply)?body.reply:null,sdp:body.sdp||'',time:now}:null
    user.seen=now
   })
   return reply({ok:true})
  }
  if(hook||action==='text'||action==='file'||action==='rename'||action==='rotate'){
   if(action==='file'&&valid(body.upload)){
    const owner=auth(await store.get(key,{type:'json'}))
    await store.setJSON('expires/'+room+'/'+owner.id+'/'+body.upload,{expires:now+3600000})
   }
   const item=await change(store,key,data=>{
    const user=auth(data)
    if(action==='rename'){user.name=clean(body.name);return {}}
    if(action==='rotate'){user.hook=token();user.reader=token();return {}}
    const to=hook?user.id:body.to||''
    const target=data.members.find(x=>x.id===to)
    check(!to||target)
    const share={id:token(),time:now,from:hook?'shortcut':user.id,sender:hook?'iPhone Shortcut':user.name,to,target:target?.name}
    if(action==='file'){
     check(valid(body.upload)&&Number.isSafeInteger(body.size)&&body.size>=0)
     check(typeof body.fileKey==='string'&&/^[A-Za-z0-9+/]{43}=$/.test(body.fileKey))
     Object.assign(share,{name:cleanFile(body.name),size:body.size,upload:body.upload,fileKey:body.fileKey})
    }else{
     check(typeof body.text==='string'&&body.text.length>0&&body.text.length<=60000)
     share.text=body.text
    }
    publish(data,share)
    return {ok:true,id:share.id}
   })
   return reply(item)
  }
  let data=await store.get(key,{type:'json'})
  const user=auth(data)
  if(action==='state'){
   if(now-user.seen>15000){
    data=await change(store,key,d=>{auth(d).seen=now;d.updated=now;return d})
   }
   const info=({id,name,phone,nearby})=>({id,name,phone,nearby:nearby?.to===user.id&&now-nearby.time<90000?nearby:undefined})
   const items=data.items.filter(x=>now-x.time<hour&&visible(x,user))
   const changed=body.last!==items[0]?.id||body.count!==items.length
   return reply({me:info(user),devices:data.members.filter(x=>x.id===user.id||now-x.seen<40000).map(info),
    items:changed?items:undefined})
  }
  if(action==='invite'){
   for(let i=0;i<10;i++){
    const pin=String(randomInt(100000,1000000))
    if((await store.setJSON('pin/'+pin,{room,expires:now+300000},{onlyIfNew:true})).modified)return reply({pin})
   }
   check(false,503)
  }
  if(action==='shortcut')return reply({key:user.hook,reader:user.reader})
  if(action==='latest'){
   const clip=data.items.find(x=>x.from==='shortcut'&&x.to===user.id&&now-x.time<hour)
   return reply(clip?{id:clip.id,text:clip.text,time:clip.time}:{})
  }
  const n=Number(url.searchParams.get('n'))
  check(Number.isSafeInteger(n)&&n>=0)
  if(binary){
   const upload=url.searchParams.get('upload')
   check(valid(upload))
   const bytes=await req.arrayBuffer()
   check(bytes.byteLength>28&&bytes.byteLength<=partSize+28)
   const object='parts/'+room+'/'+user.id+'/'+upload+'/'+n
   await Promise.all([store.set(object,bytes,{onlyIfNew:true}),n%16===0&&store.setJSON('expires/'+room+'/'+user.id+'/'+upload,{expires:now+3600000})])
   return reply({ok:true})
  }
  if(action==='get'){
   const item=data.items.find(x=>x.id===body.id&&x.upload&&visible(x,user)&&now-x.time<hour)
   check(item&&n<Math.ceil(item.size/partSize),404)
   const bytes=await store.get('parts/'+room+'/'+item.from+'/'+item.upload+'/'+n,{type:'arrayBuffer'})
   check(bytes,404)
   return new Response(bytes,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'no-store'}})
  }
  check(false,404)
 }catch(err){return replyError(err.status||500)}
}
function cleanFile(name){return String(name||'file').replace(/[\x00-\x1f/\\]/g,'_').slice(0,255)}
function replyError(status){return new Response(null,{status})}
export const config={rateLimit:{windowSize:60,windowLimit:600,aggregateBy:['ip']}}

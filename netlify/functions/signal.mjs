import {getStore} from '@netlify/blobs'

// Store only encrypted WebRTC descriptions. Neither the invite key nor file
// payloads reach this endpoint. A conditional update admits one answer.
export default async function handler(request){
 const fail=status=>new Response(null,{status})
 if(request.method!=='POST'||request.headers.get('content-type')!=='application/json')return fail(405)
 const raw=await request.text()
 if(raw.length>32000)return fail(413)
 const {id,action,data}=JSON.parse(raw)||{}
 if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))return fail(400)
 const store=getStore({name:'relay-invites',consistency:'strong'})
 const valid=typeof data==='string'&&/^[A-Za-z0-9+/=]{48,30000}$/.test(data)
 const reply=value=>Response.json(value,{headers:{'Cache-Control':'no-store'}})
 if(action==='create'&&valid){
  const result=await store.setJSON(id,{offer:data,expires:Date.now()+120000},{onlyIfNew:true})
  return result.modified?reply({ok:true}):fail(409)
 }
 const record=await store.getWithMetadata(id,{type:'json'})
 if(!record)return fail(404)
 const entry=record.data
 if(action==='close'||Date.now()>=entry.expires){
  await store.delete(id)
  return action==='close'?reply({ok:true}):fail(410)
 }
 if(action==='poll')return reply({answer:entry.answer||null})
 if(entry.answer)return fail(409)
 if(action==='open')return reply({offer:entry.offer})
 if(action==='answer'&&valid){
  const result=await store.setJSON(id,{answer:data,expires:entry.expires},{onlyIfMatch:record.etag})
  return result.modified?reply({ok:true}):fail(409)
 }
 return fail(400)
}

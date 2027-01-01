import {getStore} from '@netlify/blobs'
export default async function cleanup(){
 const store=getStore({name:'relay-rooms',consistency:'strong'})
 const now=Date.now()
 for(const prefix of ['expires/','pin/','attempts/','room/']){
  const {blobs}=await store.list({prefix})
  for(const {key} of blobs){
   const data=await store.get(key,{type:'json'})
   if(!data||now<(data.expires??data.updated+86400000))continue
   if(prefix==='expires/'){
    const parts=await store.list({prefix:'parts/'+key.slice(prefix.length)+'/'})
    for(let i=0;i<parts.blobs.length;i+=12){
     await Promise.all(parts.blobs.slice(i,i+12).map(piece=>store.delete(piece.key)))
    }
   }
   await store.delete(key)
  }
 }
}
export const config={schedule:'*/15 * * * *'}

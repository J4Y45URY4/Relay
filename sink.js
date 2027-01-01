// A dedicated worker keeps synchronous disk writes off the UI thread.
let handle, writer, directory, key, size, count=0
let pending=[], pendingSize=0, fallback=[],stream=false
async function begin(msg){
 key=msg.key
 size=msg.size
 stream=msg.stream===true
 if(navigator.storage?.getDirectory && self.FileSystemFileHandle?.prototype.createSyncAccessHandle){
  directory=await (await navigator.storage.getDirectory()).getDirectoryHandle('relay-inbox',{create:true})
  handle=await directory.getFileHandle(key,{create:true})
  writer=await handle.createSyncAccessHandle()
 }
 postMessage({type:'ready'})
}
function flush(){
 if(!pendingSize)return
 const block=new Uint8Array(pendingSize)
 let offset=0
 for(const part of pending){block.set(new Uint8Array(part),offset);offset+=part.byteLength}
 if(writer){
  if(writer.write(block,{at:count})!==pendingSize)throw Error('Incomplete disk write')
 }else fallback.push(new Blob([block]))
 count+=pendingSize
 pending=[];pendingSize=0
}
async function discard(){
 writer?.close()
 writer=null
 if(directory)await directory.removeEntry(key).catch(()=>{})
}
self.onmessage=async({data})=>{
 try{
  if(data.type==='start')return await begin(data)
  if(data.type==='cancel'){await discard();return close()}
  if(data.type==='end'){
   flush()
   if(count!==size)throw Error('File incomplete')
   writer?.close()
   writer=null
   const file=handle?await handle.getFile():new Blob(fallback,{type:'application/octet-stream'})
   if(file.size!==size)throw Error('Size mismatch')
   postMessage({type:'saved',file,key:handle?key:null})
   return close()
  }
  if(!(data instanceof ArrayBuffer)||!data.byteLength||count+pendingSize+data.byteLength>size)throw Error('Invalid block')
  pending.push(data)
  pendingSize+=data.byteLength
  if(!stream||pendingSize>=512*1024){flush();postMessage({type:"written",count})}
 }catch{
  await discard().catch(()=>{})
  postMessage({type:'failed'})
  close()
 }
}



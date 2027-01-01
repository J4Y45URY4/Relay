const QR=require('qrcode')
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(20)),x=>x.toString(16).padStart(2,'0')).join('')
const chunkSize=3*1024*1024
const pause=ms=>new Promise(done=>setTimeout(done,ms))
const endpoint='/.netlify/functions/room?action='
const storage='relay-room-v1'
const autoKey='relay-auto-copy'
const label=(id,n)=>new TextEncoder().encode(id+'-'+n)
async function release(key){
 if(!key)return
 try{const root=await navigator.storage.getDirectory();await (await root.getDirectoryHandle('relay-inbox')).removeEntry(key)}catch{}
}
async function clearOld(){
 try{
  const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('relay-inbox')
  for await(const [id,handle] of dir.entries()){
   if((await handle.getFile()).lastModified<Date.now()-3600000)await release(id)
  }
 }catch{}
}
window.RelayDirect=({$,name,phone,render,show,modal,toast,copy,drainUploads})=>{
 const state={me:{id:'',name,phone},items:[],devices:[]}
 let session=JSON.parse(localStorage.getItem(storage)||'null')
 let timer,sequence=0,uploading=false
 const downloads=new Map()
 const seen=new Set()
 let hosted=[],localItems=[]
 const nearby=require('./nearby')({$,api,state,show,modal,toast,record,sync,random})
 function refreshItems(){
  state.items=[...localItems,...hosted].sort((a,b)=>b.time-a.time)
  for(const item of state.items)if(downloads.has(item.id))item.url=downloads.get(item.id).url
  render()
  bindDownloads()
 }
 function record(fields,file,key){
  const item={...fields,id:random(),time:Date.now(),nearby:true}
  if(file)downloads.set(item.id,{url:URL.createObjectURL(file),key})
  localItems.unshift(item)
  refreshItems()
 }
 let initialized=false
 async function api(action,body={},signal){
  const binary=body instanceof Uint8Array
  const headers={'Content-Type':binary?'application/octet-stream':'application/json'}
  if(session){headers['x-room']=session.room;headers['x-secret']=session.secret}
  const response=await fetch(endpoint+action,{method:'POST',headers,body:binary?body:JSON.stringify(body),signal})
  if(!response.ok){
   const err=Error(response.status===429?'Too many requests. Wait a minute.':action==='join'?'PIN expired, already used or incorrect.':'Relay could not complete this request.')
   err.status=response.status
   throw err
  }
  return action.startsWith('get&')?response.arrayBuffer():response.json()
 }
 function schedule(){
  clearTimeout(timer)
  if(session&&!document.hidden)timer=setTimeout(sync,localStorage.getItem(autoKey)==='yes'?1200:state.devices.length>1?2000:5000)
 }
 async function sync(){
  if(!session)return
  const run=++sequence
  try{
   const result=await api('state',{last:hosted[0]?.id,count:hosted.length})
   if(sequence!==run)return
   state.me=result.me;state.devices=result.devices
   if(result.items)hosted=result.items
   $('.status').classList.remove('offline')
   $('#status').textContent='Connected'
   localItems=localItems.filter(item=>Date.now()-item.time<3600000).slice(0,100)
   refreshItems()
   nearby.update()
   if(!result.items){initialized=true;return}
   for(const [id,d] of downloads){
    if(!state.items.some(x=>x.id===id)){URL.revokeObjectURL(d.url);release(d.key);downloads.delete(id)}
   }
   const latest=state.items.find(x=>x.from==='shortcut'&&!seen.has(x.id))
   for(const x of state.items)seen.add(x.id)
   if(initialized&&latest&&localStorage.getItem(autoKey)==='yes'){
    try{await navigator.clipboard.writeText(latest.text);toast('Copied to clipboard')}
    catch{toast('Text received · Open Activity to copy')}
   }
   initialized=true
  }catch(e){
   if(sequence!==run)return
   if(e.status===401){session=null;localStorage.removeItem(storage);return start()}
   $('.status').classList.add('offline');$('#status').textContent='Reconnecting'
  }finally{if(sequence===run)schedule()}
 }
 async function enter(pin){
  const next=await api(pin?'join':'create',{pin,name,phone})
  session=next
  hosted=[];localItems=[];state.items=[];seen.clear();initialized=false
  localStorage.setItem(storage,JSON.stringify(next))
  localStorage.removeItem(autoKey)
  history.replaceState(null,'','/')
  modal.close()
  await sync()
 }
 function join(pin=''){
  show('<h2>Join a device</h2><p>Enter the six-digit PIN shown under Add device. Joining switches this browser to that shared room.</p><form><input required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="Enter PIN"><p id="error"></p><button class="primary">Join</button></form>')
  $('article input').value=pin
  $('article form').onsubmit=async e=>{
   e.preventDefault()
   const button=$('article form button')
   button.disabled=true
   try{await enter($('article input').value)}
   catch(err){button.disabled=false;$('#error').textContent=err.message}
  }
 }
 async function start(){
  const match=location.hash.match(/^#join=(\d{6})$/)
  if(match){
   history.replaceState(null,'','/')
   join(match[1])
   modal.addEventListener('close',()=>{if(!session)start()},{once:true})
   return
  }
  if(!session){
   try{await enter()}catch{show('<h2>Unable to connect</h2><p>Check your network and reload Relay.</p>')}
  }else await sync()
  clearOld()
 }
 async function pair(){
  if(nearby.active()||nearby.waiting())return toast('End Nearby before switching rooms')
  if(!session)return join()
  show('<h2>Add device</h2><button id="joinRoom">Enter a PIN</button><div id="pairInfo">Creating invite…</div>')
  $('#joinRoom').onclick=()=>join()
  try{
   const {pin}=await api('invite')
   const url=location.origin+'/#join='+pin
   const qr=await QR.toDataURL(url,{width:320,margin:2})
   if(!$('#pairInfo'))return
   $('#pairInfo').innerHTML='<p>Scan this QR code or open Relay on the other device and choose Add device → Enter a PIN.</p><img alt="Room invite" src="'+qr+'"><code>'+pin+'</code><button id="invite">Copy invite link</button><p>Single use · 5 minutes. Joining gives access to shared activity.</p>'
   $('#invite').onclick=async()=>{await copy(url);if($('#invite'))$('#invite').textContent='Link copied'}
  }catch{if($('#pairInfo'))$('#pairInfo').textContent='Invite unavailable. Try again.'}
 }
 async function shortcut(){
  try{
   const {key,reader}=await api('shortcut')
   const url=location.origin+endpoint+'clip&room='+session.room+'&key='+key
   const qr=await QR.toDataURL(url,{width:340,margin:2})
   show('<h2>iPhone clipboard</h2><p>Copy this private QR link on your iPhone. Anyone with it can send text to this browser.</p><img src="'+qr+'"><button id="link">Copy link</button><label><input id="auto" type="checkbox"> Copy incoming text while this tab is active</label><ol><li>In Shortcuts add Get Clipboard, then Get Text from Input.</li><li>Add Get Contents of URL with this link. Choose POST → JSON. Add a Text field named <b>text</b> with the previous Text output.</li><li>Assign the shortcut to Back Tap. Find received text in Activity.</li></ol><p>Browsers can block automatic copying. For background Ctrl+V use the Windows helper.</p><button id="receiver">Copy Windows helper code</button><button id="rotate">Revoke both codes</button>')
   $('#link').onclick=()=>copy(url)
   $('#auto').checked=localStorage.getItem(autoKey)==='yes'
   $('#auto').onchange=e=>{localStorage.setItem(autoKey,e.target.checked?'yes':'no');schedule()}
   $('#receiver').onclick=async()=>{await copy(session.room+'.'+reader);$('#receiver').textContent='Copied · Paste into Clipboard.cmd'}
   $('#rotate').onclick=async()=>{await api('rotate');await shortcut()}
  }catch{toast('Could not open clipboard setup')}
 }
 async function file(file,to,route){
  if(route)return nearby.sendFile(file,to)
  const upload=random(),controller=new AbortController(),signal=controller.signal
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt'])
  const fileKey=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('raw',key))))
  $('#cancel').onclick=()=>controller.abort()
  uploading=true
  try{
   let next=0,done=0
   async function part(){
    while(next*chunkSize<file.size){
     signal.throwIfAborted()
     const n=next++,offset=n*chunkSize
     const bytes=await file.slice(offset,offset+chunkSize).arrayBuffer()
     const iv=crypto.getRandomValues(new Uint8Array(12))
     const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:label(upload,n)},key,bytes)
     const payload=new Uint8Array(ciphertext.byteLength+12)
     payload.set(iv);payload.set(new Uint8Array(ciphertext),12)
     await retry(()=>api('put&upload='+upload+'&n='+n,payload,signal),signal)
     done+=bytes.byteLength
     $('progress').value=done/file.size
    }
   }
   await Promise.all(Array.from({length:phone?3:5},part))
   const {id}=await api('file',{upload,fileKey,to,name:file.name,size:file.size},signal)
   downloads.set(id,{url:URL.createObjectURL(file)})
   sync()
  }finally{controller.abort();uploading=false}
 }
 async function retry(fn,signal){
  for(let attempt=0;;attempt++){
   try{return await fn()}catch(e){
    if(signal.aborted||attempt>=3||(e.status<500&&e.status!==429))throw e
    await pause((e.status===429?3000:400)*2**attempt)
   }
  }
 }
 function bindDownloads(){
  for(const link of document.querySelectorAll('#items a[data-hosted]')){
   const item=state.items.find(x=>x.id===link.dataset.hosted)
   if(item?.url){link.href=item.url;link.onclick=null;link.textContent='Save';continue}
   if(item)link.onclick=e=>{e.preventDefault();download(item,link)}
  }
 }
 async function download(item,link){
  const bar=$('#progress')
  if(uploading||!bar.hidden)return toast('Finish the active transfer first')
  bar.hidden=false
  $('progress').value=0
  $('#progress span').textContent=item.name
  const controller=new AbortController(),signal=controller.signal
  $('#cancel').onclick=()=>controller.abort()
  const worker=new Worker('/sink.js')
  let resolve,reject
  const receive=()=>new Promise((yes,no)=>{resolve=yes;reject=no})
  worker.onmessage=e=>e.data.type==='failed'?reject(Error('Check available browser storage')):resolve(e.data)
  worker.onerror=()=>reject(Error('Storage unavailable'))
  signal.onabort=()=>reject(Error('Download cancelled'))
  try{
   let ready=receive()
   worker.postMessage({type:'start',size:item.size,key:random()})
   await ready
   const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(item.fileKey),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt'])
   const total=Math.ceil(item.size/chunkSize),windowSize=phone?3:5
   const pending=new Map()
   function preload(n){
    if(n>=total)return
    pending.set(n,retry(()=>api('get&n='+n,{id:item.id},signal),signal)
     .then(bytes=>crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(bytes,0,12),additionalData:label(item.upload,n)},key,new Uint8Array(bytes,12)))
     .catch(error=>({error})))
   }
   for(let n=0;n<windowSize;n++)preload(n)
   for(let n=0;n<total;n++){
    const block=await pending.get(n)
    pending.delete(n)
    if(block.error)throw block.error
    preload(n+windowSize)
    signal.throwIfAborted()
    ready=receive()
    worker.postMessage(block,[block])
    await ready
    $('progress').value=Math.min(1,(n+1)*chunkSize/item.size)
   }
   ready=receive()
   worker.postMessage({type:'end'})
   const result=await ready
   const url=URL.createObjectURL(result.file)
   downloads.set(item.id,{url,key:result.key})
   item.url=url
   link.href=url;link.onclick=null
   bindDownloads()
   const save=document.createElement('a')
   save.href=url;save.download=item.name
   document.body.append(save);save.click();save.remove()
   toast('Download ready · Tap Save again if needed')
  }catch(err){
   worker.postMessage({type:'cancel'})
   toast(signal.aborted?'Download cancelled':err.message)
  }finally{controller.abort();bar.hidden=true;drainUploads()}
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else sync()})
 window.addEventListener('pagehide',e=>{if(!e.persisted)for(const d of downloads.values())release(d.key)})
 return {state,start,pair,shortcut,file,join,nearby:nearby.active,
  ready(){if(nearby.waiting()){toast('Waiting for the other device to connect');return false}if(!session)toast('Still connecting. Please try again.');return !!session},
  async rename(value){await api('rename',{name:value});await sync()},
  async text(text,to){if(nearby.active())return nearby.sendText(text);await api('text',{text,to});sync()}
 }
}

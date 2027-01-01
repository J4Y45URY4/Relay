const QR=require('qrcode')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const random=()=>crypto.randomUUID().replaceAll('-','')
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const base64=b=>btoa(String.fromCharCode(...b))
const maxFile=512*1024*1024

async function signal(id,action,data){
 const response=await fetch('/.netlify/functions/signal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action,data}),keepalive:action==='close'})
 if(!response.ok)throw Error([404,409,410].includes(response.status)?'Invite expired or already used. Create another invite.':'Pairing service unavailable. Try again.')
 return response.json()
}
async function codec(secret){
 const key=await crypto.subtle.importKey('raw',bytes(secret),{name:'AES-GCM'},false,['encrypt','decrypt'])
 return {
  async seal(desc){
   const iv=crypto.getRandomValues(new Uint8Array(12))
   const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(desc)))
   return base64(iv)+base64(new Uint8Array(data))
  },
  async read(value){
   const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(value.slice(0,16))},key,bytes(value.slice(16)))
   return JSON.parse(new TextDecoder().decode(raw))
  }
 }
}
async function gather(pc,desc){
 await pc.setLocalDescription(desc)
 const until=Date.now()+4200
 while(pc.iceGatheringState!=='complete'&&Date.now()<until)await wait(80)
 return pc.localDescription
}
window.RelayDirect=({$,name,phone,render,show,modal,toast,copy})=>{
 const me={name,phone,id:random()}
 const state={me,items:[],devices:[me]}
 const peers=new Map()
 let invitation=null
 function update(){
  state.devices=[me,...Array.from(peers.values(),p=>p.device)]
  $('#status').textContent=peers.size?'Connected':'Direct sharing'
  $('#drop p').textContent=peers.size?'Direct transfer · Keep both tabs open':'Add a device to share directly between browsers'
  render()
 }
 function prune(){
  while(state.items.length>100||state.items.at(-1)?.time<Date.now()-3600000){
   const old=state.items.pop()
   if(old.url)URL.revokeObjectURL(old.url)
  }
 }
 function record(item){
  state.items.unshift({...item,id:random(),time:Date.now()})
  prune()
  update()
 }
 function attach(pc,ch,session){
  const device={name:'Device',id:random(),phone:false}
  const peer={device,ch,pc,acks:new Set()}
  let current=null
  ch.binaryType='arraybuffer'
  const send=msg=>ch.send(JSON.stringify(msg))
  function disconnect(){
   if(peers.delete(device.id)){update();toast(device.name+' disconnected')}
   pc.close()
  }
  ch.onclose=disconnect
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')disconnect()}
  ch.onopen=()=>{
   if(invitation===session){invitation=null;modal.close()}
   session.connected=true
   send({type:'hello',name:me.name,phone})
  }
  ch.onmessage=event=>{
   try{
    if(typeof event.data!=='string'){
     if(!current||!event.data.byteLength||(current.received+=event.data.byteLength)>current.size)throw Error()
     current.parts.push(event.data)
     return
    }
    const m=JSON.parse(event.data)
    if(m.type==='hello'){
     device.name=String(m.name).slice(0,32)||'Device'
     device.phone=!!m.phone
     peers.set(device.id,peer)
     update()
     return
    }
    if(!peers.has(device.id))throw Error()
    const source={from:device.id,sender:device.name}
    if(m.type==='text'&&typeof m.text==='string'&&m.text.length){
     record({...source,text:m.text})
    }else if(m.type==='file'&&Number.isSafeInteger(m.size)&&m.size>=0&&m.size<=maxFile){
     current={name:String(m.name).slice(0,255),size:m.size,received:0,parts:[]}
    }else if(m.type==='end'&&current&&current.received===current.size){
     const {name,size,parts}=current
     const url=URL.createObjectURL(new Blob(parts,{type:'application/octet-stream'}))
     current=null
     record({...source,name,size,url})
     send({type:'ack',id:m.id})
    }else if(m.type==='ack'&&peer.pending===m.id)peer.acks.add(m.id)
    else if(m.type==='cancel')current=null
    else throw Error()
   }catch{disconnect()}
  }
 }
 function stop(session){
  if(session.connected)return
  session.cancelled=true
  session.pc.close()
  if(session.owner)signal(session.id,'close').catch(()=>{})
  if(invitation===session)invitation=null
 }
 modal.addEventListener('close',()=>{if(invitation&&!modal.open)stop(invitation)})
 window.addEventListener('pagehide',()=>{if(invitation)stop(invitation)})
 async function pair(link){
  if(!window.RTCPeerConnection||!crypto.subtle)return show('<h2>Browser unavailable</h2><p>Open Relay over HTTPS in a browser with WebRTC support.</p>')
  const owner=!link
  const [id,secret]=link?link.split('.'):[random(),base64(crypto.getRandomValues(new Uint8Array(32)))]
  const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
  const session={owner,id,pc}
  invitation=session
  show('<h2>'+(owner?'Add device':'Connecting')+'</h2><p>Preparing an encrypted connection…</p>')
  try{
   const cipher=await codec(secret)
   if(owner){
    attach(pc,pc.createDataChannel('relay'),session)
    const offer=await gather(pc,await pc.createOffer())
    if(session.cancelled)return
    await signal(id,'create',await cipher.seal(offer))
    const url=location.origin+'/#join='+id+'.'+secret
    const qr=await QR.toDataURL(url,{width:300,margin:2})
    if(session.cancelled){stop(session);return}
    show('<h2>Add device</h2><p>Scan with the other device or send it this private link. Keep both pages open.</p><img alt="Single-use invitation" src="'+qr+'"><button class="primary" id="invite">Copy invite link</button><p>One device per link. Expires in 2 minutes. Use the same Wi-Fi for best results.</p>')
    $('#invite').onclick=async()=>{await copy(url);if($('#invite'))$('#invite').textContent='Link copied'}
    let answer
    const until=Date.now()+120000
    while(Date.now()<until&&!session.cancelled){
     await wait(1800)
     if(session.cancelled)return
     answer=(await signal(id,'poll')).answer
     if(answer)break
    }
    if(!answer)throw Error('Invite expired. Create a new link.')
    await pc.setRemoteDescription(await cipher.read(answer))
    signal(id,'close').catch(()=>{})
   }else{
    pc.ondatachannel=e=>attach(pc,e.channel,session)
    const {offer}=await signal(id,'open')
    await pc.setRemoteDescription(await cipher.read(offer))
    const answer=await gather(pc,await pc.createAnswer())
    if(session.cancelled)return
    await signal(id,'answer',await cipher.seal(answer))
   }
   const until=Date.now()+20000
   while(!session.connected&&!session.cancelled&&Date.now()<until)await wait(200)
   if(!session.connected)throw Error('No direct connection. Keep both pages open on the same Wi-Fi and try a fresh invite.')
  }catch(err){
   if(session.cancelled||session.connected)return
   stop(session)
   show('<h2>Could not connect</h2><p></p>')
   $('article p').textContent=err.message
  }
 }
 function targets(to){
  const list=to?[peers.get(to)]:[...peers.values()]
  if(!list.length||list.some(p=>p?.ch.readyState!=='open'))throw Error('Disconnected')
  return list
 }
 function outgoing(to){return {from:me.id,sender:me.name,target:to?peers.get(to)?.device.name:'All devices'}}
 async function file(file,to){
  if(file.size>maxFile)throw Error('File exceeds the 512 MB browser limit.')
  const list=targets(to),id=random()
  const send=data=>list.forEach(p=>p.ch.send(data))
  let cancelled=false
  $('#cancel').onclick=()=>{cancelled=true}
  const check=()=>{if(cancelled||list.some(p=>p.ch.readyState!=='open'))throw Error('Transfer interrupted')}
  try{
   list.forEach(p=>p.pending=id)
   send(JSON.stringify({type:'file',name:file.name,size:file.size}))
   for(let offset=0;offset<file.size;){
    check()
    const until=Date.now()+30000
    while(list.some(p=>p.ch.bufferedAmount>1024*1024)){
     check()
     if(Date.now()>until)throw Error('Connection stalled')
     await wait(12)
    }
    const chunk=await file.slice(offset,offset+16384).arrayBuffer()
    check()
    send(chunk)
    offset+=chunk.byteLength
    $('progress').value=offset/file.size
   }
   send(JSON.stringify({type:'end',id}))
   const deadline=Date.now()+30000
   while(!list.every(p=>p.acks.has(id))){
    check()
    if(Date.now()>deadline)throw Error('Delivery unconfirmed')
    await wait(60)
   }
   record({...outgoing(to),name:file.name,size:file.size,url:URL.createObjectURL(file)})
  }catch(err){
   for(const p of list)if(p.ch.readyState==='open')p.ch.send('{"type":"cancel"}')
   throw err
  }finally{list.forEach(p=>{p.acks.delete(id);p.pending=null})}
 }
 return {state,pair,file,
  ready(to){if(!peers.size){pair();return false}if(to&&!peers.has(to)){toast('Select a connected device');return false}return true},
  text(text,to){
   const msg=JSON.stringify({type:'text',text})
   if(new Blob([msg]).size>64000)throw Error('Send long text as a file')
   targets(to).forEach(p=>p.ch.send(msg))
   record({...outgoing(to),text})
  },
  rename(value){
   me.name=value.trim().slice(0,32)||name
   peers.forEach(p=>p.ch.send(JSON.stringify({type:'hello',name:me.name,phone})))
   update()
  },
  start(){
   update()
   setInterval(()=>{prune();update()},30000)
   if(location.hash.startsWith('#join=')){
    const link=location.hash.slice(6)
    history.replaceState(null,'','/')
    show('<h2>Join device?</h2><p>Only join a device you trust. It can see your network address and send you files or text. Keep this tab open.</p><button class="primary" id="accept">Connect</button>')
    $('#accept').onclick=()=>pair(link)
   }
  }
 }
}


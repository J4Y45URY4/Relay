// Optional one-to-one LAN route. Only the WebRTC handshake goes through Relay.
module.exports=function nearby({$,api,state,show,modal,toast,record,sync,random}){
 const button=$('#nearby')
 const ignored=new Set()
 let link,request
 button.hidden=!window.RTCPeerConnection
 const sleep=ms=>new Promise(done=>setTimeout(done,ms))
 function ui(){
  button.textContent=link?(link.open?'Nearby · '+link.peer.name:'Connecting…'):request?'Accept nearby':'Nearby'
  button.classList.toggle('linked',!!link?.open)
  button.classList.toggle('requested',!!request)
  if(link?.open)$('#target').value=link.peer.id
  $('#target').disabled=!!link
  $('#drop p').textContent=link?.open?'Direct transfer · Keep both tabs open':'Share files in original quality'
 }
 function stop(l,notice){
  if(link!==l)return
  link=null
  clearTimeout(l.timer)
  l.incoming?.worker.postMessage({type:'cancel'})
  l.pc.close()
  api('nearby',{to:l.peer.id}).catch(()=>{})
  ui()
  if(notice)toast(notice)
 }
 function attach(l,ch){
  if(link!==l||l.ch)return ch.close()
  l.ch=ch
  ch.binaryType='arraybuffer'
  const send=m=>ch.send(JSON.stringify(m))
  ch.onopen=()=>{
   if(link!==l)return ch.close()
   clearTimeout(l.timer)
   l.open=true
   ui()
   toast('Nearby connected · Files stay on these devices')
  }
  ch.onclose=()=>stop(l,'Nearby disconnected')
  ch.onmessage=({data})=>{
   if(link!==l)return
   try{
    const file=l.incoming
    if(typeof data!=='string'){
     if(!file||file.ended||!data.byteLength||(file.got+=data.byteLength)>file.size)throw Error()
     file.worker.postMessage(data,[data])
     return
    }
    const m=JSON.parse(data)
    if(m.type==='text'&&typeof m.text==='string'){
     record({from:l.peer.id,sender:l.peer.name,text:m.text})
    }else if(m.type==='start'&&!file&&Number.isSafeInteger(m.size)&&m.size>=0){
     const worker=new Worker('/sink.js')
     const item={name:String(m.name).slice(0,255),size:m.size,worker,got:0}
     l.incoming=item
     worker.onerror=()=>stop(l,'Nearby storage unavailable')
     worker.onmessage=({data:result})=>{
      if(link!==l||l.incoming!==item)return
      if(result.type==='ready')send({type:'ready'})
      if(result.type==='written')send({type:'written',count:result.count})
      if(result.type==='failed')stop(l,'Check available storage')
      if(result.type==='saved'){
       record({from:l.peer.id,sender:l.peer.name,name:item.name,size:item.size},result.file,result.key)
       l.incoming=null
       send({type:'saved'})
      }
     }
     worker.postMessage({type:'start',key:random(),size:m.size,stream:true})
    }else if(m.type==='end'&&file&&file.got===file.size){
     file.ended=true
     file.worker.postMessage({type:'end'})
    }else if(m.type==='ready')l.ready=true
    else if(m.type==='written')l.written=m.count
    else if(m.type==='saved')l.saved=true
    else throw Error()
   }catch{stop(l,'Nearby transfer interrupted')}
  }
 }
 async function connect(peer,offer){
  const pc=new RTCPeerConnection({iceServers:[]})
  const l=link={peer,pc,nonce:random(),answering:!!offer}
  l.timer=setTimeout(()=>stop(l,'Connection timed out. Try the same Wi-Fi or use hosted sharing.'),offer?25000:85000)
  ui()
  try{
   if(offer){
    ignored.add(offer.nonce)
    pc.ondatachannel=e=>attach(l,e.channel)
    await pc.setRemoteDescription({type:'offer',sdp:offer.sdp})
   }else attach(l,pc.createDataChannel('relay'))
   await pc.setLocalDescription(offer?await pc.createAnswer():await pc.createOffer())
   const until=Date.now()+3000
   while(pc.iceGatheringState!=='complete'&&Date.now()<until)await sleep(50)
   if(link!==l)return
   await api('nearby',{to:peer.id,nonce:l.nonce,reply:offer?.nonce,sdp:pc.localDescription.sdp})
   sync()
   if(!offer&&!l.open)toast('Choose Accept nearby on '+peer.name)
  }catch{stop(l,'Cannot connect nearby. Use hosted sharing.')}
 }
 function update(){
  if(link){
   const l=link
   const answer=state.devices.find(d=>d.id===l.peer.id)?.nearby
   if(!l.answering&&!l.open&&!l.applied&&answer?.reply===l.nonce){
    l.applied=true
    l.pc.setRemoteDescription({type:'answer',sdp:answer.sdp}).catch(()=>stop(l,'Nearby connection failed'))
   }
  }else{
   const peer=state.devices.find(d=>d.nearby&&!d.nearby.reply&&!ignored.has(d.nearby.nonce))
   if(peer&&peer.nearby.nonce!==request?.nearby.nonce)toast(peer.name+' wants to connect · Tap Accept nearby')
   request=peer
  }
  ui()
 }
 button.onclick=()=>{
  if(link){
   if(confirm('End nearby sharing and return to hosted transfers?'))stop(link,'Hosted sharing enabled')
   return
  }
  const peers=state.devices.filter(d=>d.id!==state.me.id)
  const peer=request||peers.find(d=>d.id===$('#target').value)||(peers.length===1&&peers[0])
  if(!peer)return toast(peers.length?'Select a device under Send to first':'Pair a second device with Add device first')
  const offer=request?.nearby
  show('<h2>Nearby sharing</h2><p id="peerName"></p><p>Files and text go directly between both open tabs over Wi-Fi. Save before leaving. Nearby shares won’t appear in hosted history.</p><button class="primary" id="connectNear"></button>')
  $('#peerName').textContent='Connect to '+peer.name+'? Only accept trusted devices.'
  $('#connectNear').textContent=offer?'Accept nearby':'Request connection'
  $('#connectNear').onclick=()=>{request=null;modal.close();connect(peer,offer)}
 }
 async function sendFile(file,to){
  const l=link
  if(!l?.open||l.peer.id!==to)throw Error('Nearby disconnected. Select the recipient again.')
  const ch=l.ch
  l.written=0;l.ready=false;l.saved=false
  $('#cancel').onclick=()=>stop(l,'Cancelled')
  async function until(condition){
   const deadline=Date.now()+30000
   while(!condition()){
    if(link!==l||Date.now()>deadline)throw Error('Nearby transfer interrupted')
    await sleep(8)
   }
  }
  try{
   ch.send(JSON.stringify({type:'start',name:file.name,size:file.size}))
   await until(()=>l.ready)
   const blockSize=1024*1024
   for(let offset=0;offset<file.size;offset+=blockSize){
    const block=new Uint8Array(await file.slice(offset,offset+blockSize).arrayBuffer())
    await until(()=>ch.bufferedAmount<2*blockSize&&offset-l.written<4*blockSize)
    for(let i=0;i<block.length;i+=32768)ch.send(block.subarray(i,i+32768))
    $('progress').value=(offset+block.length)/file.size
   }
   ch.send('{"type":"end"}')
   await until(()=>l.saved)
   record({from:state.me.id,target:l.peer.name,name:file.name,size:file.size},file)
  }catch(err){stop(l);throw err}
 }
 return {update,sendFile,active:()=>!!link?.open,waiting:()=>link&&!link.open,
  sendText(text){
   if(!link?.open)throw Error('Nearby disconnected')
   const msg=JSON.stringify({type:'text',text})
   if(new Blob([msg]).size>64000)throw Error('Send long text as a file')
   link.ch.send(msg)
   record({from:state.me.id,target:link.peer.name,text})
  }}
}

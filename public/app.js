const $=s=>document.querySelector(s)
const icons={settings:'M10 2h4l.8 2.5 2 .9 2.5-1.1 2 3.5-2 2 .2 2.2 1.8 1.8-1.8 3.7-2.7-.5-1.9 1.4L14 22h-4l-.9-3-2-1.3-2.7.5-1.9-3.6 2-2-.1-2.6-2-1.8 2-3.6 2.8.9 2-1z M15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0',plus:'M5 12h14M12 5v14',folder:'M3 19V5a1 1 0 0 1 1-1h6l3 3h7a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4z M3 10h18',clip:'M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM9 12h6M9 16h4',close:'M6 6l12 12M6 18L18 6',send:'M3 10L21 3l-7 18-3-8zM11 13L21 3',clock:'M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9M12 7v5l3 2'}
const icon=k=>'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[k]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)))
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const canvas=$('#sky'),ctx=canvas.getContext('2d')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
// Finite-support metaballs. All drops contribute to one height field before
// shading, so a narrowing bridge has continuous highlights on both sides.
const pointer={x:0,y:0,active:false}
const masses=[]
let field,curvature,pixels,lastPaint=0,animation=0
function track(e){
 if(reduced.matches)return
 pointer.x=e.clientX/innerWidth
 pointer.y=e.clientY/innerHeight
 pointer.active=true
}
window.addEventListener('pointermove',track,{passive:true})
window.addEventListener('pointerdown',track,{passive:true})
window.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')pointer.active=false})
for(const event of ['blur','pointercancel','pointerleave']){
 window.addEventListener(event,()=>pointer.active=false)
}
document.documentElement.addEventListener('pointerleave',()=>pointer.active=false)

function addMass(id,x,y,r,dt){
 const w=canvas.width,h=canvas.height
 const m=masses[id]??={x,y,r,vx:0,vy:0}
 const px=pointer.x*w,py=pointer.y*h
 if(pointer.active){
  const dx=px-x,dy=py-y
  const range=Math.min(w*.38,h*.51)+r
  const pull=Math.max(0,1-(dx*dx+dy*dy)/(range*range))**2
  x+=dx*pull*.77
  y+=dy*pull*.77
 }
 // Damped springs retain momentum after direction changes.
 const k=39,drag=8.7
 for(let n=0;n<3;n++){
  const step=dt/3
  m.vx+=((x-m.x)*k-drag*m.vx)*step
  m.vy+=((y-m.y)*k-drag*m.vy)*step
  m.x+=m.vx*step
  m.y+=m.vy*step
 }
 m.r+=(r-m.r)*(1-Math.exp(-dt*9))
 if(m.r<.6)return
 const radius=m.r*1.85,inv=1/(radius*radius)
 const left=Math.max(0,Math.floor(m.x-radius)),right=Math.min(w,Math.ceil(m.x+radius))
 const bottom=Math.min(h,Math.ceil(m.y+radius))
 for(let j=Math.max(0,Math.floor(m.y-radius));j<bottom;j++){
  const row=1-(j-m.y)**2*inv
  for(let i=left;i<right;i++){
   const z=row-(i-m.x)**2*inv
   if(z>0){const p=j*w+i,weight=z*z*z;field[p]+=weight;curvature[p]+=weight/radius}
  }
 }
}

function ambient(now){
 const scale=Math.min(1.35,Math.sqrt(520000/(innerWidth*innerHeight)))
 const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
 if(!field||canvas.width!==w||canvas.height!==h){
  canvas.width=w;canvas.height=h
  field=new Float32Array(w*h);curvature=new Float32Array(w*h)
  pixels=ctx.createImageData(w,h)
  masses.length=0
 }
 const dt=Math.max(.001,Math.min(.05,(now-lastPaint)/1000))
 lastPaint=now
 const t=now*.00069,r=Math.min(.177*w,.24*h)
 field.fill(0);curvature.fill(0)
 for(let side=0;side<2;side++){
  const a=t+side*3.6,dir=side?-1:1
  const x=w*side+dir*r*(.31+.16*Math.sin(.85*a))
  const y=h*(side?.41:.59)+r*.38*Math.cos(.77*a)
  const id=side*5
  addMass(id,x,y,r,dt)
  addMass(id+1,x+dir*r*(.64+.3*Math.cos(a)),y+r*.78*Math.sin(.91*a),r*.62,dt)
  addMass(id+2,x+dir*r*(1.36+.48*Math.sin(a*1.54)),y+r*.98*Math.cos(a*1.28),r*.32,dt)
  addMass(id+3,x+dir*r*(.83+.5*Math.cos(a*1.2)),y-r*(1.27+.49*Math.sin(a*1.29)),r*.24,dt)
  addMass(id+4,x+dir*r*(1.32+.37*Math.sin(a*1.15)),y+r*(1.02+.59*Math.cos(1.52*a)),r*.14,dt)
 }
 const data=pixels.data
 // Surface normals from the field slope. The shallower rim picks up a
 // cool reflection; a broad softbox and a narrow glint move over the dome.
 for(let j=0;j<h;j++){
  for(let i=0;i<w;i++){
   const p=j*w+i,q=p*4,v=field[p]
   if(v<.31){data[q+3]=0;continue}
   const dx=field[i?p-1:p]-field[i<w-1?p+1:p]
   const dy=field[j?p-w:p]-field[j<h-1?p+w:p]
   const len=Math.sqrt(dx*dx+dy*dy)+.00001
   const depth=Math.max(0,v-.35)
   const slope=curvature[p]*5.6;const tilt=len/Math.sqrt(len*len+depth*slope*slope)
   const nx=dx/len*tilt,ny=dy/len*tilt,nz=Math.sqrt(Math.max(0,1-tilt*tilt))
   const violet=Math.min(1,Math.max(0,(i/w-.25)*2))
   const light=Math.max(0,-.48*nx-.72*ny+.50*nz)
   const broad=light*light*light*light,p8=broad*broad,p16=p8*p8,glint=p16*p16*broad
   const s2=tilt*tilt,s4=s2*s2,s8=s4*s4,rim=s8*s8*s2
   const shine=Math.max(0,.38*nx+.88*ny+.27*nz),cube=shine*shine*shine,bounce=cube*cube
   const edge=85*rim+130*glint
   data[q]=13+violet*45+broad*(32+74*violet)+edge+bounce*(24+116*violet)
   data[q+1]=27-12*violet+broad*(151-69*violet)+edge+bounce*(151-99*violet)
   data[q+2]=95+26*violet+broad*156+edge+bounce*170+28*tilt
   data[q+3]=Math.min(234,234*(.5+(v-.35)/Math.min(.08,len*.68+.001)))
  }
 }
 ctx.putImageData(pixels,0,0)
}
function animateSky(now){
 if(now-lastPaint>=30)ambient(now)
 animation=requestAnimationFrame(animateSky)
}
function resetSky(){
 cancelAnimationFrame(animation)
 pointer.active=false
 masses.length=0
 ambient(reduced.matches?0:performance.now())
 if(!reduced.matches)animation=requestAnimationFrame(animateSky)
}
reduced.onchange=resetSky
window.onresize=resetSky
resetSky()
// Small transfer marker on the device dock.
function liquid(c,x,y,r,t,violet,stretch=1,angle=0){
 c.save()
 c.translate(x,y)
 c.rotate(angle)
 c.scale(r*stretch,r/Math.sqrt(stretch))
 const shape=new Path2D()
 for(let i=0;i<144;i++){
  const a=i*Math.PI/72
  const radius=1+.14*Math.sin(3*a+t)+.10*Math.sin(2*a-.73*t)+.05*Math.cos(5*a+.81*t)
  shape.lineTo(radius*Math.cos(a),radius*Math.sin(a))
 }
 shape.closePath()
 const fill=c.createRadialGradient(-.36,-.56,0,.04,.08,1.24)
 const palette=violet?['#c8a9ff','#9168fc','#5536ae','#211463','#663de7']:['#92faff','#328afc','#1642b2','#101c63','#3664ff']
 ;[0,.26,.55,.79,1].forEach((s,i)=>fill.addColorStop(s,palette[i]))
 c.fillStyle=fill
 c.fill(shape)
 c.clip(shape)
 const light=c.createLinearGradient(-.6,-1,.3,.8)
 light.addColorStop(0,'#ffffffcf')
 light.addColorStop(.15,'#ffffff00')
 light.addColorStop(.75,'#09002740')
 light.addColorStop(1,violet?'#ff73eb80':'#21d8ff80')
 c.fillStyle=light
 c.fill(shape)
 // Narrow highlights follow the same silhouette as it deforms.
 c.strokeStyle='#d9eaff80'
 c.lineWidth=.013
 c.stroke(shape)
 c.scale(.94,.94)
 const rim=c.createLinearGradient(-1,-.7,.82,.75)
 rim.addColorStop(0,'#ffffffcd')
 rim.addColorStop(.33,'#ffffff00')
 rim.addColorStop(.86,'#ffffff00')
 rim.addColorStop(1,'#c9eaffaa')
 c.strokeStyle=rim
 c.lineWidth=.018
 c.stroke(shape)
 c.restore()
}
let state,timer,lastDevices,lastItems,joining=false
const modal=$('dialog'),article=$('article')
function show(html,lock=false){
 article.innerHTML=html
 $('#close').hidden=lock
 modal.oncancel=e=>{if(lock)e.preventDefault()}
 if(!modal.open)modal.showModal()
}
$('#close').onclick=()=>modal.close()
function toast(s){clearTimeout(timer);$('#toast').textContent=s;timer=setTimeout(()=>$('#toast').textContent='',3800)}
async function api(path,data){
 const res=await fetch('/'+path,data?{method:'POST',headers:{'X-Relay':'1'},body:JSON.stringify(data)}:{})
 if(!res.ok)throw Error(res.status)
 return res.json()
}
const ua=navigator.userAgent, phone=/iPhone|Android|iPad/.test(ua)
const name=/iPhone/.test(ua)?'iPhone':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows PC':/Mac/.test(ua)?'Mac':'Computer'
async function join(pin){
 joining=true
 try{
 await api('join',{name,phone,pin})
 history.replaceState(null,'','/')
 modal.close()
 }catch(e){
 show('<h2>Join Relay</h2><p>On your laptop, choose Add device and enter the six-digit PIN here.</p><form><input inputmode="numeric" pattern="[0-9]{6}" required placeholder="Enter PIN"><p id="error"></p><button class="primary">Join devices</button></form>',true)
 $('#error').textContent=e.message==='429'?'Too many attempts. Wait a minute.':pin?'Check your PIN and connection.':''
 $('form').onsubmit=e=>{e.preventDefault();join($('input').value)}
 return
 }
 joining=false;refresh()
}
async function refresh(){
 if(direct)return
 if(joining)return
 try{
 state=await api('state')
 $('.status').classList.remove('offline');$('#status').textContent='Local network'
 render()
 }catch(e){
 if(e.message==='401')return join(location.hash.slice(1))
 $('.status').classList.add('offline');$('#status').textContent='Reconnecting'
 }
}
const direct=window.RelayDirect?.({$,name,phone,render,show,modal,toast,copy})
if(!direct){refresh();setInterval(refresh,2000)}
function render(){
 const {devices,me,items}=state
 const peers=devices.filter(d=>d.id!==me.id)
 const key=devices.map(d=>d.id+d.name).join()
 if(key!==lastDevices){
 const prior=new Set([...document.querySelectorAll('.device')].map(el=>el.dataset.id))
 const newcomer=peers.find(d=>!prior.has(d.id))
 if(lastDevices&&newcomer)fluid('pair',newcomer.id)
 lastDevices=key
 $('#devices').innerHTML=[me,...peers].map(d=>'<div class="device" data-id="'+d.id+'"><div class="'+(d.phone?'phone':'laptop')+'"><div class="screen"></div></div><b>'+esc(d.name)+'</b><small>'+(d.id===me.id?'This device':'Connected')+'</small></div>').join('')
 const current=$('#target').value
 $('#target').innerHTML='<option value="">All devices</option>'+peers.map(d=>'<option value="'+d.id+'">'+esc(d.name)+'</option>').join('')
 if(peers.some(d=>d.id===current))$('#target').value=current
 else if(current){$('#target').add(new Option('Offline',current));$('#target').value=current}
 }
 const ids=items.map(x=>x.id).join()
 if(ids===lastItems)return
  if(lastItems!==undefined){
  const received=items.find(x=>x.from!==me.id&&!lastItems.includes(x.id))
  if(received){
   fluid('receive',received.from)
   if($('.history').hidden){
    $('#activity').classList.add('unread')
    toast('Received from '+received.sender+' · View activity')
   }
  }
 }
 lastItems=ids
 $('#items').innerHTML=items.map((x,i)=>{
 const info=x.from===me.id?'To '+(x.target||'all devices'):'From '+x.sender
 const time=new Date(x.time).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
 return '<div class="entry">'+icon(x.text?'clip':'folder')+'<div>'+esc(x.text||x.name)+'<small>'+esc(info)+' · '+time+(x.size!=null?' · '+size(x.size):'')+(x.copied===true?' · Copied to Windows':x.copied===false?' · Copy failed':'')+'</small></div>'+(x.text?'<button data-copy="'+i+'">Copy</button>':'<a download="'+esc(x.name)+'" '+(direct?'data-hosted="'+x.id+'" ':'')+'href="'+(x.url||(direct?'#':'/file?id='+x.id))+'">Save</a>')+'</div>'
 }).join('')||'<div class="empty">'+icon('clock')+'Your shared files and text will appear here.</div>'
 $('#items').querySelectorAll('button').forEach(b=>b.onclick=()=>copy(items[b.dataset.copy].text))
}
function size(n){return n<1024?n+' B':n<1048576?Math.ceil(n/1024)+' KB':(n/1048576).toFixed(1)+' MB'}
async function copy(text){
 try{await navigator.clipboard.writeText(text);toast('Copied')}catch{
 const field=document.createElement('textarea')
 field.value=text;(modal.open?article:document.body).append(field);field.select()
 if(document.execCommand('copy')){field.remove();toast('Copied')}
 else{show('<h2>Select and copy</h2><textarea></textarea>');$('article textarea').value=text;$('article textarea').select();field.remove()}
 }
}
async function pair(setup=false,index=0){
 if(direct)return setup?direct.shortcut():direct.pair()
 try{
 const p=await api('pair?i='+index)
 if(!p.urls.length)return show('<h2>Connect to Wi-Fi</h2>Connect the host PC to a local network and restart Relay.')
 const network=p.urls.length>1?'<select id="network">'+p.urls.map((v,i)=>'<option '+(i===index?'selected':'')+'>'+v+'</option>').join('')+'</select>':p.urls[0]
 if(setup&&state.local&&state.windows){
 show('<h2>iPhone to Windows</h2><p>Use trusted Wi-Fi only. This private URL can replace your Windows clipboard. Traffic is unencrypted.</p><label><input type="checkbox" id="auto" '+(state.auto?'checked':'')+'> Automatically copy shortcut text to Windows</label><img src="'+p.hookQR+'">Press and hold the QR result on iPhone to copy the URL, or use Copy link.<button id="link">Copy link</button><ol><li>In Shortcuts, create a shortcut with <b>Get Clipboard</b>, then <b>Get Text from Input</b>.</li><li>Add <b>Get Contents of URL</b>. Paste the private URL. Choose POST and a JSON request body. Add a Text field named <b>text</b> and set its value to the previous action’s output.</li><li>In Settings → Accessibility → Touch → Back Tap → Double Tap, select the shortcut.</li></ol>Copy text, double-tap your iPhone’s back, then press Ctrl+V on Windows. Keep Relay running.<p>'+network+'</p>')
 $('#link').onclick=()=>copy(p.hook)
 $('#auto').onchange=async e=>{try{await api('settings',{auto:e.target.checked});await refresh()}catch{e.target.checked=!e.target.checked}}
 }else if(setup)return show('<h2>iPhone to Windows</h2>Open Relay at localhost:4782 on the Windows host. Choose Clipboard → iPhone → Windows setup. You can also paste text here and send it manually.')
 else show('<h2>Add a device</h2><p>On the same trusted Wi-Fi, scan this code with your phone camera.</p><img src="'+p.qr+'">Or open '+network+' on another device and enter this PIN.<code>'+p.pin+'</code><p>Paired devices can read shared activity. Transfers use unencrypted local HTTP.</p>')
 if($('#network'))$('#network').onchange=e=>pair(setup,e.target.selectedIndex)
 }catch{toast('Unable to load pairing details')}
}
$('#pair').onclick=()=>pair()
$('#setup').onclick=()=>pair(true)
$('#settings').onclick=()=>{
 if(!state)return
 if(direct){
  show('<h2>Settings</h2><form>Device name<input maxlength="32" required value="'+esc(state.me.name)+'"><button class="primary">Save</button></form><p>Your room keeps the latest 100 shares for one hour. Available storage and hosting quotas apply.</p><p>Windows background clipboard access requires the local helper.</p><button id="guide">iPhone clipboard setup</button><button id="leave">Leave room</button>')
  $('#guide').onclick=()=>direct.shortcut()
  $('#leave').onclick=()=>{if(confirm('Leave this room and start a new one? You will need another invite to rejoin.')){localStorage.removeItem('relay-room-v1');location.reload()}}
  $('form').onsubmit=e=>{e.preventDefault();direct.rename($('article input').value).catch(()=>toast('Could not rename device'));modal.close()}
  return
 }
 show('<h2>Settings</h2><form>Device name<input maxlength="32" required value="'+esc(state.me.name)+'"><button class="primary">Save</button></form><p>Relay keeps the latest 100 shares for up to one hour. Restarting the host clears history and changes the pairing PIN.</p><button id="guide">iPhone clipboard setup</button>')
 $('#guide').onclick=()=>pair(true)
 $('form').onsubmit=async e=>{e.preventDefault();await api('settings',{name:$('input:not([type=file])').value,auto:state.auto});modal.close();refresh()}
}
function tab(clip,activity=false){
 $('.history').hidden=!activity
 $('.target').hidden=activity
 if(activity)$('#activity').classList.remove('unread')
 for(const [i,id] of ['files','clipboard','activity'].entries()){
  const selected=i===(activity?2:clip?1:0)
  $('#'+id).classList.toggle('active',selected)
  $('#'+id).setAttribute('aria-pressed',String(selected))
 }
 $('#drop').hidden=clip||activity
 $('#clip').hidden=!clip||activity
}
$('#activity').onclick=()=>tab(false,true)
$('#files').onclick=()=>tab(false);$('#clipboard').onclick=()=>tab(true)
$('#send').onclick=async()=>{
 const area=$('#clip textarea')
 if(!area.value)return area.focus()
 if(direct&&!direct.ready($('#target').value))return
 const finish=fluid('send',$('#target').value)
 try{
  if(direct)await direct.text(area.value,$('#target').value)
  else await api('text?to='+$('#target').value,{text:area.value})
  finish?.(true);area.value='';toast('Text shared');refresh()
 }catch(err){finish?.(false);toast(direct?err.message:'Could not share text')}
}
$('#browse').onclick=()=>{if(!direct||direct.ready($('#target').value))$('#picker').click()}
const pasteKeys=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘V':'Ctrl+V'
$('#paste').title='Paste files ('+pasteKeys+')'
$('#paste').onclick=()=>{
 if(direct&&!direct.ready($('#target').value))return
 if(!$('#progress').hidden)return toast('Wait for the current upload to finish')
 const hint=matchMedia('(pointer: coarse)').matches?'Touch and hold the box, then tap Paste.':'Press '+pasteKeys+' here or directly on the Files tab.'
 show('<h2>Paste files</h2><p>'+hint+' Pasted files will be sent to <b>'+esc($('#target').selectedOptions[0].textContent)+'</b>.</p><textarea id="pasteArea" aria-label="Paste files here" placeholder="Paste files or a screenshot"></textarea><p id="pasteNote" role="status"></p>')
 $('#pasteArea').focus()
}
// Native paste events expose File objects even on local HTTP connections.
document.addEventListener('paste',e=>{
 const area=$('#pasteArea')
 const inPrompt=modal.open&&area&&e.target===area
 if(!inPrompt&&(modal.open||$('#drop').hidden||e.target.isContentEditable||e.target.closest('input,textarea')))return
 e.preventDefault()
 const files=Array.from(e.clipboardData?.files||[])
 if(!files.length){
  const message='No file found. Try Choose files, or use Clipboard for text.'
  if(inPrompt)$('#pasteNote').textContent=message
  else toast(message)
  return
 }
 if(inPrompt)modal.close()
 if(!$('#progress').hidden)return toast('Wait for the current upload to finish')
 upload(files)
})
$('#picker').onchange=e=>{upload([...e.target.files]);e.target.value=''}
window.ondragover=e=>{e.preventDefault();tab(false);$('#drop').classList.add('hover')}
window.ondragleave=()=>$('#drop').classList.remove('hover')
window.ondrop=e=>{e.preventDefault();$('#drop').classList.remove('hover');upload([...e.dataTransfer.files])}
async function upload(files){
 const bar=$('#progress'),to=$('#target').value
 if(!bar.hidden||!files.length)return
 if(direct&&!direct.ready(to))return
 bar.hidden=false
 const finish=fluid('send',to)
 document.body.classList.add('sending')
 try{
 for(const file of files){
 $('#progress span').textContent=file.name
 $('progress').value=0
 if(direct){await direct.file(file,to);continue}
 await new Promise((resolve,reject)=>{
 const req=new XMLHttpRequest()
 req.open('POST','/file?to='+to+'&name='+encodeURIComponent(file.name))
 req.setRequestHeader('X-Relay','1')
 req.upload.onprogress=e=>{$('progress').value=e.loaded/e.total}
 req.onload=()=>req.status===200?resolve():reject()
 req.onerror=req.onabort=reject
 $('#cancel').onclick=()=>req.abort()
 req.send(file)
 })
 refresh()
 }
 finish?.(true);toast('Files shared')
 }catch(err){finish?.(false);toast(direct?err.message:'Transfer interrupted')}
 finally{bar.hidden=true;document.body.classList.remove('sending')}
}

// Draw droplets in the hero's coordinate space, following the live device positions.
const flow=document.createElement('canvas')
flow.id='flow'
flow.setAttribute('aria-hidden','true')
$('.hero').append(flow)
const ink=flow.getContext('2d')
const motion=reduced
let flights=[],frame=0
function fluid(kind,peer=''){
 if(motion.matches)return
 const flight={kind,peer,start:performance.now(),busy:kind==='send'}
 flights.push(flight)
 if(!frame)frame=requestAnimationFrame(paintFlow)
 return ok=>{
  flight.busy=false
  if(!ok)flight.cancelled=true
 }
}
function paintFlow(now){
 frame=0
 const box=flow.getBoundingClientRect(),dpr=Math.min(devicePixelRatio,2)
 const w=Math.round(box.width*dpr),h=Math.round(box.height*dpr)
 if(flow.width!==w||flow.height!==h){flow.width=w;flow.height=h}
 ink.setTransform(dpr,0,0,dpr,0,0)
 ink.clearRect(0,0,box.width,box.height)
 const points=[...document.querySelectorAll('.device')].map(el=>{
  const b=el.firstElementChild.getBoundingClientRect()
  return {x:b.left-box.left+b.width/2,y:b.top-box.top+b.height/2,id:el.dataset.id}
 })
 if(!points.length||motion.matches){flights=[];return}
 const home=points[0]
 flights=flights.filter(f=>{
  if(f.cancelled)return false
  const age=Math.max(0,now-f.start)
  const loop=Math.floor(age/1450)
  if(!f.busy&&loop>(f.lastLoop||0))return false
  f.lastLoop=loop
  const t=age%1450/1450
  const incoming=f.kind==='receive'
  const peers=points.slice(1).filter(p=>!f.peer||p.id===f.peer)
  // With no connected peer, show a local pulse instead of inventing a destination.
  if(!peers.length)peers.push(home)
  for(const peer of peers){
   const a=incoming?peer:home,b=incoming?home:peer
   const dx=b.x-a.x,dy=b.y-a.y
   const height=Math.min(106,45+Math.abs(dx)*.28)
   const p=(1-Math.cos(Math.PI*Math.min(1,t/.8)))/2
   const x=a.x+dx*p,y=a.y+dy*p-height*4*p*(1-p)
   const stretch=Math.sin(p*Math.PI)
   const radius=20*Math.min(1,t*7,Math.max(0,(.83-t)*9))
   ink.save()
   if(radius>0){
    const angle=Math.atan2(dy-4*height*(1-2*p),dx)
    ink.shadowBlur=22*dpr
    ink.shadowColor='#49baff'
    liquid(ink,x,y,radius,age/185,incoming,1+.38*stretch,angle)
    ink.shadowBlur=0
    if(f.kind!=='pair'&&t>.13&&t<.71){
     ink.fillStyle='white'
     ink.beginPath()
     ink.moveTo(x-6,y-8);ink.lineTo(x+1,y-8);ink.lineTo(x+6,y-3)
     ink.lineTo(x+6,y+8);ink.lineTo(x-6,y+8);ink.closePath();ink.fill()
     ink.fillStyle='#7994ff';ink.fillRect(x-4,y+1,8,1.5);ink.fillRect(x-4,y+4,5,1.5)
    }
   }
   if(t>.72){
    const v=(t-.72)/.28
    ink.globalAlpha=1-v
    ink.fillStyle='#62ceff44'
    ink.strokeStyle='#a7e9ff'
    ink.lineWidth=2
    ink.beginPath()
    ink.arc(b.x,b.y,18+26*Math.sqrt(v),0,Math.PI*2)
    ink.fill();ink.stroke()
   }
   ink.restore()
  }
  return true
 })
 if(flights.length)frame=requestAnimationFrame(paintFlow)
}
$('#toast').onclick=()=>{tab(false,true);toast("")}
if(direct){
 state=direct.state
 $('#setup').hidden=false
 $('#drop p').textContent='Share files in original quality'
 direct.start()
}


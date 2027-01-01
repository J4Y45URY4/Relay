function skyRenderer(canvas,pointer){
 const ctx=canvas.getContext('2d')
 let innerWidth,innerHeight,field,curvature,pixels,lastPaint=0
 const masses=[]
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
 const scale=Math.min(1.35,Math.sqrt(360000/(innerWidth*innerHeight)))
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
 function draw(now,w,h){innerWidth=w;innerHeight=h;ambient(now)}
 draw.sample=(x,y)=>field[y*canvas.width+x]
 draw.addMass=addMass
 return draw
}
if(typeof document==='undefined'){
 let draw
 const pointer={}
 self.onmessage=({data})=>{
  if(data.canvas)draw=skyRenderer(data.canvas,pointer)
  Object.assign(pointer,data.pointer)
  draw(data.time,data.width,data.height)
  self.postMessage('ready')
 }
}

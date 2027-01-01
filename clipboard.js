const {spawn}=require('node:child_process')
const {createInterface}=require('node:readline/promises')
const {setTimeout:wait}=require('node:timers/promises')
function write(text){
 return new Promise(resolve=>{
  const command='Add-Type -AssemblyName System.Windows.Forms; $v=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())); [Windows.Forms.Clipboard]::SetText($v)'
  const p=spawn('powershell.exe',['-NoProfile','-NonInteractive','-STA','-Command',command],{windowsHide:true,stdio:['pipe','ignore','ignore'],timeout:8000})
  p.on('error',()=>resolve(false))
  p.on('close',code=>resolve(code===0))
  p.stdin.on('error',()=>{})
  p.stdin.end(Buffer.from(text).toString('base64'))
 })
}
async function main(){
 if(process.platform!=='win32')throw Error('This helper requires Windows.')
 const input=createInterface({input:process.stdin,output:process.stdout})
 const code=(await input.question('Paste your private Windows helper code from Relay and press Enter: ')).trim()
 input.close()
 console.clear()
 if(!/^[a-f0-9]{40}\.[a-f0-9]{40}$/.test(code))throw Error('Invalid helper code.')
 const [room,secret]=code.split('.')
 const start=Date.now()
 let last='',online=false
 console.log('Incoming shortcut text will replace your clipboard. Press Ctrl+C to stop.')
 for(;;){
  try{
   const response=await fetch('https://relayshare.netlify.app/.netlify/functions/room?action=latest',{method:'POST',headers:{'Content-Type':'application/json','X-Room':room,'X-Secret':secret},body:'{}',signal:AbortSignal.timeout(10000)})
   if(response.status===401){console.log('Code revoked or expired. Get a fresh code in Relay.');return}
   if(!response.ok)throw Error()
   const item=await response.json()
   if(!online)console.log('Connected. Waiting for your iPhone.')
   online=true
   if(item.id&&item.id!==last&&item.time>=start&&typeof item.text==='string'){
    if(await write(item.text)){last=item.id;console.log('Copied to Windows')}
    else console.log('Clipboard busy. Retrying…')
   }
  }catch{if(online)console.log('Connection lost. Retrying…');online=false}
  await wait(online?1250:8000)
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1})

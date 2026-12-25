const pick=id=>document.getElementById(id)
const menu=pick('plan'),start=pick('run'),clock=pick('clock')
menu.onchange=()=>{
 const rider={return:1.25,both:3,skip:0}[menu.value]
 pick('riderShare').textContent=rider.toFixed(2)
 pick('backShare').textContent=(3-rider).toFixed(2)
 pick('distribution').style.width=rider/3*100+'%'
}
menu.onchange()
function log(message,hash,tick){
 clock.textContent=message
 if(tick||message==='Waiting for ledger close')return
 const line=document.createElement('li')
 line.textContent=message
 if(hash){const link=document.createElement('a');link.textContent=hash.slice(0,10)+' ↗';link.href='https://horizon-testnet.stellar.org/transactions/'+hash;link.target='_blank';link.rel='noreferrer';line.append(link)}
 pick('log').append(line)
}
start.onclick=async()=>{
 start.disabled=menu.disabled=true
 pick('log').replaceChildren()
 const save=pick('download')
 if(save.hasAttribute('href'))URL.revokeObjectURL(save.href)
 save.hidden=true
 try{
  const record=await voyage(StellarSdk,fetch.bind(window),log).run(menu.value)
  clock.textContent='Settled · All three transactions confirmed by Horizon.'
  save.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}))
  save.hidden=false
  inspect(()=>({receipt:record}),true)
 }catch(error){clock.textContent='Run incomplete. '+error.message+' A new run uses fresh accounts. You can still open the recorded replay.'}
 finally{start.textContent='Run another trip';start.disabled=menu.disabled=false}
}

const verifier=inspector(StellarSdk,voyage)
const state=pick('result'),details=pick('evidence'),refresh=pick('check')
let current=null,epoch=0
function resetAudit(message){
 state.textContent=message
 details.replaceChildren()
 refresh.disabled=true
 current=null
 return ++epoch
}
async function inspect(source,online){
 const stamp=resetAudit(online?'Looking up three public hashes on Horizon…':'Reading signed operations…')
 try{
  const {receipt,ledger}=await source()
  if(stamp!==epoch)return
  verifier.ids(receipt)
  current=receipt
  const verdict=online?await verifier.online(receipt,fetch.bind(window)):verifier.audit(receipt,ledger)
  if(stamp!==epoch)return
  state.textContent=online?'Confirmed against Stellar Testnet · 3 transactions':'Archive checks passed · Live inclusion unchecked'
  const stats=document.createElement('div')
  stats.className='stats'
  for(const [label,value] of [['Rider',verdict.paid.toFixed(2)],['Reclaimed',verdict.recovered.toFixed(2)],['Fees',(verdict.fees/1e7).toFixed(7)]]){
   const item=document.createElement('div'),valueEl=document.createElement('b')
   valueEl.textContent=value
   item.append(label,valueEl)
   stats.append(item)
  }
  details.append(stats)
  for(const [i,entry] of verdict.entries.entries()){
   const line=document.createElement('div'),link=document.createElement('a')
   line.className='line'
   link.textContent='Ledger '+entry.ledger+' ↗'
   link.href='https://horizon-testnet.stellar.org/transactions/'+entry.hash
   link.target='_blank'
   link.rel='noreferrer'
   line.append(['Issue','Outbound','Return'][i]+' · '+entry.who+' · +'+entry.elapsed+'s',link)
   details.append(line)
  }
 }catch(e){
  if(stamp===epoch)state.textContent='Unverified. '+e.message
 }finally{if(stamp===epoch)refresh.disabled=!current}
}
function showExample(){
 pick('upload').value=''
 inspect(async()=>{
  const res=await fetch('funded-'+pick('sample').value+'.json')
  if(!res.ok)throw Error('Example unavailable.')
  return res.json()
 },false)
}
pick('sample').onchange=showExample
pick('example').onclick=showExample
refresh.onclick=()=>{const receipt=current;inspect(()=>({receipt}),true)}
pick('upload').onchange=()=>{
 const file=pick('upload').files[0]
 if(!file)return
 inspect(async()=>{
  if(file.size>16384)throw Error('Use a receipt under 16 KB.')
  return {receipt:JSON.parse(await file.text())}
 },true)
}
showExample()

const pick=id=>document.getElementById(id)
const menu=pick('plan'),start=pick('run'),clock=pick('clock')
menu.onchange=()=>pick('forecast').textContent='Expected distribution · '+({return:'Rider 1.25 / sponsor 1.75',both:'Rider 3.00 / sponsor 0.00',skip:'Rider 0.00 / sponsor 3.00'})[menu.value]+' test XLM'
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
 }catch(error){clock.textContent='Run incomplete. '+error.message+' A new run uses fresh accounts. You can still open the recorded replay.'}
 finally{start.textContent='Run another trip';start.disabled=menu.disabled=false}
}

/* Stellar SDK 17.5.0. Ephemeral Testnet accounts only. No user inputs or wallet RPC. */
function voyage(S,request,report){
 const H='https://horizon-testnet.stellar.org',N=S.Networks.TESTNET
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 async function get(path){
  const res=await request(H+path,{signal:AbortSignal.timeout(25000),cache:'no-store'})
  if(!res.ok)throw Error('Horizon read failed ('+res.status+').')
  return res.json()
 }
 function itinerary(account,rider,sponsored=false){
  const owner=account.accountId(),C=S.Claimant,B=s=>C.predicateBeforeRelativeTime(String(s))
  const tx=new S.TransactionBuilder(account,{fee:'500',networkPassphrase:N})
  if(sponsored)tx.addOperation(S.Operation.beginSponsoringFutureReserves({sponsoredId:rider}))
  tx.addOperation(S.Operation.createAccount({destination:rider,startingBalance:sponsored?'0':'5'}))
  if(sponsored)tx.addOperation(S.Operation.endSponsoringFutureReserves({source:rider}))
  for(const [amount,open,close] of [['1.25',0,45],['1.75',10,55]]){
    const gate=open?C.predicateAnd(C.predicateNot(B(open)),B(close)):B(close)
    tx.addOperation(S.Operation.createClaimableBalance({asset:S.Asset.native(),amount,
      claimants:[new C(rider,gate),new C(owner,C.predicateNot(B(close)))]}))
  }
  return tx.addMemo(S.Memo.text('Ferry Window / test ride')).setTimeout(180).build()
 }
 async function account(k){
  const id=k.publicKey()
  return new S.Account(id,(await get('/accounts/'+id)).sequence)
 }
 function balances(row){
  const ops=S.xdr.TransactionResult.fromXDR(row.result_xdr,'base64').result.results
  if(![3,5].includes(ops.length))throw Error('Unexpected number of operations.')
  return ops.slice(-2).map(op=>op.tr.createClaimableBalanceResult.balanceId.toXDR('hex'))
 }
 async function send(tx,key,cosigner){
  if(tx.networkPassphrase!==N||tx.source!==key.publicKey())throw Error('Invalid network or source.')
  tx.sign(key)
  if(cosigner)tx.sign(cosigner)
  const id=Array.from(tx.hash(),b=>b.toString(16).padStart(2,'0')).join('')
  report('Waiting for ledger close',id)
  let rejection=null
  try{
    const res=await request(H+'/transactions',{method:'POST',body:new URLSearchParams({tx:tx.toXDR()}),signal:AbortSignal.timeout(30000)})
    if(res.status===400){const codes=(await res.json()).extras?.result_codes
      rejection='Ledger rejected the transaction. '+(codes?.operations?.join(' ')||codes?.transaction||'Check receipt.')}
  }catch{/* A timeout can follow successful inclusion. Reconcile by hash. */}
  if(rejection)throw Error(rejection)
  for(let n=0;n<6;n++){
    const row=await get('/transactions/'+id).catch(()=>null)
    if(row){
      if(row.successful!==true||row.hash!==id||row.source_account!==key.publicKey()||!Number.isFinite(Date.parse(row.created_at)))throw Error('Transaction could not be confirmed.')
      return row
    }
    await wait(2000)
  }
  throw Error('Confirmation pending. Inspect the hash before trying again.')
 }
 async function run(choice,sponsored=true){
  if(!['both','return','skip'].includes(choice))throw Error('Unknown itinerary')
  const sponsor=S.Keypair.random(),rider=S.Keypair.random()
  report('Requesting disposable test XLM from Friendbot')
  const res=await request('https://friendbot.stellar.org/?addr='+sponsor.publicKey(),{signal:AbortSignal.timeout(50000)})
  if(!res.ok)throw Error('Friendbot unavailable ('+res.status+'). Try the recorded journey.')
  const issued=await send(itinerary(await account(sponsor),rider.publicKey(),sponsored),sponsor,sponsored?rider:null)
  const ids=balances(issued),start=Date.parse(issued.created_at)
  report('Two grants issued in ledger '+issued.ledger,issued.hash)
  const receipt={network:N,choice,sponsor:sponsor.publicKey(),rider:rider.publicKey(),issued_at:issued.created_at,issue:issued.hash,balances:ids,claims:[]}
  if(sponsored){
    receipt.mode='sponsored-v1'
    report('Rider opened with 0 XLM · sponsor covers reserve and fees')
  }
  for(let i=0;i<2;i++){
    const redeem=choice==='both'||(i===0&&choice==='return')
    const who=redeem?'Rider':'Sponsor',key=redeem?rider:sponsor
    const threshold=redeem?[0,10][i]:[45,55][i]
    if(threshold){
      let ready=false
      for(let j=0;j<30;j++){
        const latest=(await get('/ledgers?order=desc&limit=1'))._embedded.records[0].closed_at
        const seconds=(Date.parse(latest)-start)/1000
        if(seconds>=threshold){ready=true;break}
        report('Ledger +'+seconds+'s · '+who+' eligible at +'+threshold+'s',null,true)
        await wait(3500)
      }
      if(!ready)throw Error('Ledger clock did not advance.')
    }
    const payer=sponsored?sponsor:key
    const tx=redemption(await account(payer),ids[i],sponsored&&redeem?rider.publicKey():null)
    const claim=await send(tx,payer,sponsored&&redeem?rider:null),elapsed=(Date.parse(claim.created_at)-start)/1000
    if(elapsed<threshold||redeem&&elapsed>=[45,55][i])throw Error('Claim outside the expected window.')
    receipt.claims.push({hash:claim.hash,ledger:claim.ledger,elapsed,who})
    report(who+' claimed '+['1.25','1.75'][i]+' test XLM at +'+elapsed+'s · ledger '+claim.ledger,claim.hash)
  }
  return receipt
 }
 function redemption(source,id,actor){
  const options={balanceId:id}
  if(actor) options.source=actor
  return new S.TransactionBuilder(source,{fee:'500',networkPassphrase:N})
      .addOperation(S.Operation.claimClaimableBalance(options)).setTimeout(100).build()
 }
 return {run,itinerary,balances,redemption}
}
if(typeof module!=='undefined')module.exports=voyage

// Compare public receipts to raw Testnet transactions. No signing keys or submit API.
function inspector(S, factory) {
  const network = S.Networks.TESTNET
  const engine = factory(S)
  const routes = {both:['Rider','Rider'],return:['Rider','Sponsor'],skip:['Sponsor','Sponsor']}
  const check = (ok, reason) => { if (!ok) throw Error(reason) }
  const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
  function ids(r) {
    check(r && r.mode==='sponsored-v1' && r.network===network, 'Select a sponsored Testnet receipt.')
    check(typeof r.choice==='string' && Object.hasOwn(routes,r.choice), 'Unknown itinerary.')
    check(r.sponsor!==r.rider && [r.sponsor,r.rider].every(k=>typeof k==='string' && S.StrKey.isValidEd25519PublicKey(k)), 'Invalid accounts.')
    check(Array.isArray(r.claims) && r.claims.length===2 && Array.isArray(r.balances) && r.balances.length===2,'Expected two legs.')
    const hashes=[r.issue,...r.claims.map(c=>c?.hash)]
    check(new Set(hashes).size===3 && hashes.every(h=>typeof h==='string' && /^[a-f0-9]{64}$/.test(h)), 'Expected three distinct transaction hashes.')
    return hashes
  }
  const operations = t => S.xdr.TransactionEnvelope.fromXDR(t.toXDR(),'base64').value.tx.operations.map(o=>o.toXDR('hex'))
  function audit(r, ledger) {
    const hashes=ids(r)
    const rows=hashes.map(h=>ledger[h])
    const [issue]=rows
    const signers=routes[r.choice]
    let paid=0, fees=0
    const entries=rows.map((row,i)=>{
      check(row && row.successful===true && row.hash===hashes[i], 'Missing or unsuccessful transaction.')
      const tx=S.TransactionBuilder.fromXDR(row.envelope_xdr,network)
      check(hex(tx.hash())===row.hash && row.source_account===r.sponsor && tx.source===r.sponsor,'Source or hash mismatch.')
      const who=i?signers[i-1]:'Sponsor + rider'
      const keys=!i||who==='Rider'?[r.sponsor,r.rider]:[r.sponsor]
      check(tx.signatures.length===keys.length && keys.every(key=>tx.signatures.some(sig=>
        S.Keypair.fromPublicKey(key).verify(tx.hash(),sig.signature))), 'Missing required signature.')
      const account=new S.Account(r.sponsor,'1')
      const expected=!i?engine.itinerary(account,r.rider,true):
          engine.redemption(account,r.balances[i-1],who==='Rider'?r.rider:null)
      check(JSON.stringify(operations(tx))===JSON.stringify(operations(expected)),'Unexpected grant policy or claim source.')
      const result=S.xdr.TransactionResult.fromXDR(row.result_xdr,'base64')
      const fee=Number(result.feeCharged)
      check(result.result.results.length===tx.operations.length && Number.isSafeInteger(fee) && fee>0 && fee===Number(row.fee_charged) && fee<=Number(tx.fee),'Invalid fee or operation count.')
      fees+=fee
      const elapsed=(Date.parse(row.created_at)-Date.parse(issue.created_at))/1000
      check(Number.isSafeInteger(elapsed) && elapsed>=0 && Number.isSafeInteger(row.ledger),'Invalid ledger time.')
      if (!i) {
        check(row.created_at===r.issued_at && engine.balances(row).every((v,j)=>v===r.balances[j]),'Balance IDs or opening time differ.')
      } else {
        const leg=r.claims[i-1], close=i===1?45:55
        check(leg.who===who && leg.elapsed===elapsed && leg.ledger===row.ledger && row.ledger>issue.ledger,'Claim details differ from ledger.')
        check(who==='Rider'?elapsed>=(i===1?0:10)&&elapsed<close:elapsed>=close,'Claim outside its window.')
        if(who==='Rider') paid+=i===1?1.25:1.75
      }
      return {who,elapsed,hash:row.hash,ledger:row.ledger,fee}
    })
    return {paid,recovered:3-paid,fees,entries}
  }
  async function online(r,request) {
    const records=await Promise.all(ids(r).map(async h=>{
      const res=await request('https://horizon-testnet.stellar.org/transactions/'+h,
        {cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(18000)})
      check(res.ok,'Horizon could not return this transaction. History may have expired.')
      return [h,await res.json()]
    }))
    return audit(r,Object.fromEntries(records))
  }
  return {ids,audit,online}
}
if (typeof module!=='undefined') module.exports=inspector

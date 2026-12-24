const test=require('node:test'),assert=require('node:assert/strict')
const S=require('./sdk.min.js'),a=require('./audit.js')(S,require('./voyage.js'))
for(const [route,value] of [['both',3],['skip',0],['return',1.25]]){
 const {receipt:r,ledger:l}=require('./funded-'+route+'.json')
 test('independent XDR and signatures · '+route,async()=>{
  const output=a.audit(r,l)
  assert.equal(output.paid,value)
  assert.equal(output.recovered,3-value)
  assert.equal(output.fees,700)
  assert.deepEqual(await a.online(r,async url=>({ok:true,json:async()=>l[url.split('/').at(-1)]})),output)
 })
}
const {receipt:r,ledger:l}=require('./funded-return.json')
for(const [label,change] of Object.entries({
 time:p=>p.claims[0].elapsed++, ledger:p=>p.claims[1].ledger--, who:p=>p.claims[1].who='Rider',
 balances:p=>p.balances.reverse(), network:p=>p.network=S.Networks.PUBLIC, mode:p=>delete p.mode,
 extra:p=>p.claims.push(p.claims[0]), actor:p=>p.sponsor=p.rider, order:p=>p.claims.reverse()
})) test('reject altered '+label,()=>{const p=structuredClone(r);change(p);assert.throws(()=>a.audit(p,l))})
test('changing a signature does not change the tx hash, but fails verification',()=>{
 const rows=structuredClone(l),row=rows[r.issue],tx=S.TransactionBuilder.fromXDR(row.envelope_xdr,r.network)
 tx.signatures.pop()
 row.envelope_xdr=tx.toXDR()
 assert.throws(()=>a.audit(r,rows),/signature/)
})
test('no network call for a malformed receipt',async()=>{
 let calls=0
 await assert.rejects(()=>a.online({...r,issue:'../other'},()=>calls++),/hashes/)
 assert.equal(calls,0)
})
test('reject incorrect reported fee',()=>{
 const rows=structuredClone(l);rows[r.issue].fee_charged='1'
 assert.throws(()=>a.audit(r,rows),/fee/)
})

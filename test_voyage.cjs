const S=require('./sdk.min.js'),voyage=require('./voyage.js'),test=require('node:test'),assert=require('node:assert/strict')
const held=require('./ledger.json'),record=require('./receipt.json')
const v=voyage(S,()=>{throw Error('unexpected request')},()=>{})
test('exact two balance IDs are decoded from the original Stellar archive',()=>{
 assert.deepEqual(v.balances(held[record.issue]),record.balances)
})
test('compact trip is Testnet-only and uses distinct nonoverlapping claimant rules',()=>{
 const tx=v.itinerary(new S.Account(record.sponsor,'1'),record.rider)
 assert.equal(tx.networkPassphrase,S.Networks.TESTNET)
 assert.equal(tx.operations.length,3)
 assert.equal(tx.operations[0].destination,record.rider)
 for(const [i,amount] of ['1.2500000','1.7500000'].entries()){
   const op=tx.operations[i+1]
   assert.equal(+op.amount,+amount)
   assert.equal(op.claimants[0].destination,record.rider)
   assert.equal(op.claimants[1].destination,record.sponsor)
   const C=S.Claimant,b=n=>C.predicateBeforeRelativeTime(String(n)),end=i?55:45
   assert.equal(op.claimants[0].predicate.toXDR('hex'),(i?C.predicateAnd(C.predicateNot(b(10)),b(55)):b(45)).toXDR('hex'))
   assert.equal(op.claimants[1].predicate.toXDR('hex'),C.predicateNot(b(end)).toXDR('hex'))
 }
})
test('no request for an unsupported plan',async()=>assert.rejects(()=>v.run('unsupported'),/Unknown itinerary/))
test('no submission when Friendbot declines',async()=>{
 let n=0
 await assert.rejects(()=>voyage(S,async()=>{n++;return {ok:false,status:429}},()=>{}).run('both'),/Friendbot/)
 assert.equal(n,1)
})

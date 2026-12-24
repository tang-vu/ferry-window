"""Verify a new browser receipt against Stellar Testnet or a saved archive."""
from datetime import datetime
import json
from pathlib import Path
import argparse
from stellar_sdk import Account,TransactionEnvelope
import ferry

LEGS=[('Outbound','1.25',0,45),('Return','1.75',10,55)]
ROUTES={'both':['Rider','Rider'],'return':['Rider','Sponsor'],'skip':['Sponsor','Sponsor']}


def verify(proof, archive=None):
    def require(value):
        if not value: raise ValueError("Receipt does not match the itinerary or ledger")

    def read(txid):
        require(isinstance(txid,str) and len(txid)==64 and all(x in '0123456789abcdef' for x in txid))
        record=ferry.get('/transactions/'+txid) if archive is None else archive[txid]
        env=TransactionEnvelope.from_xdr(record['envelope_xdr'],ferry.NETWORK)
        require(record['successful'] is True and record['hash']==txid==env.hash_hex())
        require(record['source_account']==env.transaction.source.account_id)
        return record,env.transaction,datetime.fromisoformat(record['created_at'].replace('Z','+00:00'))

    require(proof['network']==ferry.NETWORK and proof['choice'] in ROUTES)
    require(len(proof['claims'])==2)
    issued,tx,origin=read(proof['issue'])
    require(issued['created_at']==proof['issued_at'] and tx.source.account_id==proof['sponsor'])
    require(ferry.ids(issued)==proof['balances'])
    expected=ferry.issue(Account(proof['sponsor'],1),proof['rider'],LEGS).transaction
    require([o.to_xdr_object() for o in expected.operations]==[o.to_xdr_object() for o in tx.operations])
    for i,who in enumerate(ROUTES[proof['choice']]):
        claim=proof['claims'][i]
        rec,redemption,instant=read(claim['hash'])
        seconds=(instant-origin).total_seconds()
        require(seconds==claim['elapsed'] and claim['ledger']==rec['ledger'])
        require(ferry.owner(seconds,*LEGS[i][2:])==who.lower() and claim['who']==who)
        require(redemption.source.account_id==proof[who.lower()])
        op=ferry.redeem(Account(proof[who.lower()],1),proof['balances'][i]).transaction.operations[0]
        require(len(redemption.operations)==1 and redemption.operations[0].to_xdr_object()==op.to_xdr_object())
    return True


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('receipt',nargs='?',default='live-trip.json')
    p.add_argument('--archive')
    args=p.parse_args()
    verify(json.loads(Path(args.receipt).read_text()),json.loads(Path(args.archive).read_text()) if args.archive else None)
    print("Receipt consistent with local archive." if args.archive else "Journey verified against Stellar Testnet.")

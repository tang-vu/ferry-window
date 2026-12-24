"""Reconstruct a public live lab receipt from three Horizon transaction IDs."""
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor
from argparse import ArgumentParser
import json
from pathlib import Path
import re
import ferry
from verify_trip import verify,ROUTES


def reconstruct(choice, hashes):
    def read(txid):
        if not re.fullmatch('[0-9a-f]{64}',txid):
            raise ValueError("Malformed transaction ID")
        record=ferry.get('/transactions/'+txid)
        return {k:record[k] for k in ['hash','successful','created_at','source_account','ledger','fee_charged','envelope_xdr','result_xdr']}
    with ThreadPoolExecutor(3) as pool:
        source,one,two=pool.map(read,hashes)
    tx=ferry.TransactionEnvelope.from_xdr(source['envelope_xdr'],ferry.NETWORK).transaction
    def when(tx):
        return datetime.fromisoformat(tx['created_at'].replace('Z','+00:00'))
    record=dict(network=ferry.NETWORK,choice=choice,sponsor=source['source_account'],
                rider=tx.operations[1 if len(tx.operations)==5 else 0].destination,issued_at=source['created_at'],issue=source['hash'],
                balances=ferry.ids(source),claims=[dict(hash=t['hash'],ledger=t['ledger'],
                elapsed=int((when(t)-when(source)).total_seconds()),who=w) for t,w in zip([one,two],ROUTES[choice])])
    if len(tx.operations)==5: record["mode"]="sponsored-v1"
    archive={t['hash']:t for t in [source,one,two]}
    verify(record,archive)
    return record,archive


if __name__=='__main__':
    p=ArgumentParser(description=__doc__)
    p.add_argument('route',choices=ROUTES)
    p.add_argument('hashes',nargs=3)
    args=p.parse_args()
    trip,ledger=reconstruct(args.route,args.hashes)
    for suffix,item in [('trip',trip),('ledger',ledger)]:
        path=Path(f'{args.route}-{suffix}.json')
        with path.open('x') as f:json.dump(item,f,indent=2)
    print('Verified',trip['claims'])

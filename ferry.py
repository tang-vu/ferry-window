"""Ferry Window: reversible travel grants. Disposable testnet identities only."""
import argparse
from datetime import datetime
from decimal import Decimal
import json
from pathlib import Path
import time
import requests
from stellar_sdk import (Account, Asset, Claimant, ClaimPredicate as P, Keypair,
                         Network, TransactionBuilder, TransactionEnvelope, xdr)

HORIZON = 'https://horizon-testnet.stellar.org'
NETWORK = Network.TESTNET_NETWORK_PASSPHRASE
LEGS = [('Outbound','1.25',0,120), ('Return','1.75',65,155)]


def owner(seconds, start, end):
    if seconds < 0 or end <= start or start < 0:
        raise ValueError("Invalid window")
    return 'sponsor' if seconds >= end else 'rider' if seconds >= start else 'locked'


def predicates(rider, sponsor, start, end):
    owner(0,start,end)
    if rider==sponsor:
        raise ValueError("A sponsor must name a separate rider")
    before=P.predicate_before_relative_time
    eligible=before(end)
    if start:
        eligible=P.predicate_and(P.predicate_not(before(start)),eligible)
    return [Claimant(rider,eligible),Claimant(sponsor,P.predicate_not(before(end)))]


def builder(src):
    return TransactionBuilder(src,network_passphrase=NETWORK,base_fee=500)


def issue(src,rider,legs=LEGS):
    # The bootstrap operation only funds a disposable Testnet account in this demo.
    tx=builder(src).append_create_account_op(destination=rider,starting_balance='5')
    for _,amount,start,end in legs:
        if Decimal(amount)<=0: raise ValueError('Amount must be positive')
        tx.append_create_claimable_balance_op(Asset.native(),amount,
            predicates(rider,src.account.account_id,start,end))
    return tx.add_text_memo('FerryWindow / 2 crossings').set_timeout(180).build()


def redeem(src,balance):
    return builder(src).append_claim_claimable_balance_op(balance).set_timeout(180).build()


def send(envelope,signer):
    if envelope.network_passphrase != NETWORK:
        raise ValueError('Testnet only')
    envelope.sign(signer)
    txid=envelope.hash_hex()
    print('Submitting',txid,flush=True)
    try:
        r=requests.post(HORIZON+'/transactions',data={'tx':envelope.to_xdr()},timeout=35)
        if r.status_code == 400:
            raise ValueError(r.json().get('extras',{}).get('result_codes','Rejected by Horizon'))
        r.raise_for_status()
        result=r.json()
    except requests.RequestException:
        # A post can time out after acceptance. Look up the hash, never re-issue.
        result=get('/transactions/'+txid)
    if not result['successful'] or result['hash'] != txid:
        raise ValueError('Unverified transaction')
    return result


def get(path):
    r=requests.get(HORIZON+path,timeout=30)
    r.raise_for_status()
    return r.json()


def load(key):
    return Account(key.public_key,int(get('/accounts/'+key.public_key)['sequence']))


def ids(result):
    ops=xdr.TransactionResult.from_xdr(result['result_xdr']).result.results
    if len(ops) not in (3,5): raise ValueError('Expected two grant operations')
    return [o.tr.create_claimable_balance_result.balance_id.to_xdr_bytes().hex() for o in ops[-2:]]


def run(filename):
    issuer,rider=Keypair.random(),Keypair.random()
    f=requests.get('https://friendbot.stellar.org/',params={'addr':issuer.public_key},timeout=50)
    f.raise_for_status()
    result=send(issue(load(issuer),rider.public_key),issuer)
    balances=ids(result)
    recorded=get('/transactions/'+result['hash'])
    ts=datetime.fromisoformat(recorded['created_at'].replace('Z','+00:00')).timestamp()
    proof=dict(network=NETWORK,sponsor=issuer.public_key,rider=rider.public_key,
               issued_at=recorded['created_at'],issue=result['hash'],balances=balances,
               legs=LEGS,receipts=[])
    for key,index in [(rider,0),(issuer,1)]:
        if index:
            print('Waiting for return window to close on the ledger.',flush=True)
            for _ in range(55):
                last=get('/ledgers?order=desc&limit=1')['_embedded']['records'][0]['closed_at']
                if datetime.fromisoformat(last.replace('Z','+00:00')).timestamp() >= ts+LEGS[1][3]:
                    break
                time.sleep(4)
            else: raise TimeoutError('Testnet ledger stalled')
        rec=send(redeem(load(key),balances[index]),key)
        proof['receipts'].append(rec['hash'])
        print('Confirmed',rec['hash'],flush=True)
    verify(proof)
    Path(filename).write_text(json.dumps(proof,indent=2)+'\n')


def verify(proof,archive=None):
    def require(ok):
        if not ok: raise ValueError('Proof does not match ledger operations')
    def tx(txid):
        r=get('/transactions/'+txid) if archive is None else archive[txid]
        require(r['successful'] and r['hash']==txid)
        envelope=TransactionEnvelope.from_xdr(r['envelope_xdr'],NETWORK)
        require(envelope.hash_hex()==txid)
        return r,envelope.transaction
    require(proof['network']==NETWORK and
            [list(x) for x in proof['legs']]==[list(x) for x in LEGS])
    origin,envelope=tx(proof['issue'])
    require(proof['issued_at']==origin['created_at'] and ids(origin)==proof['balances'])
    require(envelope.source.account_id==proof['sponsor'])
    expected=issue(Account(proof['sponsor'],1),proof['rider']).transaction
    require([o.to_xdr_object() for o in expected.operations]==[o.to_xdr_object() for o in envelope.operations])
    require(len(proof['receipts'])==2)
    for i,name in enumerate(('rider','sponsor')):
        r,claim=tx(proof['receipts'][i])
        require(claim.source.account_id==proof[name] and len(claim.operations)==1)
        require(claim.operations[0].source is None and claim.operations[0].balance_id==proof['balances'][i])
        def instant(t): return datetime.fromisoformat(t['created_at'].replace('Z','+00:00'))
        elapsed=(instant(r)-instant(origin)).total_seconds()
        require(owner(elapsed,*LEGS[i][2:])==name)
        print(f'{LEGS[i][0]} settled to {name} at +{elapsed:g}s')
    print('Both claims verified on Stellar Testnet.' if archive is None else 'Consistent with the local archive. Ledger inclusion requires a live check.')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['rehearse','verify','archive'])
    parser.add_argument('--file',default='receipt.json')
    args=parser.parse_args()
    if args.action=='verify': verify(json.loads(Path(args.file).read_text()))
    elif args.action=='archive': verify(json.loads(Path(args.file).read_text()),json.loads(Path('ledger.json').read_text()))
    else: run(args.file)

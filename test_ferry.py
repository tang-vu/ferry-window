import unittest
import json
from unittest.mock import patch
from pathlib import Path
from stellar_sdk import Account, Keypair, TransactionEnvelope
import ferry as fw


class Crossing(unittest.TestCase):
    def setUp(self):
        self.a, self.b = [Keypair.random().public_key for _ in range(2)]

    def test_intervals(self):
        self.assertEqual([fw.owner(t,65,155) for t in (0,64,65,154,155,156)],
                         ['locked','locked','rider','rider','sponsor','sponsor'])
        self.assertEqual(fw.owner(0,0,120),'rider')
        self.assertEqual(fw.owner(120,0,120),'sponsor')

    def test_invalid(self):
        for pair in [(-1,10),(1,1),(10,0)]:
            with self.assertRaises(ValueError):
                fw.predicates(self.b,self.a,*pair)
        with self.assertRaises(ValueError):
            fw.predicates(self.a,self.a,0,1)
        with self.assertRaises(ValueError):
            fw.issue(Account(self.a,0),self.b,[('bad','0',0,1)])

    def test_decode_issuer(self):
        env=fw.issue(Account(self.a,55),self.b)
        tx=TransactionEnvelope.from_xdr(env.to_xdr(),fw.NETWORK).transaction
        self.assertEqual(tx.sequence,56)
        self.assertEqual(len(tx.operations),3)
        for op, (_,amount,start,end) in zip(tx.operations[1:],fw.LEGS):
            self.assertEqual(op.amount,amount)
            self.assertTrue(op.asset.is_native())
            self.assertEqual([c.destination for c in op.claimants],[self.b,self.a])
            self.assertEqual(op.claimants,fw.predicates(self.b,self.a,start,end))

    def test_redeem(self):
        ids=json.loads(Path("receipt.json").read_text())['balances']
        for i,balance in enumerate(ids):
            addr=[self.b,self.a][i]
            env=fw.redeem(Account(addr,2),balance)
            tx=TransactionEnvelope.from_xdr(env.to_xdr(),fw.NETWORK).transaction
            self.assertEqual(tx.operations[0].balance_id,balance)
            self.assertEqual(tx.source.account_id,addr)

    def test_archive_and_reversed_claims(self):
        archive=json.loads(Path('ledger.json').read_text())
        proof=json.loads(Path('receipt.json').read_text())
        fw.verify(proof,archive)
        proof['receipts'].reverse()
        with self.assertRaises(ValueError): fw.verify(proof,archive)

    def test_tamper(self):
        proof=json.loads(Path("receipt.json").read_text())
        with patch.object(fw,'get',return_value={'hash':'0'*64,'successful':True}):
            with self.assertRaises(ValueError): fw.verify(proof)
        proof['legs'][0][3]+=10
        with patch.object(fw,'get') as get:
            with self.assertRaises(ValueError): fw.verify(proof)
            get.assert_not_called()


if __name__=='__main__': unittest.main()

import unittest
import json
from pathlib import Path
from verify_trip import verify


class Trip(unittest.TestCase):
    def setUp(self):
        self.proof=json.loads(Path('live-trip.json').read_text())
        self.records=json.loads(Path('live-ledger.json').read_text())

    def test_browser_roundtrip(self):
        self.assertTrue(verify(self.proof,self.records))

    def test_wrong_plan(self):
        self.proof['choice']='both'
        with self.assertRaises(ValueError):verify(self.proof,self.records)

    def test_false_recovery_time(self):
        self.proof['claims'][1]['elapsed']=54
        with self.assertRaises(ValueError):verify(self.proof,self.records)

    def test_failed_transaction(self):
        self.records[self.proof['issue']]['successful']=False
        with self.assertRaises(ValueError):verify(self.proof,self.records)

    def test_reordered_legs(self):
        self.proof['balances'].reverse()
        with self.assertRaises(ValueError):verify(self.proof,self.records)

    def test_two_rides_and_no_show(self):
        for policy in ('both','skip'):
            trip=json.loads(Path(policy+'-trip.json').read_text())
            self.assertEqual(trip['choice'],policy)
            self.assertTrue(verify(trip,json.loads(Path(policy+'-ledger.json').read_text())))

    def test_sponsored_ledger(self):
        for route in ('return','both','skip'):
            data=json.loads(Path(f'funded-{route}.json').read_text())
            self.assertTrue(verify(data['receipt'],data['ledger']))
            del data['receipt']['mode']
            with self.assertRaises(ValueError):verify(data['receipt'],data['ledger'])

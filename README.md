# Ferry Window

**A two-leg mobility grant with a separate claim window for each crossing.** Built for Stellar Hacks: Full Orbit.

A clinic may sponsor a patient's trip to an appointment and back. Sending the whole subsidy upfront leaves no way to recover unused funds. With Ferry Window a rider can take one leg without spending the second. Once each deadline passes, the sponsor alone can recover that leg. Both parties can inspect the rules before the trip.

[Open the journey](https://tang-vu.github.io/ferry-window/) or download index.html and open it offline. Drag to +155 seconds, then +170. The distinction is eligibility versus settlement. Switch to **Try a scenario**, claim the outbound leg and skip the return. You can also redeem both or let both expire. This browser simulation never requests a wallet. **Check Horizon** looks up the three recorded transactions and compares hashes, status, source accounts and times.

## What actually settled

| Stellar Testnet | Ledger | Elapsed | Transaction |
| --- | ---: | ---: | --- |
| Create a demo rider and both balances | 6,414,793 | 0s | [Issue](https://stellar.expert/explorer/testnet/tx/34ee3171888072648739a69fc31bc3df7fc31ced3e5f2c701dc1fe32e5cdb2a3) |
| Rider claims 1.25 test XLM | 6,414,796 | 15s | [Outbound](https://stellar.expert/explorer/testnet/tx/9a47e3816c8dac03be536be92d22968a74bce09f86ba0a79917488286a88333a) |
| Sponsor recovers 1.75 test XLM | 6,414,827 | 170s | [Return](https://stellar.expert/explorer/testnet/tx/dec42053b1ddae96a8d8b337beff921b1e733ec2512f5c7beef469544488d637) |

The demo compresses the timetable into three minutes. The outbound rider window is [0, 120) and the return window is [65, 155), measured in seconds from the creation ledger's close time. The second uses AND of NOT before 65s and before 155s. Each sponsor predicate is NOT before that leg's end. An unclaimed balance stays open until a valid signed claim succeeds. No timer moves money.

## Reproduce

Python 3.11+, in a virtual environment, from the repo root.

~~~sh
python3 -m pip install -r requirements.txt
python3 -m unittest -v
python3 ferry.py archive
python3 ferry.py verify
python3 ferry.py rehearse --file another.local.json
python3 ferry.py verify --file another.local.json
~~~

Archive mode checks the bundled Horizon extracts in ledger.json for internal consistency. Live verification loads transactions by hash, decodes Stellar SDK XDR, reconstructs both sets of predicates and values, extracts the created balance IDs and checks the claimant, source, operation, balance and timestamp of each redemption. Testnet resets and history limits can remove explorer records. Run a fresh rehearsal if needed.

Rehearsal creates two ephemeral keys in process memory, requests Friendbot funds, creates the rider with 5 test XLM for reserves and fees, then submits the two claims in separate transactions. Expect about three minutes. Requires Horizon and Friendbot availability. No real assets, mainnet endpoints, third-party escrow contract, or unattended recovery service. Only public data is written. Use --file to keep the bundled evidence intact.

## Scope

This is an open-source Testnet prototype of disbursement policy, with an illustrative route. Claiming proves no physical trip or fare payment. Balances are public and transferable XLM once claimed. Production would need wallet-owned signing, sponsor reserve budgeting, consent around public account metadata, a recovery workflow and merchant integration for restricted spending. Future pilots could compare the recovered fraction of unclaimed grants and rider completion rates. No personal travel data appears on chain.

Built as a solo entry during the event with AI-assisted development. Python, stellar-sdk, Horizon, HTML and JavaScript. [Stellar protocol guide](https://developers.stellar.org/docs/learn/fundamentals/stellar-data-structures/claimable-balance). MIT license.

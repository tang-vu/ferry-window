# Ferry Window

**A two-leg mobility grant with a separate claim window for each crossing.** Built for Stellar Hacks: Full Orbit.

A clinic may sponsor a patient's trip to an appointment and back. Sending the whole subsidy upfront leaves no way to recover unused funds. With Ferry Window a rider can take one leg without spending the second. Once each deadline passes, the sponsor alone can recover that leg. Both parties can inspect the rules before the trip.

[Watch the 49-second demo](https://tang-vu.github.io/ferry-window/ferry.mp4) · [Open the journey](https://tang-vu.github.io/ferry-window/) or download index.html and open it offline. Drag to +155 seconds, then +170. The distinction is eligibility versus settlement. Switch to **Try a scenario**, claim the outbound leg and skip the return. You can also redeem both or let both expire. This browser simulation never requests a wallet. **Check Horizon** looks up the three recorded transactions and compares hashes, status, source accounts and times.

**Play the crossing** to move through ledger time. Jump between the five claim and expiry milestones, then choose **Try a scenario** to decide which leg to claim. The moving boat illustrates elapsed time. It does not track a rider. The [Testnet lab](https://tang-vu.github.io/ferry-window/live.html) shows the expected split before you submit a test trip.

<details><summary>Original video walkthrough · earlier interface</summary>

The original recorded route uses the longer timetable. Open the live lab for the new sponsored version.

![Issue both grants in a single transaction](ferry-window-1.png)

![Inspect the first crossing](ferry-window-2.png)

![Check the return window](ferry-window-3.png)

![Trace the unused balance](ferry-window-4.png)

</details>

## Zero at boarding

[Inspect the three sponsored trips](https://tang-vu.github.io/ferry-window/live.html#audit) in a browser. Change the itinerary, check the archive, then check the same hashes on Horizon. No wallet, registration or faucet needed for inspection.

Funding a new rider used to cost 5 test XLM upfront for a grant of 3. The new issuer starts reserve sponsorship, creates the account with **zero**, ends sponsorship with the rider as source and creates both balances in one atomic transaction. The sponsor pays transaction fees. A rider claim is an operation signed by the rider inside a sponsor-paid transaction. Reclaiming an unused leg does not release the rider account reserve. A production sponsor would need an account lifecycle and a reserve budget.

| Signed Testnet run | Rider claim times | Sponsor recovery times | Total fee in stroops |
|---|---|---|---:|
| [One way](funded-return.json) | +20s | +60s | 700 |
| [Both ways](funded-both.json) | +10s, +25s | — | 700 |
| [No show](funded-skip.json) | — | +55s, +70s | 700 |

Recorded on 24 December 2026. Each bundle includes public transaction envelopes and results. The browser checks transaction hashes, required signatures, the exact operation bytes and balance IDs, fees, parties and ledger times. Archive mode checks consistency. Only an independent ledger lookup can confirm inclusion. Check a new browser receipt using the file picker or run the Python verifier below.

Run `node --test test*.cjs` and `python3 -m unittest` from the repository root to test both implementations.

## Run your own testnet journey

[Launch the live lab](https://tang-vu.github.io/ferry-window/live.html). Choose a one-way ride, a round trip or a no-show. Run on Testnet creates disposable accounts and submits three transactions using the Stellar JavaScript SDK. Keep the tab open. After confirmation, save the public receipt. No server, keys to enter or real funds. Friendbot, Horizon and a working browser connection are required. The live lab uses shorter windows than the original recorded replay.

| Plan | Rider receives | Sponsor recovers | What happens |
|---|---:|---:|---|
| One way | 1.25 | 1.75 | The rider claims outbound. Only the sponsor is eligible for the unused return from +55s. |
| Both ways | 3.00 | 0.00 | The return opens at +10s. The outbound closes at +45s. |
| No show | 0.00 | 3.00 | Sponsor submits two recovery transactions after their respective cutoffs. |

### Earlier, prefunded fixtures

On 24 December the original JavaScript journey engine executed a [new issuance](https://horizon-testnet.stellar.org/transactions/fb83d6cff7bb8c915baa9205718a43d184347af21c9aa908b0bf9bcaf9bb3aa5), a [rider claim at +10s](https://horizon-testnet.stellar.org/transactions/df9ecf7285e90b3b44a26e8448f42d2bab916c30709265fbbcc67712d0e6ca89) and [sponsor recovery at +60s](https://horizon-testnet.stellar.org/transactions/96b46c54125c9c7deb44f21e81e3d3bc3a5be2fa5301c26dc301906c494bfc98). A separate Python verifier rebuilds the operations, compares XDR and checks the ledger times, amounts and claimants.

~~~sh
node --test test_voyage.cjs
python3 verify_trip.py live-trip.json --archive live-ledger.json
python3 verify_trip.py live-trip.json
# Substitute a downloaded receipt from the live lab
python3 verify_trip.py ferry-trip.json
~~~

Two additional full runs were executed through the public page. [Both ways](both-trip.json) settled to the rider at +5s and +15s. [No show](skip-trip.json) settled to the sponsor at +50s and +60s. Run the two commands below to check the archived operations offline. collect.py can reconstruct receipts using the three ordered transaction hashes printed by the page.

~~~sh
python3 verify_trip.py both-trip.json --archive both-ledger.json
python3 verify_trip.py skip-trip.json --archive skip-ledger.json
~~~

Each run has fresh accounts. Only the original prefunded fixtures and Python rehearsal add 5 test XLM at account creation. Keys are lost when the page closes. If the tab is interrupted, a disposable test balance can remain unclaimed. The local SDK file is the distributed stellar-sdk.min.js from @stellar/stellar-sdk 17.5.0. See STELLAR-LICENSE.txt. The browser uses the Testnet passphrase and a restrictive destination policy.

## Why a clinic might pilot it

In the US, [NCHS reported](https://www.cdc.gov/nchs/products/databriefs/db490.htm) that 5.7% of adults lacked reliable transportation in 2022. That describes a barrier, not demand for a blockchain product. Start with a community transport coordinator who already issues two independent vouchers. Compare a shadow ledger with their existing process, including partial trips and no-shows. Track missed eligible claims, total unclaimed principal, actual recoveries net of fees, support time and delays. Never withhold a real ride during a trial.

**Illustrative budget.** For 100 identical trips, 15 missed returns and 5 separate no-shows leave 41.25 of 300 test XLM recoverable before costs. This assumes all 25 eligible recoveries are claimed. It excludes bootstrap funding and reserves. An implementation that created a new account per trip at the demo rate would add 500 test XLM, overwhelming the recovery. A pilot needs existing accounts or sponsored wallet onboarding and a non-crypto fallback.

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

# Testnet log

Every on-chain claim LedgerPump makes is backed by a transaction on QoreChain testnet (`qorechain-diana`). This log records each step with its transaction hash.

Operator account: `qor1n93a8mz6vdjhre7f8ehs2fdugxvqjpcu77k8zn`

| Date (UTC) | Step | Tx hash | Height | Result |
|---|---|---|---|---|
| 2026-11-21 | Operator's ML-DSA-87 key registered (canonical), in its own tx, by the RDK client | — | — | ✅ (RDK log) |
| 2026-11-21 | `MsgCreateRollup`: rollup `ledgerpump`, profile `custom`, optimistic settlement. 10,000 QOR stake transferred, 100 QOR burned (`rollup_create`), plus a further 1,000 QOR transfer (layer stake) | `75116C5E7FEF47A77C1067365C0343BC0FC8491463D215EA64CD981C75E0D28A` | 10508000 | ✅ code 0 |
| 2026-11-21 | Rollup status queried: `active`, profile `custom`, optimistic, native DA | — | — | ✅ |
| 2026-11-21 | Submitter bond posted: 1,000 QOR | `785657AF8182B71F3D3727406CF23F5143D1F70AC6580C0C8CEF0314E610DA97` | — | ✅ code 0 |
| 2026-11-21 | Report commitment #1 posted to the inbox (NGT-LAG-01, 2026-11-01, `within_tolerance`), payload SHA-256 `6d38316b…128a68` | `ED37A01CBCA9BA0660F3C22EAA31D23A15A65126FF4E8A7290DD20AC2844EBFD` | 10509737 | ✅ inbox seq 1 |
| 2026-11-21 | Report commitment #2 posted to the inbox (NGT-LAG-01, 2026-11-02, `within_tolerance`), payload SHA-256 `9436d238…f0ee14` | `3D8039BA0764B9A2AFF700500287CEE25AF449089512EF97DD4D278E7EDC73A8` | 10509758 | ✅ inbox seq 2 |
| 2026-11-21 19:04 | Batch 0 (`MsgSubmitBatch`): consumed inbox 0→2, data_hash `049f9b9c…dde980`, hybrid-signed (ML-DSA-87 + secp256k1) and verified. `state_anchored` with state root `ff51bb4b…3b4536`, which equals the empty-ledger root: qledger-v1 execution skipped both report records, as designed | `0EF6C55A0B7BE6C843D17D2E9E6D54CB775072045E7323963BD8C0F08C79EC86` | 10509861 | ✅ code 0; finalises after the 3,600 s window |
| 2026-11-21 | Owner ML-KEM-1024 key registered in the chain's KEM registry; 3 station ML-DSA-87 key fingerprints anchored in the inbox (`LPS1`) | — | — | ✅ |
| 2026-11-21 | First encrypted + ML-DSA-87-signed report (`LPR2`): NGT-LAG-01 2026-11-08, status `discrepancy` (600 L planted loss). Ciphertext SHA-256 `ceff852f…0278e4`, stored at `rollup/store/NGT-LAG-01/2026-11-08.bin`. Inbox post #6 is 4,792 bytes, poster is the operator, data_hash `c07d69b4…3bc6cf` | — | 10510182 | ✅ owner decrypted it with `read-report` and re-ran the reconciliation: PMS variance 630.7 L → discrepancy |
| 2026-11-21 | `register-stations` and `post-report -- 7` were run twice. Station anchors were re-posted as #7–9. The report was resubmitted as #10, and its new ciphertext **overwrote** the stored file for #6. The first `npm run watchtower` run flagged #6 as `ciphertext_tampered` (stored `ceff852f…`, committed `914b6df3…`) and #10 as a duplicate. That's a true positive: #6's original ciphertext is gone. Fix: the store is now content-addressed (`store/<station>/<date>/<ciphertextHash>.bin`) and `post-report` refuses a second submission without `--resubmit`. #6 will keep showing as `ciphertext_missing`, as it should | — | — | ⚠️ caught by the watchtower; design fixed |
| 2026-11-21 | Three clean reports posted (NGT-LAG-01 Nov 1–3, `within_tolerance`, inbox #11–13). 20 QOR deposited to the treasury's L2 account. The treasury paid 1 QOR per reconciled station-day (#15–17). The Nov 8 discrepancy was held back automatically. Northgate posted a withdrawal of its 3 QOR to the operator address (#18) | — | — | ✅ |
| 2026-11-21 19:40 | Batch 1: consumed inbox 2→18 (16 entries). New state root `1af8cca2…66ce00`, **non-empty withdrawals root** `34872be5…2e5d4a`. The watchtower's independent re-execution confirms both roots are canonical | `871C70C93984DB0F5FB93ED41CC35593EF04BE4E79881980B04C7F914FD5CEF6` | 10511332 | ✅ code 0; claimable after the 3,600 s window |
| 2026-11-21 20:46 | **Withdrawal executed** after batch 1 finalised (`MsgExecuteWithdrawal`, Merkle proof checked by the chain): `rdk_withdrawal_executed` for batch 1, withdrawal #0, 3 QOR transferred from the rollup's module account to the operator address. The full loop is proven: report → reconcile → pay → withdraw → claim on the main chain | `CA9CE5776BAF105EFBBD4D6C0B6588BFEC4623A3A9ABB13780CB84842FB05195` | 10514136 | ✅ code 0 |
| 2026-11-21 | Fraud demo setup: a separate "attacker" account (`qor1xxht8ehjclx8lzznxzfxwpwngm3cx3e3d0tfr5`) registered its ML-DSA-87 key, bonded 1,000 QOR as a submitter, and posted a marker entry (inbox #19) | `D47151300E5C490D6FB1BF21CA8267C0DC4A4AE25CE508CE40E0AA228FBAE805` (bond), `42F10C91BBBF67CC8CB5900B70D28CC0C17EBED2F58EDD597179547ED085BD7F` (marker) | — | ✅ |
| 2026-11-21 20:50:22 | **Forged batch 2** submitted by the attacker: state root `e5f8cca2…` (the honest root is `1af8cca2…`, with the first byte flipped) | `9DF2AFEB1A24EBBCE80B3CF7DA164DFB712C4CC2B35E0AB56117EB57CB193B62` | 10514310 | accepted for the challenge window |
| 2026-11-21 20:50:34 | **Rejected 12 seconds later.** An independent challenger on the network (`qor1ua2dl0nuf3qxr5yfhr3x9ah5cdh9vw7qczvdj5`, not us) submitted a qledger-v1 fraud proof. The chain emitted `rdk_fraud_upheld`, slashed the attacker's 1,000 QOR bond (500 QOR burned via `rollup_slash`, 500 QOR to the challenger), and rolled the inbox back to 18. Batch 2's status is `rejected` | `C93AB320110D41FFB5FC448195B05A5CD4803223FD0CB3C8224E4B7B3BFFA660` | 10514318 | ✅ fraud upheld |
| 2026-11-22 | **Settlement receipts** built for batches 0 and 1 (`rollup/receipts/`) and verified against live chain state (`mode chain`, v2 anchor). All six checks pass: rollup→layer binding, batch state root, anchor on chain, creator authority (key resolved from chain), ML-DSA-87 (Dilithium-5) anchor signature, chain binding. The forged batch 2 has no receipt | — | — | ✅ VALID ×2 |
| 2026-11-22 | **Separate auditor** (`qor16p7g2tudqymagp29gn9yp57455xynya7f7ttg8`) registered its own ML-KEM-1024 key on chain. Four new reports (Riverside Nov 1 and Nov 12, Hilltop Nov 1 and Nov 15; inbox #20–23) were each encrypted to **two readers** (owner + auditor). `npm run audit`, run as the auditor and not the operator, decrypted all four. 0 false statuses. It confirmed the ₦447,686.88 cash gap (Riverside Nov 12) and the 1,500 L short delivery (Hilltop Nov 15). Total exposure found: ₦1,872,686.88 | — | — | ✅ |
| 2026-11-22 14:38 | Batch 2 (honest), after the forged batch 2 was rejected: **the chain reused index 2**. Consumed inbox 18→25 (7 entries: the attacker's marker, Riverside Nov 1/12, Hilltop Nov 1/15, and 2 treasury payouts for the reconciled Nov 1 days). The discrepancy days were held back. State root `b7713dc1…a4ec`, `state_anchored` with `pqc_verified: true`. Because the index was reused, the forged batch is kept on record in `rollup/state/rejected-batches.json` | `32EA67DFA759B9E97DD6F4F705FA484F9FD6C65336875C629AE65222163AF5E8` | 10559160 | ✅ code 0; finalises ~15:38 UTC |
| 2026-11-22 | Batch 2 (honest) finalised. Its **settlement receipt** (`rollup/receipts/batch-2.json`) was verified against live chain state: VALID, all six checks pass. Receipts for batches 0, 1 and 2 are all valid | — | — | ✅ VALID ×3 |
| 2026-11-22 | Report for HLT-AKR-01 2026-11-02 (`within_tolerance`) encrypted to two readers (owner + auditor) and posted as inbox #26: 4,797-byte post, ciphertext SHA-256 `d90fa038…1edae`. This was recorded for the demo video | `A81B8F286D52ABB619A4D939624917289974707C54F62282739EE75D42CF07C2` | 10567937 | ✅ code 0 |


**Note (22 Nov):** the independent challenger `qor1ua2dl0nuf3qxr5yfhr3x9ah5cdh9vw7qczvdj5` that proved our forged batch 2 wrong was watcher **W1 of [Wicketgate](https://build.qorechain.io/p/wicketgate)**, another fest team. Wicketgate's project timeline records it as a staged LedgerPump demo that W1 challenged. We credit them: it's a live example of independent watchers securing someone else's rollup on QoreChain.
| 2026-11-22 20:15 | Batch 3: consumed inbox 25→27 (Hilltop Nov 2 report + its 1 QOR payout). Finalised, and its **settlement receipt is VALID** (all six checks). Receipts for batches 0–3 are all valid | `538077F080DDDE8313E7AFE6DF0A0DD83550DC50EFA23D594B8B2DAC2F05960B` | 10573318 | ✅ |

**EVM precompile probe (22 Nov, `npm run evm-probe`, read-only `eth_call` on chain id 0x2648 = 9800):** `ecAdd` and `ecMul` on BN254 both return the correct 2·G1. `ecPairing` returns 1 for a valid pairing equation and 0 for an invalid one, with an estimated cost of 139,016 gas for 2 pairs. Standard EIP-196/197 behaviour, so Groth16 proofs can be verified on QoreChain testnet's EVM. `pqcVerify` (0x…0a01) is present and expects an ABI selector.

## ZK-gated settlement on QoreChain's EVM (23 Nov)

A station proves its day reconciled with a Groth16 proof (BN254, circuit `zk/circuits/reconcile.circom`). The `PayoutGate` contract verifies the proof on-chain and pays only if the public signal `reconciled` is 1. The chain sees a Poseidon commitment to the figures, never the figures. Records: `evm/deployment.json`, `evm/claims.json`.

Deployer: `0x5864884ab6449F77d926F3787218Cb516652b30A` (`qor1tpjgsj4kgj0h0kfx7du8yxxt29n99vc24dzyta`), a unified coin-60 account with a registered ML-DSA-87 key, using an EVM authorisation window.

| Date (UTC) | Step | Tx hash | Block | Result |
|---|---|---|---|---|
| 2026-11-23 10:02 | `ReconcileVerifier` deployed at `0x7dcec2d913ff7fb2e16f730b3e724c0ff82db079` | `0x76fdde9017d86716f1d40e678be4910d127576dbbe1923baa60d7bc0a3dfbcc1` | — | ✅ |
| 2026-11-23 10:02 | `PayoutGate` deployed at `0xd637d36562242e4be73e6e3b14a6fe7619b7a183`, funded with 1 QOR, 0.1 QOR per reconciled day | `0x90100d751d1e8bed5f9e6beaf6d249340ad5ac77f38d38a5f20118be5575aa64` | — | ✅ |
| 2026-11-23 10:02 | Payees registered: NGT-LAG-01 → `0x4620…0078` | `0x9606fa6c69fe17945f315868cd2be98096809c0faeea298c0136afa293c9ad22` | — | ✅ |
| 2026-11-23 10:02 | RVS-BEN-01 → `0x661D…1e44` | `0xda66efbc0efd69798411c1198f242052371f9505063d86a6c12b5ae47d55ca26` | — | ✅ |
| 2026-11-23 10:02 | HLT-AKR-01 → `0xcC3a…6E17` | `0x41fb796f4e630adcacae8f7592a6e42aa3e4e3897fdefa04e62ad965667ab24c` | — | ✅ |
| 2026-11-23 10:03 | **Claim PAID:** NGT-LAG-01 2026-11-01 (`reconciled = 1`). Proof verified on-chain, 0.1 QOR sent to the station's payee | `0x42d69851a8f3fd835a4d9408596038da30d8213a0beb7b297d80cf3cb67374f5` | 10608125 | ✅ gas 326,297 |
| 2026-11-23 10:09 | **Claim REFUSED on-chain:** NGT-LAG-01 2026-11-08, the 600 L theft day. The proof is valid but proves `reconciled = 0`, so the contract reverts with `NotReconciled`. No payout | `0xac57ca44abccc1ad8d63cd8616398fccdf85eb6a9cc55ee0c61db2969985fb8a` | 10608396 | ✅ reverted as designed (gas 300,000) |

This closes the gap in threat T8: for claims through `PayoutGate`, "pay only reconciled days" is enforced by the chain, not by the operator's goodwill.

## Post-quantum authorised settlement: PayoutGateV2 (23 Nov)

`PayoutGateV2` pays a station-day only if **both** checks pass on-chain:
1. the Groth16 proof says the day reconciled;
2. the station's own ML-DSA-87 key signed this exact claim, checked by QoreChain's `pqcVerify` precompile (`0x…0A01`).

The key must hash (SHA-256) to the fingerprint registered for the station. It's the same key that signs the station's rollup leaves.

**Precompile probe first** (`npm run pqc-probe`, read-only `eth_call`):
- ML-DSA-87: a valid signature returns `true`; a tampered signature or a different message returns `false`; about 312k gas.
- ML-DSA-65/44 signatures return `false`.
- `pqcKeyStatus` of the deployer: registered, algorithm 1, 2,592-byte key.

| Date (UTC) | Step | Tx hash | Block | Result |
|---|---|---|---|---|
| 2026-11-23 | EVM authorisation window opened (2,400 blocks, 15 txs, 5 QOR) | `BAF1ED8E86E3B11D23C4D88B681A2DDD3D114995B9EF456D9A2FEE3C9497C21C` | — | ✅ |
| 2026-11-23 | `PayoutGateV2` deployed at `0x706b8137f170ea31661ff1e6f4e0e2b75ecc416f` (reuses verifier `0x7dce…b079`; pqcVerify `0x…0a01`), funded with 1 QOR, 0.1 QOR per day | `0xbcae170deed8bcb81d2387f5e5b475161782dffbcb0a6a5261e9cc0aba022629` | — | ✅ gas 924,153 |
| 2026-11-23 | NGT-LAG-01 registered: payee `0x4620…0078`, key SHA-256 `05f81413251ea5bf…` | `0x4ccdc625bf5c31b839378af725ae5983686006d882fa895f8a5327e2df569240` | — | ✅ |
| 2026-11-23 | RVS-BEN-01 registered: payee `0x661D…1e44`, key SHA-256 `6dd540c6b02d02c2…` | `0xbcac3263037f9761d0e5cd4a06610be461c96e28b5cd10192c886fccd10a19b8` | — | ✅ |
| 2026-11-23 | HLT-AKR-01 registered: payee `0xcC3a…6E17`, key SHA-256 `cea7d9535d2a0b0f…` | `0xaaba31779e96d0a3e649356d094928fbd11f7363e41bfc1b959075984e03820e` | — | ✅ |
| 2026-11-23 | **Claim PAID:** NGT-LAG-01 2026-11-02. ZK proof (`reconciled = 1`) + station ML-DSA-87 signature (4,627 B) both verified on-chain; 0.1 QOR to the payee | `0xe1d82c7b705e8f36bb6fe407d2193a68a07acc2ce50f00044255d722f828406d` | 10610926 | ✅ |
| 2026-11-23 | **Claim REFUSED on-chain:** NGT-LAG-01 2026-11-03, a reconciled day with a valid proof, but one byte of the station's signature was flipped (`--forge-sig`). `pqcVerify` returned false, and the contract reverted with `BadStationSignature` | `0xdd2b65fa1c5feec0ec63684a947ea65c9217be4229b8b6cf2761c61bc437e099` | 10610980 | ✅ reverted as designed |

Both claims report 750,000 gas, exactly half the 1.5M limit the script sets. That looks like the chain's minimum-gas floor (it charges at least half the limit), not the real execution cost. Local execution with a mock precompile used about 452k gas before the ML-DSA-87 check.

## One chain of evidence: leaf v3 + PayoutGateV3 (23 Nov)

The rollup leaf a station signs now carries the ZK commitment to its figures (leaf v3). The commitment's salt travels only inside the encrypted report. `PayoutGateV3` pays only when all three hold on-chain:
1. it can rebuild that signed leaf byte for byte with the proof's commitment;
2. the station's ML-DSA-87 signature on it verifies through `pqcVerify` (`0x…0A01`);
3. the Groth16 proof over the same commitment says the day reconciled.

The claim script reads the signed leaf back from the rollup inbox on chain (checked against the inbox accumulator). Encrypted report → signed rollup leaf → commitment → proof → payout.

| Date (UTC) | Step | Tx hash | Block | Result |
|---|---|---|---|---|
| 2026-11-23 | Report posted as **leaf v3**: HLT-AKR-01 2026-11-03, `within_tolerance`, ciphertext SHA-256 `6b7492d4…39eb` (4,411 B, encrypted to owner + auditor), ZK commitment `21134993180228607159…`. Inbox #28, post 4,892 B | `64AA66653A4E69544290B4BC4C4233168953EB60AA43EF9AE6DB04112ACDCBBD` | 10623376 | ✅ code 0 |
| 2026-11-23 | **Auditor** (`qor16p7…ttg8`) decrypts #28, recomputes the Poseidon commitment from the figures and the salt inside the report: **matches the signed leaf**. 6 reports audited, 0 false statuses | read-only | — | ✅ |
| 2026-11-23 | EVM authorisation window opened (2,400 blocks, 15 txs, 5 QOR) | `AD58AE45D79C8F57E8903E47D654C4700ED3BA2664F9EBD2F6850867DBBA901A` | — | ✅ |
| 2026-11-23 | `PayoutGateV3` deployed at `0xd89ea4d20f5e6a45f6b357bf2eaaf84d2d1d99ec` (reuses verifier `0x7dce…b079`; pqcVerify `0x…0a01`; leaves signed for `qorechain-diana` / `ledgerpump`), funded with 1 QOR | `0xaafe6acedb8662d12a69426c87be191b60ebe99d7c8018a9f7c3ec1435d5bb0b` | — | ✅ gas 1,313,016 |
| 2026-11-23 | Stations registered (payee + ML-DSA-87 key SHA-256): NGT-LAG-01 | `0xbc263a69c3c767f1cc07fbf7c701fd7b0522a761d1073542ed7b684b83f2c3f5` | — | ✅ |
| 2026-11-23 | RVS-BEN-01 | `0x4760917456ee858d6206f77f27d29e3bb7674a5ecc21348a572aa6c154843469` | — | ✅ |
| 2026-11-23 | HLT-AKR-01 | `0x2d73e7e4082acfa15f2df1f7802b031cf66d6f81b2367f87b03c4dd18f72b884` | — | ✅ |
| 2026-11-23 | **Claim REFUSED on-chain:** HLT-AKR-01 2026-11-03 with a valid proof (`reconciled = 1`) over a *different* commitment from the one in the signed rollup leaf (`--wrong-figures`). The rebuilt leaf's signature doesn't verify, so the contract reverts with `LeafSignatureInvalid` | `0x9c6f03c2a355120cefbe89e3e09028dbdfb069aa5e0b78707c3226941219b60c` | 10623497 | ✅ reverted as designed |
| 2026-11-23 | **Claim PAID:** HLT-AKR-01 2026-11-03, proof over the commitment in rollup leaf #28, the station's signature on that leaf verified on-chain, 0.1 QOR to the payee | `0x5cbc9efcdce47d25b77a702c6226e2e1cc105658db6b81cd9ec814928662b696` | 10623511 | ✅ |

| 2026-11-23 | **Batch 4** submitted: inbox up to #28 (1 entry, Hilltop's v3 leaf). State root unchanged (`0ee9c485…e2a2`): report posts carry no transfers, so execution skips them, but the batch commits to them by data hash `b1c12276…9b2f` | `DFE634FF09BA63E3D55221EB5FC8E96FDA6968FFC7A27AA69BB9BF2BB551E7CF` | 10623591 | ✅ code 0 |
| 2026-11-23 | Batch 4 **finalised** after the 1-hour challenge window. Settlement receipt `rollup/receipts/batch-4.json` VALID (all six checks); receipts for batches 0–4 re-verified VALID against live chain state | read-only | — | ✅ |

The leaf PayoutGateV3 paid against (#28) is in a finalised batch. The contract can't read rollup state itself, so this inclusion check is done off-chain by the watchtower and the receipt.

## Settlement exit over IBC, and keyless verification (1 Dec)

A payout the chain approved can leave QoreChain to wherever the station banks. The operator sent Hilltop's paid Nov 3 day (paid by PayoutGateV3, tx `0x5cbc9efc…`) to Osmosis testnet over QoreChain's IBC transfer channel. The transfer is hybrid-signed (secp256k1 + ML-DSA-87). The receiver is the operator's own `osmo1` address (same mnemonic), standing in for the station's account on Osmosis in this demo.

| Date (UTC) | Step | Tx hash | Result |
|---|---|---|---|
| 2026-12-01 | IBC transfer, 0.1 QOR, `channel-1` (qorechain-diana) → `channel-11870` (osmo-test-5), packet 25, receiver `osmo1n93a8mz6vdjhre7f8ehs2fdugxvqjpcuzwj5pr` | `2A04FBAF9007382C8605425BAF2D1F439237EBAB80896820C093E92CD821CEC9` | ✅ delivered and acknowledged in 16 s; balance on Osmosis 100000 `ibc/70F00E86F817…` |
| 2026-12-01 | Same transfer run a second time, packet 26 | `11F31DAFE223672AE1D13983695EA20D2BB74A910DA9B75EB0E98463001BF1D6` | ✅ delivered in 16 s; balance 200000 `ibc/70F00E86F817…` |

Relaying was done by a relayer already serving `channel-1`, not by us. The run log is in `rollup/state/ibc-exits.json`.

**Keyless verification (`npm run verify`, 1 Dec):** all 17 checks passed, re-read from qorechain-diana with no keys:
- 5 batches finalised, each settlement receipt 6/6;
- 11/11 report-leaf signatures valid, verified with `@qorechain/pqc`;
- PayoutGateV3 paid HLT-AKR-01 Nov 3 against the report in rollup leaf #28;
- all 6 recorded paid and refused claims match their on-chain outcome;
- the dashboard snapshot is unchanged and signed by the operator with QoreSign (hybrid), checked against the chain's registered ML-DSA-87 key.

import "dotenv/config";
import { createHash } from "node:crypto";
import { StargateClient } from "@cosmjs/stargate";
import { DirectSecp256k1HdWallet, type OfflineDirectSigner } from "@cosmjs/proto-signing";
import { pqcKeypairFromEnv } from "@qorechain/rdk";
import { ibc, ibcTimeoutTimestamp, qorechainRegistry, signAndBroadcastHybrid } from "@qorechain/sdk";
import { getClient } from "./client.js";
import { getSigner } from "./signer.js";
import { exists, readJson, writeFile } from "./lib/files.js";

// Settlement exit over IBC: send a station's paid-out day from QoreChain to the
// Osmosis testnet (osmo-test-5) through QoreChain's IBC transfer channel, signed
// hybrid (secp256k1 + ML-DSA-87). Shows that a payout the chain approved can
// leave QoreChain to wherever the station banks.
//
//   npm run ibc-exit                       0.1 QOR for HLT-AKR-01 2026-11-03 (paid by PayoutGateV3)
//   npm run ibc-exit -- --amount 100000    amount in uqor
//
// The receiver is the operator's own osmo1 address (same mnemonic), standing in
// for the station's account on Osmosis in this demo. The script waits for the
// packet to be acknowledged, then checks the IBC balance on Osmosis.

const SRC_CHANNEL = "channel-1"; // qorechain-diana → osmo-test-5
const DST_CHANNEL = "channel-11870"; // the same channel on the Osmosis side
const OSMO_LCD = "https://lcd.testnet.osmosis.zone";
const QORE_REST = process.env.QORE_REST_URL ?? "https://api-testnet.qore.host";
const QORE_RPC = process.env.QORE_RPC_URL ?? "https://rpc-testnet.qore.host";
const LOG = "state/ibc-exits.json";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function getJson(url: string): Promise<any> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

async function main(): Promise<void> {
  const mnemonic = process.env.QORE_MNEMONIC;
  if (!mnemonic) throw new Error("QORE_MNEMONIC is not set (rollup/.env)");
  const amountArg = process.argv.indexOf("--amount");
  const amount = amountArg > 0 ? process.argv[amountArg + 1] : "100000"; // 0.1 QOR

  const client = getClient();
  const chainId = client.network.chainId;

  // The channel must be open and point at Osmosis testnet before anything is sent.
  const cs = await getJson(`${QORE_REST}/ibc/core/channel/v1/channels/${SRC_CHANNEL}/ports/transfer/client_state`);
  const counterparty = cs?.identified_client_state?.client_state?.chain_id;
  if (counterparty !== "osmo-test-5") throw new Error(`${SRC_CHANNEL} points at ${counterparty}, not osmo-test-5. Not sending.`);
  const pending = await getJson(`${QORE_REST}/ibc/core/channel/v1/channels/${SRC_CHANNEL}/ports/transfer/packet_commitments`);
  console.log(`${SRC_CHANNEL} → osmo-test-5 (${DST_CHANNEL}), open; ${pending.pagination?.total ?? 0} packets already pending`);

  const signer = (await getSigner()) as OfflineDirectSigner;
  const [{ address: sender }] = await signer.getAccounts();
  const pqc = await pqcKeypairFromEnv(client, sender);
  if (!pqc?.registered) throw new Error(`No registered ML-DSA-87 key for ${sender}`);
  const [{ address: receiver }] = await (await DirectSecp256k1HdWallet.fromMnemonic(mnemonic, { prefix: "osmo" })).getAccounts();
  const ibcDenom = "ibc/" + createHash("sha256").update(`transfer/${DST_CHANNEL}/uqor`).digest("hex").toUpperCase();
  const balanceOf = async () => {
    const b = await getJson(`${OSMO_LCD}/cosmos/bank/v1beta1/balances/${receiver}/by_denom?denom=${encodeURIComponent(ibcDenom)}`).catch(() => null);
    return BigInt(b?.balance?.amount ?? "0");
  };
  const before = await balanceOf();

  const memo = "LedgerPump settlement exit: HLT-AKR-01 2026-11-03, paid by PayoutGateV3 tx 0x5cbc9efc… (synthetic demo)";
  const message = ibc.transfer({
    sourcePort: "transfer",
    sourceChannel: SRC_CHANNEL,
    token: { denom: "uqor", amount },
    sender,
    receiver,
    timeoutTimestamp: ibcTimeoutTimestamp(30 * 60), // 30 minutes
    memo,
  });

  const transport = await StargateClient.connect(QORE_RPC);
  const { accountNumber, sequence } = await transport.getSequence(sender);
  console.log(`Sending ${Number(amount) / 1e6} QOR ${sender} → ${receiver} on osmo-test-5 (hybrid-signed)…`);
  const res = await signAndBroadcastHybrid({
    registry: qorechainRegistry(),
    signer,
    pqcKeypair: pqc.keypair,
    messages: [message],
    fee: { amount: [{ denom: "uqor", amount: "80000" }], gas: "400000" },
    memo,
    chainId,
    accountNumber,
    sequence,
    transport: transport as never,
    rest: QORE_REST,
  });
  if (res.code !== 0) throw new Error(`IBC transfer failed: code ${res.code}`);
  console.log(`Sent: ${res.transactionHash}`);

  // Find our packet sequence, then wait for the relayer to deliver and acknowledge it.
  const tx = await getJson(`${QORE_REST}/cosmos/tx/v1beta1/txs/${res.transactionHash}`).catch(() => null);
  const ev = (tx?.tx_response?.events ?? []).find((e: any) => e.type === "send_packet");
  const packetSeq = ev?.attributes?.find((a: any) => a.key === "packet_sequence")?.value;
  console.log(`Packet sequence ${packetSeq ?? "?"}. Waiting for the relayer (up to 15 minutes)…`);

  const started = Date.now();
  let delivered = false;
  while (Date.now() - started < 15 * 60_000) {
    await sleep(15_000);
    const after = await balanceOf();
    if (after > before) {
      delivered = true;
      console.log(`DELIVERED in ${Math.round((Date.now() - started) / 1000)} s: ${receiver} now holds ${after} ${ibcDenom.slice(0, 16)}… on osmo-test-5`);
      break;
    }
    process.stdout.write(".");
  }
  if (!delivered) {
    console.log(`\nNot delivered within 15 minutes: no relayer carried the packet. It refunds after the 30-minute timeout once a relayer submits the timeout; nothing else is affected.`);
  }

  const log = exists(LOG) ? readJson<any[]>(LOG) : [];
  log.push({ tx: res.transactionHash, packetSequence: packetSeq ?? null, sender, receiver, amountUqor: amount, srcChannel: SRC_CHANNEL, dstChain: "osmo-test-5", dstChannel: DST_CHANNEL, ibcDenom, delivered, at: new Date().toISOString() });
  writeFile(LOG, JSON.stringify(log, null, 2));
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });

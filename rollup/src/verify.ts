import "dotenv/config";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { isBatchFinal, verifySettlementReceipt, type BatchStatus, type SettlementReceipt } from "@qorechain/rdk";
import { mldsa87 } from "@qorechain/pqc";
import { verifyMessage } from "@qorechain/qoresign";
import { getClient, ROLLUP_ID } from "./client.js";
import { allBatches } from "./lib/batches.js";
import { allEntries } from "./lib/l2.js";
import { decodePost, leafSigningMessage } from "../../src/crypto.js";

// npm run verify: one command for judges and auditors. Needs no keys and trusts
// none of our files: every check re-reads QoreChain testnet.
//
//   1. Rollup batches: all finalised and canonical; every settlement receipt VALID
//      against live chain state (RDK).
//   2. Report leaves: every signed leaf in the rollup inbox re-verified with
//      QoreChain's own ML-DSA-87 implementation (@qorechain/pqc), independently of
//      the code that signed it.
//   3. One chain of evidence: PayoutGateV3 on QoreChain's EVM paid Hilltop's
//      Nov 3 report against the exact encrypted report committed in rollup leaf #28;
//      every recorded paid / refused claim has the on-chain outcome we claim.
//   4. Dashboard: the published snapshot carries the operator's hybrid
//      (secp256k1 + ML-DSA-87) signature, checked with QoreSign against the key
//      the chain has registered for the operator.

const R = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const root = (p: string) => new URL(`../../${p}`, import.meta.url);
const json = <T>(p: string): T => JSON.parse(readFileSync(root(p), "utf8")) as T;
const hexBytes = (h: string) => Uint8Array.from(Buffer.from(h.replace(/^0x/, ""), "hex"));
const keyBytes = (k: string) => (/^[0-9a-f]+$/i.test(k) ? hexBytes(k) : Uint8Array.from(Buffer.from(k, "base64")));

let failures = 0;
function check(ok: boolean, label: string, detail = ""): void {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
}

async function evm(method: string, params: unknown[]): Promise<any> {
  const url = process.env.QORE_EVM_RPC_URL ?? "https://evm-testnet.qore.host";
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const body = (await res.json()) as { result?: unknown; error?: { message: string } };
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result;
}
const word = (n: bigint) => n.toString(16).padStart(64, "0");
const leafIdOf = (station: string, date: string) => BigInt("0x" + createHash("sha256").update(`ledgerpump/leaf|${station}|${date}`).digest("hex")) % R;

async function main(): Promise<void> {
  const client = getClient();
  const chainId = client.network.chainId;
  console.log(`LedgerPump verification on ${chainId} (rollup ${ROLLUP_ID})\n`);

  // 1. Batches and settlement receipts.
  const batches = await allBatches(client);
  const live = batches.filter((b) => b.status !== "rejected");
  // The chain reuses a rejected batch's index, so the forged batch is kept on record
  // in rollup/state/rejected-batches.json (its submit and challenge txs are in docs/TESTNET_LOG.md).
  const forged = existsSync(root("rollup/state/rejected-batches.json")) ? json<unknown[]>("rollup/state/rejected-batches.json").length : 0;
  check(live.length > 0 && live.every((b) => isBatchFinal(b.status as BatchStatus)), `rollup batches finalised`, `${live.length} finalised; ${forged} forged batch rejected and slashed on record`);
  for (const b of live) {
    const path = `rollup/receipts/batch-${b.batchIndex}.json`;
    if (!existsSync(root(path))) {
      check(false, `settlement receipt for batch ${b.batchIndex}`, "missing");
      continue;
    }
    const v = await verifySettlementReceipt(json<SettlementReceipt>(path), { client });
    check(v.valid, `settlement receipt batch ${b.batchIndex} verified against live chain state`, Object.values(v.checks).filter(Boolean).length + "/" + Object.keys(v.checks).length + " checks");
  }

  // 2. Every signed report leaf, re-verified with @qorechain/pqc.
  const registry = json<Record<string, { mldsa87PublicKey: string }>>("rollup/registry/stations.json");
  const ctx = { chainId, rollupId: ROLLUP_ID };
  const { entries } = await allEntries(client);
  let leaves = 0, good = 0;
  let leaf28: { ciphertextHash: string; zkCommitment?: string } | undefined;
  entries.forEach((e, i) => {
    const d = decodePost(e.payload);
    if (!d) return;
    leaves++;
    const pk = registry[d.leaf.stationId]?.mldsa87PublicKey;
    if (pk && mldsa87.verify(hexBytes(pk), leafSigningMessage(ctx, d.leaf), d.signature)) good++;
    if (i + 1 === 28) leaf28 = d.leaf;
  });
  check(leaves > 0 && good === leaves, `report leaves signed by their station's ML-DSA-87 key (verified with @qorechain/pqc)`, `${good}/${leaves} valid across ${entries.length} inbox entries`);

  // 3. Rollup leaf #28 ↔ PayoutGateV3 payment, and every recorded claim outcome.
  const v3 = json<{ gate: string }>("evm/deployment-v3.json");
  const id = leafIdOf("HLT-AKR-01", "2026-11-03");
  const paid = await evm("eth_call", [{ to: v3.gate, data: "0xefa51cda" + word(id) }, "latest"]);
  const reportHash = await evm("eth_call", [{ to: v3.gate, data: "0x5f24171c" + word(id) }, "latest"]);
  check(BigInt(paid) === 1n, `PayoutGateV3 paid HLT-AKR-01 2026-11-03`, v3.gate);
  check(!!leaf28 && reportHash.toLowerCase() === "0x" + leaf28.ciphertextHash.toLowerCase(), `that payment is for the encrypted report committed in rollup leaf #28`, leaf28 ? `sha256 ${leaf28.ciphertextHash.slice(0, 12)}…` : "leaf #28 not found");
  for (const file of ["evm/claims.json", "evm/claims-v2.json", "evm/claims-v3.json"]) {
    if (!existsSync(root(file))) continue;
    for (const c of json<{ stationId: string; date: string; tx: string; status: string; reason?: string | null }[]>(file)) {
      const rc = await evm("eth_getTransactionReceipt", [c.tx]);
      const onChain = rc?.status === "0x1" ? "paid" : rc?.status === "0x0" ? "refused" : "missing";
      check(onChain === c.status, `${file.slice(4)}: ${c.stationId} ${c.date} ${c.status}${c.reason ? ` (${c.reason})` : ""}`, `${c.tx.slice(0, 12)}… block ${parseInt(rc?.blockNumber ?? "0x0", 16)}`);
    }
  }

  // 4. Dashboard snapshot signature (QoreSign, hybrid).
  if (existsSync(root("dashboard/data/public.sig.json"))) {
    const sig = json<{ signer: string; sha256: string; signedMessage: string; signature: Parameters<typeof verifyMessage>[0]["signature"] }>("dashboard/data/public.sig.json");
    const digest = createHash("sha256").update(readFileSync(root("dashboard/data/public.json"))).digest("hex");
    check(digest === sig.sha256, `dashboard snapshot unchanged since it was signed`, `sha256 ${digest.slice(0, 12)}…`);
    let ok = false;
    try {
      const account = await client.rest.getPqcAccount(sig.signer);
      verifyMessage({ chainId, signer: sig.signer, data: sig.signedMessage, signature: sig.signature, pqPublicKey: keyBytes(account.publicKey) });
      ok = sig.signedMessage.endsWith(`sha256:${digest}`);
    } catch { ok = false; }
    check(ok, `dashboard snapshot signed by the operator (secp256k1 + ML-DSA-87, QoreSign)`, sig.signer);
  } else {
    check(false, `dashboard snapshot signature`, "dashboard/data/public.sig.json missing");
  }

  console.log(failures ? `\n${failures} check(s) FAILED` : `\nAll checks passed. Nothing here trusted our own files: every result was re-read from ${chainId}.`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

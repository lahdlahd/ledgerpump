import "dotenv/config";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pqcKeypairFromEnv } from "@qorechain/rdk";
import { addressFromPublicKey, deriveClassicalKey, signMessage, verifyMessage } from "@qorechain/qoresign";
import { getClient } from "./client.js";

// Sign the public dashboard snapshot with the operator's hybrid key (secp256k1 +
// ML-DSA-87) using QoreChain's QoreSign kit, so anyone can check the dashboard's
// numbers came from the rollup operator and weren't edited after publishing.
//
//   npm run sign-snapshot        (after npm run snapshot)
//
// Writes dashboard/data/public.sig.json. `npm run verify` checks it against the
// ML-DSA-87 key the chain has registered for the operator.

const SNAPSHOT = new URL("../../dashboard/data/public.json", import.meta.url);
const SIGNATURE = new URL("../../dashboard/data/public.sig.json", import.meta.url);

async function main(): Promise<void> {
  const mnemonic = process.env.QORE_MNEMONIC;
  if (!mnemonic) throw new Error("QORE_MNEMONIC is not set (rollup/.env)");
  const client = getClient();
  const chainId = client.network.chainId;

  const classicalKey = deriveClassicalKey({ mnemonic });
  const signer = addressFromPublicKey(classicalKey.publicKey, "secp256k1").bech32;
  const resolved = await pqcKeypairFromEnv(client, signer);
  if (!resolved?.registered) throw new Error(`No ML-DSA-87 key registered on chain for ${signer}`);

  const bytes = readFileSync(SNAPSHOT);
  const digest = createHash("sha256").update(bytes).digest("hex");
  const data = `ledgerpump/snapshot/v1|${chainId}|sha256:${digest}`;
  const signature = signMessage({ chainId, signer, data, classicalKey, pqKey: resolved.keypair });

  // Check our own signature against the key the chain holds before publishing it.
  const account = await client.rest.getPqcAccount(signer);
  const pk = account.publicKey;
  const pqPublicKey = /^[0-9a-f]+$/i.test(pk) ? Uint8Array.from(Buffer.from(pk, "hex")) : Uint8Array.from(Buffer.from(pk, "base64"));
  verifyMessage({ chainId, signer, data, signature, pqPublicKey });

  writeFileSync(SIGNATURE, JSON.stringify({ v: 1, chainId, signer, file: "public.json", sha256: digest, signedMessage: data, signature, signedAt: new Date().toISOString() }, null, 2) + "\n");
  console.log(`Snapshot signed by ${signer} (secp256k1 + ML-DSA-87, QoreSign)`);
  console.log(`  public.json SHA-256 ${digest}`);
  console.log(`  verified against the chain's registered ML-DSA-87 key → dashboard/data/public.sig.json`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

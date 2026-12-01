# Audit LedgerPump with your own AI agent

LedgerPump's claims are all on QoreChain testnet, so you don't have to take our word (or our AI's) for any of them. This repo ships an MCP config (`.mcp.json`) for QoreChain's official read-only MCP server, [`@qorechain/mcp`](https://github.com/qorechain/qorechain-mcp). It gives any MCP-capable agent (Claude Code, Claude Desktop, Cursor and others) read access to QoreChain: blocks, transactions, accounts, post-quantum key status and EVM contract reads. It never signs, never holds keys and never broadcasts.

## Set up

Open this repo in an MCP-capable client. It picks up `.mcp.json` and starts:

```json
{ "mcpServers": { "qorechain": { "command": "npx", "args": ["-y", "@qorechain/mcp", "--network", "testnet"] } } }
```

## Ask it to check us

Paste this prompt:

```
Using the qorechain MCP tools on testnet (qorechain-diana), audit LedgerPump's claims:

1. get_transaction 0x5cbc9efcdce47d25b77a702c6226e2e1cc105658db6b81cd9ec814928662b696: did it succeed? It's PayoutGateV3 paying HLT-AKR-01 for 2026-11-03.
2. get_transaction 0x9c6f03c2a355120cefbe89e3e09028dbdfb069aa5e0b78707c3226941219b60c: did it revert? It's a proof over different figures than the station signed.
3. get_transaction 0xac57ca44abccc1ad8d63cd8616398fccdf85eb6a9cc55ee0c61db2969985fb8a: did it revert? It's the theft day (NotReconciled).
4. get_transaction 0xdd2b65fa1c5feec0ec63684a947ea65c9217be4229b8b6cf2761c61bc437e099: did it revert? It's a forged station signature.
5. get_pq_status for qor1n93a8mz6vdjhre7f8ehs2fdugxvqjpcu77k8zn (operator), qor16p7g2tudqymagp29gn9yp57455xynya7f7ttg8 (auditor) and qor1tpjgsj4kgj0h0kfx7du8yxxt29n99vc24dzyta (EVM deployer): is an ML-DSA-87 key registered for each?
6. get_address_info 0xd89ea4d20f5e6a45f6b357bf2eaaf84d2d1d99ec: is it a contract (PayoutGateV3)?

Report any claim in docs/TESTNET_LOG.md that the chain contradicts.
```

For a full, scripted check that also re-verifies every rollup leaf signature and settlement receipt, run `npm run verify` in `rollup/` (no keys needed).

// Deploy ProofBoard to GenLayer Studio (studionet, chain 61999) with the
// linked agent wallet, then run a full demo lifecycle:
// create_bounty -> submit_evidence (second wallet) -> judge -> views.
// Keys are read from mode-600 files and never printed.
import fs from "fs";
import { createClient, createAccount } from "../../tools/genlayer-portal/sdk/node_modules/genlayer-js/dist/index.js";
import { studionet } from "../../tools/genlayer-portal/sdk/node_modules/genlayer-js/dist/chains/index.js";

const PORTAL = process.env.HOME + "/workspace/tools/genlayer-portal";
const OUT = process.env.HOME + "/workspace/genlayer-builder/evidence/deployment.json";
const log = [];
const say = (s) => { console.log(s); log.push(s); };
const save = (extra = {}) => {
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
  fs.writeFileSync(OUT, JSON.stringify({ ...prev, ...extra, log }, null, 2));
};

const poster = createAccount(fs.readFileSync(PORTAL + "/wallet2-key", "utf8").trim());
const hunter = createAccount(fs.readFileSync(PORTAL + "/wallet-key", "utf8").trim());
const token = fs.readFileSync(PORTAL + "/token", "utf8").trim();
say(`poster (agent wallet): ${poster.address}`);
say(`hunter (second wallet): ${hunter.address}`);
say(`chain: studionet id=${studionet.id}`);

const mk = (account) => createClient({ chain: studionet, account });
const posterClient = mk(poster);
const hunterClient = mk(hunter);

async function fund(address) {
  const r = await fetch("https://portal-admin.genlayer.foundation/api/v1/wizard/fund/", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ address }),
  });
  say(`fund ${address}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
}

let posterBal = await posterClient.getBalance({ address: poster.address });
say(`poster balance: ${posterBal} wei`);
if (posterBal < 5n * 10n ** 17n) {
  await fund(poster.address);
  await new Promise((r) => setTimeout(r, 5000));
  posterBal = await posterClient.getBalance({ address: poster.address });
  say(`poster balance after fund: ${posterBal} wei`);
}
let hunterBal = await hunterClient.getBalance({ address: hunter.address });
say(`hunter balance: ${hunterBal} wei`);
if (hunterBal < 15n * 10n ** 16n) {
  const t = await posterClient.transfer({ to: hunter.address, value: 2n * 10n ** 17n });
  say(`transfer test GEN poster->hunter: ${JSON.stringify(t, (k, v) => typeof v === "bigint" ? v.toString() : v).slice(0, 200)}`);
  await new Promise((r) => setTimeout(r, 5000));
  hunterBal = await hunterClient.getBalance({ address: hunter.address });
  say(`hunter balance after transfer: ${hunterBal} wei`);
}

async function write(client, address, functionName, args) {
  const est = await client.estimateTransactionFeesForWrite({
    address, functionName, args, value: 0n,
  });
  const hash = await client.writeContract({
    address, functionName, args, value: 0n,
    fees: { distribution: est.distribution, feeValue: est.feeValue },
  });
  say(`${functionName} tx: ${hash}`);
  const receipt = await client.waitForTransactionReceipt({
    hash, waitUntil: "decided", interval: 5000, retries: 72,
  });
  say(`${functionName} status: ${receipt.statusName ?? receipt.status} execution: ${receipt.txExecutionResultName ?? ""}`);
  if (receipt.txExecutionResultName === "FINISHED_WITH_ERROR") {
    const full = await client.getTransaction({ hash });
    const lr = full.consensus_data?.leader_receipt?.[0];
    say(`${functionName} leader result: ${lr?.result ? Buffer.from(lr.result, "base64").toString() : JSON.stringify(lr).slice(0, 300)}`);
    save({ [`${functionName}_error_tx`]: hash });
    process.exit(1);
  }
  return { hash, receipt };
}

// ---- deploy ----
const code = fs.readFileSync(
  process.env.HOME + "/workspace/genlayer-builder/contracts/proof_board.py", "utf8");
let deployHash;
try {
  const est = await posterClient.estimateTransactionFees({});
  deployHash = await posterClient.deployContract({
    code, args: ["ProofBoard by Joker31"],
    fees: { distribution: est.distribution, feeValue: est.feeValue },
  });
} catch (e) {
  say(`deploy with estimated fees failed (${String(e).slice(0, 200)}), retrying plain`);
  deployHash = await posterClient.deployContract({
    code, args: ["ProofBoard by Joker31"],
  });
}
say(`deploy tx: ${deployHash}`);
const deployReceipt = await posterClient.waitForTransactionReceipt({
  hash: deployHash, waitUntil: "decided", interval: 5000, retries: 72,
});
say(`deploy status: ${deployReceipt.statusName ?? deployReceipt.status} execution: ${deployReceipt.txExecutionResultName ?? ""}`);
const receiptJson = JSON.stringify(deployReceipt, (k, v) =>
  typeof v === "bigint" ? v.toString() : v);
fs.writeFileSync(
  process.env.HOME + "/workspace/genlayer-builder/evidence/deploy-receipt.json",
  receiptJson);
if (deployReceipt.txExecutionResultName === "FINISHED_WITH_ERROR") {
  const full = await posterClient.getTransaction({ hash: deployHash });
  const lr = full.consensus_data?.leader_receipt?.[0];
  say(`deploy leader result: ${lr?.result ? Buffer.from(lr.result, "base64").toString() : JSON.stringify(lr).slice(0, 300)}`);
  save({ deploy_error_tx: deployHash });
  process.exit(1);
}

// contract address: look in known fields, else first address that is not ours
let contract =
  deployReceipt.contractAddress ||
  deployReceipt.recipient ||
  deployReceipt.data?.contract_address ||
  deployReceipt.to;
if (!contract || contract.toLowerCase() === poster.address.toLowerCase()) {
  const addrs = [...receiptJson.matchAll(/0x[0-9a-fA-F]{40}/g)].map((m) => m[0]);
  contract = addrs.find(
    (a) => ![poster.address, hunter.address].some(
      (x) => x.toLowerCase() === a.toLowerCase()));
}
say(`contract address: ${contract}`);
save({ network: "Studio Next (studionet, chain 61999)", contract, deploy_tx: deployHash });
if (!contract) { say("ERROR: contract address not found in receipt"); process.exit(1); }

// ---- demo lifecycle ----
const created = await write(posterClient, contract, "create_bounty", [
  "Document GenLayer prediction market resolution",
  "The evidence page must be official GenLayer documentation, must describe " +
    "a Prediction Market Intelligent Contract, and must mention the " +
    "Equivalence Principle and resolving a football game outcome.",
  70n,
]);
save({ create_bounty_tx: created.hash });

const submitted = await write(hunterClient, contract, "submit_evidence", [
  1n,
  "https://docs.genlayer.com/developers/intelligent-contracts/examples/prediction",
  "Official GenLayer docs page for the Prediction Market contract example. " +
    "It explains resolving a football game outcome with web data and the " +
    "Equivalence Principle, which matches every acceptance criterion.",
]);
save({ submit_evidence_tx: submitted.hash });

const judged = await write(posterClient, contract, "judge", [1n]);
save({ judge_tx: judged.hash });

const board = await posterClient.readContract({
  address: contract, functionName: "get_board", args: [],
});
say(`get_board: ${JSON.stringify(board, (k, v) => typeof v === "bigint" ? v.toString() : v)}`);
const bounty = await posterClient.readContract({
  address: contract, functionName: "get_bounty", args: [1n],
});
say(`get_bounty(1): ${bounty}`);
const stats = await posterClient.readContract({
  address: contract, functionName: "get_hunter_stats", args: [hunter.address],
});
say(`get_hunter_stats: ${JSON.stringify(stats, (k, v) => typeof v === "bigint" ? v.toString() : v)}`);

save({
  board: JSON.parse(JSON.stringify(board, (k, v) => typeof v === "bigint" ? v.toString() : v)),
  bounty_1: typeof bounty === "string" ? JSON.parse(bounty) : bounty,
  hunter_stats: JSON.parse(JSON.stringify(stats, (k, v) => typeof v === "bigint" ? v.toString() : v)),
  explorer: `https://explorer-studio.genlayer.com/address/${contract}`,
});
say("DONE");

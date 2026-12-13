// Deploy threshold-bound ProofBoard to StudioNet (chain 61999) and run a
// live judge demo. Poster = hot wallet, hunter = GenLayer wallet.
// Keys read from mode-600 files, never printed.
import fs from "fs";
import { createClient, createAccount } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

const HOME = process.env.HOME;
const REPO = HOME + "/workspace/proofboard";
const OUT = REPO + "/evidence/deployment-v2.json";
const log = [];
const say = (s) => { console.log(s); log.push(s); };
const save = (extra = {}) => {
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
  fs.writeFileSync(OUT, JSON.stringify({ ...prev, ...extra, log }, null, 2));
};

const hot = JSON.parse(fs.readFileSync(HOME + "/.secrets/hot-wallet.json", "utf8"));
const glw = JSON.parse(fs.readFileSync(HOME + "/.secrets/wallet-genlayer.json", "utf8"));
const poster = createAccount(hot.privateKey.startsWith("0x") ? hot.privateKey : "0x" + hot.privateKey);
const hunter = createAccount(glw.privateKey.startsWith("0x") ? glw.privateKey : "0x" + glw.privateKey);
say(`poster (hot wallet): ${poster.address}`);
say(`hunter (genlayer wallet): ${hunter.address}`);
say(`chain: studionet id=${studionet.id}`);

const mk = (account) => createClient({ chain: studionet, account });
const posterClient = mk(poster);
const hunterClient = mk(hunter);

const envTxt = fs.readFileSync(HOME + "/.secrets/genlayer-portal.env", "utf8");
const token = envTxt.match(/GENLAYER_PORTAL_API_KEY=(.+)/)[1].trim();
async function fund(address) {
  const r = await fetch("https://portal-admin.genlayer.foundation/api/v1/wizard/fund/", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ address }),
  });
  say(`fund ${address}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
}
async function ensureBalance(client, address, minWei) {
  let bal = await client.getBalance({ address });
  say(`balance ${address}: ${bal} wei`);
  if (bal < minWei) {
    await fund(address);
    await new Promise((r) => setTimeout(r, 6000));
    bal = await client.getBalance({ address });
    say(`balance after fund ${address}: ${bal} wei`);
  }
  return bal;
}
await ensureBalance(posterClient, poster.address, 5n * 10n ** 17n);
await ensureBalance(hunterClient, hunter.address, 15n * 10n ** 16n);

async function write(client, address, functionName, args) {
  let hash;
  try {
    const est = await client.estimateTransactionFeesForWrite({ address, functionName, args, value: 0n });
    hash = await client.writeContract({
      address, functionName, args, value: 0n,
      fees: { distribution: est.distribution, feeValue: est.feeValue },
    });
  } catch (e) {
    say(`${functionName} with estimated fees failed (${String(e).slice(0, 160)}), retrying plain`);
    hash = await client.writeContract({ address, functionName, args, value: 0n });
  }
  say(`${functionName} tx: ${hash}`);
  const receipt = await client.waitForTransactionReceipt({ hash, waitUntil: "decided", interval: 5000, retries: 96 });
  say(`${functionName} status: ${receipt.statusName ?? receipt.status} execution: ${receipt.txExecutionResultName ?? ""}`);
  if (receipt.txExecutionResultName === "FINISHED_WITH_ERROR") {
    const full = await client.getTransaction({ hash });
    const lr = full.consensus_data?.leader_receipt?.[0];
    say(`${functionName} leader result: ${lr?.result ? Buffer.from(lr.result, "base64").toString().slice(0, 500) : JSON.stringify(lr).slice(0, 300)}`);
    save({ [`${functionName}_error_tx`]: hash });
    process.exit(1);
  }
  return { hash, receipt };
}

const code = fs.readFileSync(REPO + "/contracts/proof_board.py", "utf8");
let deployHash;
try {
  const est = await posterClient.estimateTransactionFees({});
  deployHash = await posterClient.deployContract({
    code, args: ["ProofBoard by Joker31"],
    fees: { distribution: est.distribution, feeValue: est.feeValue },
  });
} catch (e) {
  say(`deploy with estimated fees failed (${String(e).slice(0, 160)}), retrying plain`);
  deployHash = await posterClient.deployContract({ code, args: ["ProofBoard by Joker31"] });
}
say(`deploy tx: ${deployHash}`);
const deployReceipt = await posterClient.waitForTransactionReceipt({
  hash: deployHash, waitUntil: "decided", interval: 5000, retries: 96,
});
say(`deploy status: ${deployReceipt.statusName ?? deployReceipt.status} execution: ${deployReceipt.txExecutionResultName ?? ""}`);
const receiptJson = JSON.stringify(deployReceipt, (k, v) => (typeof v === "bigint" ? v.toString() : v));
fs.writeFileSync(REPO + "/evidence/deploy-receipt-v2.json", receiptJson);
if (deployReceipt.txExecutionResultName === "FINISHED_WITH_ERROR") {
  save({ deploy_error_tx: deployHash });
  process.exit(1);
}
let contract =
  deployReceipt.contractAddress || deployReceipt.recipient ||
  deployReceipt.data?.contract_address || deployReceipt.to;
if (!contract || contract.toLowerCase() === poster.address.toLowerCase()) {
  const addrs = [...receiptJson.matchAll(/0x[0-9a-fA-F]{40}/g)].map((m) => m[0]);
  contract = addrs.find((a) => ![poster.address, hunter.address].some((x) => x.toLowerCase() === a.toLowerCase()));
}
say(`contract address: ${contract}`);
save({ network: "Studio Next (studionet, chain 61999)", contract, deploy_tx: deployHash, poster: poster.address, hunter: hunter.address });
if (!contract) { say("ERROR: contract address not found"); process.exit(1); }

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

const board = await posterClient.readContract({ address: contract, functionName: "get_board", args: [] });
say(`get_board: ${JSON.stringify(board, (k, v) => (typeof v === "bigint" ? v.toString() : v))}`);
const bounty = await posterClient.readContract({ address: contract, functionName: "get_bounty", args: [1n] });
say(`get_bounty(1): ${bounty}`);
const stats = await posterClient.readContract({ address: contract, functionName: "get_hunter_stats", args: [hunter.address] });
say(`get_hunter_stats: ${JSON.stringify(stats, (k, v) => (typeof v === "bigint" ? v.toString() : v))}`);
save({
  board: JSON.parse(JSON.stringify(board, (k, v) => (typeof v === "bigint" ? v.toString() : v))),
  bounty_1: typeof bounty === "string" ? JSON.parse(bounty) : bounty,
  hunter_stats: JSON.parse(JSON.stringify(stats, (k, v) => (typeof v === "bigint" ? v.toString() : v))),
  explorer: `https://explorer-studio.genlayer.com/address/${contract}`,
});
say("DONE");

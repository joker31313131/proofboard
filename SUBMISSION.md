# Portal submission — copy-paste pack (English)

Category: Builders

Title:
ProofBoard — AI-judged bounty acceptance board (Intelligent Contract, Studio Next)

Description:
ProofBoard is an original Intelligent Contract that turns free-text bounty
acceptance criteria into an on-chain, validator-consensus decision. A poster
opens a bounty with natural-language criteria and a minimum score; a hunter
submits a public evidence URL; `judge` then fetches the evidence page with
gl.nondet.web.render and asks the validators' LLMs (gl.nondet.exec_prompt)
whether every criterion is satisfied. The verdict, score (0-100) and reasoning
are stored on-chain only after Equivalence Principle consensus
(prompt_comparative: verdict must match, scores within 15 points).

Full lifecycle: open -> submitted -> judged -> accepted/rejected, one appeal
with extra evidence for rejected bounties, then archive. Anti-gaming is
enforced by the contract: criteria are immutable, the poster cannot submit to
their own bounty, one submission plus one appeal per bounty, the judge prompt
treats evidence/summary/appeal as untrusted data, and hunter reputation
(submissions, acceptances, total score) accumulates in contract storage.

Deployed and demo-verified on Studio Next (chain 61999):
- Contract: 0x8A8A95635E13b4F619E9dF770C183563C3D3FE4f
- Deploy tx: 0x6e23ac7ecc778909968687d80c9362804ba7d8b57826f36940944acfff938459
- Demo: create_bounty -> submit_evidence (second wallet, official GenLayer
  docs prediction-market page as evidence) -> judge
- On-chain result: status accepted, score 100, verdict true, with the
  validators' reasoning stored in the bounty record.

Link:
https://explorer-studio.genlayer.com/address/0x8A8A95635E13b4F619E9dF770C183563C3D3FE4f
(add the GitHub repo link here once the repo is pushed)

Tx Hash:
0x6e23ac7ecc778909968687d80c9362804ba7d8b57826f36940944acfff938459

Screenshot to attach:
Explorer page of the contract address above (or the judge transaction),
showing the deployed contract on Studio Next.

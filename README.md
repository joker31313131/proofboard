# ProofBoard — AI-Judged Bounty Acceptance Board

An original GenLayer Intelligent Contract that turns free-text bounty
acceptance criteria into an on-chain, validator-consensus decision.

**Live on Studio Next (studionet, chain 61999):**
`0x8A8A95635E13b4F619E9dF770C183563C3D3FE4f`
Explorer: https://explorer-studio.genlayer.com/address/0x8A8A95635E13b4F619E9dF770C183563C3D3FE4f

## Why this needs GenLayer

Acceptance criteria for real bounties are written in natural language
("the page must document X and mention Y"), and the evidence lives on
the live web. A deterministic contract cannot read either. ProofBoard
does both inside a non-deterministic block — `gl.nondet.web.render`
fetches the evidence page, `gl.nondet.exec_prompt` asks the validators'
LLMs to judge it against the criteria — and the verdict is only stored
after validator consensus under the Equivalence Principle
(`gl.eq_principle.prompt_comparative`: verdict must match, scores must
agree within 15 points).

## Lifecycle

```
open ──submit_evidence──▶ submitted ──judge──▶ accepted / rejected
rejected ──appeal (once, extra evidence)──▶ appealed ──judge──▶ accepted / rejected
open / accepted / rejected ──archive──▶ archived
```

Anti-gaming rules enforced on-chain:

- Criteria and minimum score are immutable after `create_bounty`.
- The poster cannot submit evidence to their own bounty.
- Exactly one submission per bounty, plus exactly one appeal.
- The judge prompt treats the evidence page, summary and appeal text as
  untrusted data (prompt-injection guard).
- Hunter reputation — submissions, acceptances, total score — is
  accumulated in contract storage and cannot be edited.

## Methods

Write:

| Method | Who | Purpose |
| --- | --- | --- |
| `create_bounty(title, criteria, min_score)` | anyone | Open a bounty, returns its id |
| `submit_evidence(bounty_id, evidence_url, summary)` | hunter ≠ poster | Submit public evidence |
| `judge(bounty_id)` | anyone | Fetch evidence + LLM verdict under consensus |
| `appeal(bounty_id, extra_evidence_url, argument)` | hunter, once | Appeal a rejection with new evidence |
| `archive(bounty_id)` | poster / owner | Close a finished or untouched bounty |

View: `get_bounty(bounty_id)`, `get_board()`, `get_hunter_stats(address)`.

## Verified demo (13 Dec 2026, Studio Next)

Full lifecycle executed on-chain, all transactions
`FINISHED_WITH_RETURN`:

1. Deploy — tx `0x6e23ac7ecc778909968687d80c9362804ba7d8b57826f36940944acfff938459`
2. `create_bounty` "Document GenLayer prediction market resolution",
   min score 70 — tx `0x787e61517af12da31ce553e16e7d03e4c26df4379a5b7325b2e5b1a0c1edc86d`
3. `submit_evidence` from a second wallet with the official GenLayer
   docs prediction-market page — tx `0xd884affbd8636be6c9b72e1f96f45a26b2363a81316507990e0fd7d6f15ded5d`
4. `judge` — tx `0x2e1e15a7fabad38c92f11ed19702b586820c052b26a0338864175f3d7a6f6e85`

Result stored on-chain: **status `accepted`, score 100, verdict true** —
"The page is an official GenLayer documentation page that describes a
Prediction Market Intelligent Contract, mentions the Equivalence
Principle, and explains resolving a football game outcome."
Hunter stats after judging: submitted 1, accepted 1, score total 100.
Raw evidence: `evidence/deployment.json`.

## Run it yourself

Contract source: `contracts/proof_board.py` (GenVM v0.4.0 runner header).
Deploy + demo script (genlayer-js): `scripts/deploy_and_demo.mjs`.
It expects the deployer/hunter keys in mode-600 files outside this repo
and only ever spends testnet GEN.

## Author

Built for the GenLayer Portal Builder track (Joker31), with an AI agent
doing the engineering and the account owner submitting the contribution.

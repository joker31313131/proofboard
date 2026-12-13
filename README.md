# ProofBoard — AI-Judged Bounty Acceptance Board

An original GenLayer Intelligent Contract that turns free-text bounty
acceptance criteria into an on-chain, validator-consensus decision.

**Live on Studio Next (studionet, chain 61999):**
`0x2c54A34c28b5f07Ce82B0F7E54F442C2Dee7c746`
Explorer: https://explorer-studio.genlayer.com/address/0x2c54A34c28b5f07Ce82B0F7E54F442C2Dee7c746

## Why this needs GenLayer

Acceptance criteria for real bounties are written in natural language
("the page must document X and mention Y"), and the evidence lives on
the live web. A deterministic contract cannot read either. ProofBoard
does both inside a non-deterministic block — `gl.nondet.web.render`
fetches the evidence page, `gl.nondet.exec_prompt` asks the validators'
LLMs to judge it against the criteria — and the verdict is only stored
after threshold-bound validator consensus (custom validator via
`gl.vm.run_nondet`): every validator independently derives
`accepted = verdict and score >= min_score`, and consensus requires an
identical `accepted` decision, identical verdict, the same side of the
`min_score` threshold, and scores within 15 points. At `min_score` 70 a
leader score of 70 and a validator score of 69 can never pass consensus
with opposite outcomes, in either direction — the leader's exact score
cannot flip acceptance.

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

## Verified demo (14 Dec 2026, Studio Next, threshold-bound build)

Full lifecycle executed on-chain, all transactions
`FINISHED_WITH_RETURN`:

1. Deploy — tx `0x8d4fb1f41a5e1799c18aafe990ef798d2909d671b19b468edca859d2017424b0`
2. `create_bounty` "Document GenLayer prediction market resolution",
   min score 70 — tx `0xb7e49349b22c289d2907025d3936946587e24b23f31bc4743086b39d4dd849c9`
3. `submit_evidence` from a second wallet with the official GenLayer
   docs prediction-market page — tx `0xb51ed212aa4d4905ea44972d268ac33cac513530f94640b131543c75ecb546a9`
4. `judge` — tx `0xec28fe986e8ba836c0a51b5a256c50b2cf32b4206919bff371b6d84ce9d7863a`

Result stored on-chain: **status `accepted`, score 100, verdict true,
accepted true** — "The page is official GenLayer documentation titled
'Football Prediction Market' and describes a Prediction Market
Intelligent Contract that resolves a football game outcome using web
data and the Equivalence Principle."
Hunter stats after judging: submitted 1, accepted 1, score total 100.
Raw evidence: `evidence/deployment-v2.json`.

The previous build (`0x8A8A95635E13b4F619E9dF770C183563C3D3FE4f`,
evidence in `evidence/deployment.json`) compared scores with a 15-point
tolerance only; Portal steward feedback pointed out that at
`min_score` 70 a leader 70 vs validator 69 could pass consensus with
opposite outcomes. This build binds the final acceptance decision
across validators, including the threshold, as described above.

## Tests

Direct-mode tests (`tests/direct/test_threshold_consensus.py`, validator
replay) cover the 69-vs-70 boundary at `min_score` 70 in both
directions (no consensus), same-side agreement within tolerance
(accepted and rejected), score gap over 15, verdict mismatch,
verdict-false rejection, poster self-submit ban, and the one-appeal
lifecycle:

```
genvm-lint check contracts/proof_board.py   # lint + validation passed
GENVM_VERSION=v0.6.0-rc14 pytest tests/direct/ -v   # 9 passed
```

## Run it yourself

Contract source: `contracts/proof_board.py` (GenVM v0.4.0 runner header).
Deploy + demo script (genlayer-js): `scripts/deploy_threshold_fix.mjs`
(`scripts/deploy_and_demo.mjs` is the previous build's script).
It expects the deployer/hunter keys in mode-600 files outside this repo
and only ever spends testnet GEN.

## Author

Built for the GenLayer Portal Builder track (Joker31), with an AI agent
doing the engineering and the account owner submitting the contribution.

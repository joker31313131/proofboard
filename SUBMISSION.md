# Portal submission — copy-paste pack (English)

Category: Intelligent Contracts (type 52)

Title:
ProofBoard — AI-judged bounty acceptance board with threshold-bound consensus (Intelligent Contract, Studio Next)

Notes:
ProofBoard is an original Intelligent Contract that turns free-text bounty
acceptance criteria into an on-chain validator-consensus decision. A poster
opens a bounty with natural-language criteria and a minimum score; a hunter
submits a public evidence URL; judge fetches the evidence page
(gl.nondet.web.render) and validators' LLMs (gl.nondet.exec_prompt) check
every criterion.

Resubmission fix for the previous steward feedback: the final acceptance
decision is now bound across validators, including the score threshold.
judge uses a custom deterministic validator (gl.vm.run_nondet) instead of a
score-tolerance-only comparison. Each validator independently reruns the
fetch+LLM evaluation, computes accepted = verdict AND score >= min_score,
and consensus requires identical accepted, identical verdict, the same side
of the min_score threshold, and scores within 15 points. At min_score 70 a
leader score of 70 and a validator score of 69 can no longer pass consensus
with opposite outcomes, in either direction; the leader's exact score
cannot flip acceptance. Direct tests cover the 69-vs-70 boundary in both
directions plus tolerance, verdict-mismatch, appeal and anti-gaming cases
(tests/direct/, 9 passing, genvm-lint check clean).

Lifecycle: open -> submitted -> judged -> accepted/rejected -> one appeal ->
archive. Anti-gaming: immutable criteria/min_score, poster cannot
self-submit, one submission + one appeal, evidence treated as untrusted
data, hunter reputation in storage.

Deployed and demo-verified on Studio Next (chain 61999):
- Contract: 0x2c54A34c28b5f07Ce82B0F7E54F442C2Dee7c746
- Deploy tx: 0x8d4fb1f41a5e1799c18aafe990ef798d2909d671b19b468edca859d2017424b0
- Judge tx: 0xec28fe986e8ba836c0a51b5a256c50b2cf32b4206919bff371b6d84ce9d7863a
- Demo result: status accepted, score 100, verdict true, accepted true,
  min_score 70, validators' reasoning stored on-chain.

Evidence:
1. GitHub Repository: https://github.com/joker31313131/proofboard
2. GenLayer Explorer Contract:
   https://explorer-studio.genlayer.com/address/0x2c54A34c28b5f07Ce82B0F7E54F442C2Dee7c746

Tx Hash:
0x8d4fb1f41a5e1799c18aafe990ef798d2909d671b19b468edca859d2017424b0

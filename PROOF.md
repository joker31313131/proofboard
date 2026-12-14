# Proof: steward rejection cause and the fix

Everything below is reproducible from this repository.

## 1. What the steward flagged

> "The score comparison allows a 15-point difference, while acceptance used
> the leader's exact score."

The rejected submission pointed at the first deployment,
`0x8A8A95635E13b4F619E9dF770C183563C3D3FE4f` (`evidence/deployment.json`).
Its contract source is frozen in `tests/direct/_fixtures/proof_board_v1.py`
(copied verbatim from `gen_getContractCode`).

`judge()` in that version used:

```python
result = gl.eq_principle.prompt_comparative(
    evaluate,
    "The verdict value must match, and the score values must be "
    "within 15 points of each other",
)
accepted = verdict and score >= bounty["min_score"]
```

Consensus was decided by an NLP comparison over `{score, verdict, reason}`.
Two validators could hold **78** and **70** with a `min_score` of 70, or
**70** and **69** across the threshold: the comparison only enforced
"same verdict + scores within 15", so results that imply **opposite final
outcomes** could still reach consensus. Acceptance was then derived from
the leader's score alone, so a validator computing `rejected` could
count as agreeing to `accepted`.

## 2. The fix

`contracts/proof_board.py` (HEAD, deployed at
`0x2c54A34c28b5f07Ce82B0F7E54F442C2Dee7c746`) derives the decision inside
the nondeterministic block and compares it directly:

```python
return {
    "score": score,
    "verdict": verdict,
    "accepted": verdict and score >= min_score,
    "reason": str(parsed["reason"])[:500],
}

def validator_fn(leaders_res: gl.vm.Result) -> bool:
    if not isinstance(leaders_res, gl.vm.Return):
        return False
    leader = leaders_res.calldata
    own = evaluate()
    if bool(leader["accepted"]) != bool(own["accepted"]):
        return False
    if bool(leader["verdict"]) != bool(own["verdict"]):
        return False
    if (int(leader["score"]) >= min_score) != (int(own["score"]) >= min_score):
        return False
    if abs(int(leader["score"]) - int(own["score"])) > 15:
        return False
    return True

result = gl.vm.run_nondet(evaluate, validator_fn)
```

Four conditions must all hold, so consensus can never straddle the
`min_score` boundary: leader 70 / validator 69 at `min_score` 70 is
rejected in **both** directions.

## 3. Byte-identity of the deployed contract

`gen_getContractCode("0x2c54A34c28b5f07Ce82B0F7E54F442C2Dee7c746")` on
Studio Next decodes to 12 302 bytes:

```
onchain sha256: ad688fc5a1731cb7c86bdb4c3310bcc5c335c1636158dcd5aba362e4da6d97f3
repo    sha256: ad688fc5a1731cb7c86bdb4c3310bcc5c335c1636158dcd5aba362e4da6d97f3
identical: True
```

Deployment transactions (`evidence/deployment-v2.json`, all
`FINISHED_WITH_RETURN`):

- deploy `0x8d4fb1f41a5e1799c18aafe990ef798d2909d671b19b468edca859d2017424b0`
- create_bounty `0xb7e49...`
- submit_evidence `0xb51ed...`
- judge `0xec28fe986e8ba836c0a51b5a256c50b2cf32b4206919bff371b6d84ce9d7863a`

## 4. Executable reproduction

`tests/direct/test_v1_vs_v2_differential.py` drives both contracts through
the same scenario (min_score 70, leader 70 accepted, validator 69):

| test | contract | asserts |
| --- | --- | --- |
| `test_v1_accepts_opposite_outcome_when_comparative_agrees` | v1 (rejected) | validator returns `True` — the bug |
| `test_v2_rejects_the_same_opposite_outcome` | v2 (HEAD) | validator returns `False` |
| `test_v2_agrees_when_outcomes_are_truly_equivalent` | v2 (HEAD) | still reaches consensus at 80 vs 78 |

Run:

```
python -m pytest tests/direct -q
# 12 passed
```

The v1 test passes *because the bug is real*: with the permissive
comparative result mocked, v1 stores `accepted` while the validator's own
evaluation says `rejected`. The v2 test uses identical mocks and the
guard refuses consensus.

## 5. Lint status

`genvm-lint lint contracts/proof_board.py` -> `Lint passed (3 checks)`.

`genvm-lint check` additionally tries SDK-based validation and fails
before reading the contract:

```
Failed to load SDK: "filename 'runners/py-genlayer/kz/ybg95x1gn...z6bz0.tar' not found"
```

This is a path-format defect in genvm-linter 0.11.0, not a contract
error: `genvm_linter/validate/artifacts.py` hardcodes
`f"runners/{runner_type}/{dir}/{suffix}.tar"`, while GenVM bundles ship
those runners as `.zip`
(`runners/py-genlayer/kz/ybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0.zip`
inside both v0.6.0-rc19 and the extracted gltest tree). The same pin is
what `genlayer-test` loads successfully in the tests above.

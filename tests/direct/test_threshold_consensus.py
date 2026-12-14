"""Direct tests for ProofBoard threshold-bound consensus.

The steward case: min_score 70, leader score 70 (accepted) vs validator
score 69 (rejected) must NOT reach consensus, in either direction, even
though the scores are within the 15-point tolerance.
"""

import json

CONTRACT = "contracts/proof_board.py"
EVIDENCE = "https://example.com/evidence-page"


def llm_json(obj) -> str:
    # The raw text the model would return. It is wrapped in a fenced block
    # on purpose: the contract strips fences before json.loads, and keeping
    # the mock a plain string stops the test harness from pre-decoding it
    # into a dict (which exec_prompt in text mode rejects).
    return "```json\n" + json.dumps(obj) + "\n```"


def mock_eval(direct_vm, score, verdict):
    direct_vm.clear_mocks()
    direct_vm.mock_web(
        r".*example\.com/evidence-page.*",
        {"status": 200, "body": "Evidence page describing the finished work in detail."},
    )
    direct_vm.mock_llm(
        r".*strict, impartial bounty reviewer.*",
        llm_json(
            {
                "score": score,
                "verdict": verdict,
                "reason": "The page shows the required work.",
            }
        ),
    )


def setup_bounty(direct_vm, direct_deploy, direct_alice, direct_bob, min_score=70):
    contract = direct_deploy(CONTRACT, "ProofBoard Test")
    direct_vm.sender = direct_alice  # poster
    bounty_id = contract.create_bounty(
        "Document the finished feature",
        "The evidence page must describe the finished feature, name the "
        "Equivalence Principle, and show a working example end to end.",
        min_score,
    )
    direct_vm.sender = direct_bob  # hunter
    contract.submit_evidence(
        bounty_id,
        EVIDENCE,
        "Evidence page describing the finished feature with a working "
        "example and the Equivalence Principle named explicitly.",
    )
    direct_vm.sender = direct_alice
    return contract, bounty_id


def judge_then_validate(
    direct_vm, direct_deploy, direct_alice, direct_bob,
    leader_score, leader_verdict, validator_score, validator_verdict,
):
    contract, bounty_id = setup_bounty(
        direct_vm, direct_deploy, direct_alice, direct_bob
    )
    mock_eval(direct_vm, leader_score, leader_verdict)
    status = contract.judge(bounty_id)
    mock_eval(direct_vm, validator_score, validator_verdict)
    agreed = direct_vm.run_validator()
    return contract, bounty_id, status, agreed


# --- steward boundary: opposite outcomes never reach consensus ---

def test_leader_70_validator_69_min70_no_consensus(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    _, _, status, agreed = judge_then_validate(
        direct_vm, direct_deploy, direct_alice, direct_bob, 70, True, 69, True
    )
    assert status == "accepted"  # leader side alone
    assert agreed is False  # validator must disagree: outcome flips


def test_leader_69_validator_70_min70_no_consensus(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    _, _, status, agreed = judge_then_validate(
        direct_vm, direct_deploy, direct_alice, direct_bob, 69, True, 70, True
    )
    assert status == "rejected"
    assert agreed is False


# --- normal agreement within tolerance, same threshold side ---

def test_leader_70_validator_85_accepted_consensus(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    contract, bounty_id, status, agreed = judge_then_validate(
        direct_vm, direct_deploy, direct_alice, direct_bob, 70, True, 85, True
    )
    assert status == "accepted"
    assert agreed is True
    bounty = json.loads(contract.get_bounty(bounty_id))
    assert bounty["accepted"] is True
    assert bounty["status"] == "accepted"


def test_leader_69_validator_54_rejected_consensus(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    contract, bounty_id, status, agreed = judge_then_validate(
        direct_vm, direct_deploy, direct_alice, direct_bob, 69, True, 54, True
    )
    assert status == "rejected"
    assert agreed is True
    bounty = json.loads(contract.get_bounty(bounty_id))
    assert bounty["accepted"] is False
    assert bounty["status"] == "rejected"


def test_score_gap_over_15_no_consensus(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    _, _, _, agreed = judge_then_validate(
        direct_vm, direct_deploy, direct_alice, direct_bob, 100, True, 84, True
    )
    assert agreed is False


def test_verdict_mismatch_no_consensus(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    _, _, _, agreed = judge_then_validate(
        direct_vm, direct_deploy, direct_alice, direct_bob, 90, True, 90, False
    )
    assert agreed is False


def test_verdict_false_high_score_rejected(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    # accepted = verdict AND score >= min_score: verdict false wins.
    _, _, status, agreed = judge_then_validate(
        direct_vm, direct_deploy, direct_alice, direct_bob, 95, False, 90, False
    )
    assert status == "rejected"
    assert agreed is True


# --- lifecycle guards ---

def test_poster_cannot_submit_own_bounty(
    direct_vm, direct_deploy, direct_alice
):
    contract = direct_deploy(CONTRACT, "ProofBoard Test")
    direct_vm.sender = direct_alice
    bounty_id = contract.create_bounty(
        "Document the finished feature",
        "The evidence page must describe the finished feature, name the "
        "Equivalence Principle, and show a working example end to end.",
        70,
    )
    with direct_vm.expect_revert("poster cannot submit"):
        contract.submit_evidence(
            bounty_id,
            EVIDENCE,
            "Trying to submit evidence to my own bounty, which is banned.",
        )


def test_appeal_once_after_rejection(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    contract, bounty_id = setup_bounty(
        direct_vm, direct_deploy, direct_alice, direct_bob
    )
    mock_eval(direct_vm, 40, False)
    assert contract.judge(bounty_id) == "rejected"
    direct_vm.sender = direct_bob
    assert (
        contract.appeal(
            bounty_id,
            "https://example.com/evidence-page-v2",
            "Extra evidence now covers every criterion that was missing.",
        )
        == "appealed"
    )
    mock_eval(direct_vm, 90, True)
    direct_vm.sender = direct_alice
    assert contract.judge(bounty_id) == "accepted"
    bounty = json.loads(contract.get_bounty(bounty_id))
    assert bounty["appeals"] == 1
    assert bounty["accepted"] is True

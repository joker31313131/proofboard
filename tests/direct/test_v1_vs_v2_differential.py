"""Differential proof: v1 (deployed, rejected) vs v2 (fix) under the
steward's exact case -- min_score 70, leader score 70 accepted, validator
score 69 rejected.

v1 deployed at 0x8A8A95635E13b4F619E9dF770C183563C3D3FE4f used
``eq_principle.prompt_comparative``: it compared verdict equality and a
15-point score tolerance, but never compared the final acceptance decision
or the side of the min_score threshold.  So an NLP comparison could agree
on two results that imply OPPOSITE outcomes.

v2 derives ``accepted`` inside the nondeterministic block and compares it in
``validator_fn``, forbidding consensus across the threshold.

Contract v1 is kept here verbatim (from gen_getContractCode) so the
regression stays pinned even if the deployed address disappears.
"""

import json
import re

V1_CONTRACT = "tests/direct/_fixtures/proof_board_v1.py"
V2_CONTRACT = "contracts/proof_board.py"
EVIDENCE = "https://example.com/evidence-page"


def llm_json(obj) -> str:
    # Plain fenced string: the contract strips fences itself, and keeping the
    # mock a string stops the direct harness from pre-decoding it to a dict.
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


def setup_bounty(direct_vm, direct_deploy, direct_alice, direct_bob, contract_path, min_score=70):
    contract = direct_deploy(contract_path, "ProofBoard Test")
    direct_vm.sender = direct_alice
    bounty_id = contract.create_bounty(
        "Document the finished feature",
        "The evidence page must describe the finished feature, name the "
        "Equivalence Principle, and show a working example end to end.",
        min_score,
    )
    direct_vm.sender = direct_bob
    contract.submit_evidence(
        bounty_id,
        EVIDENCE,
        "Evidence page describing the finished feature with a working "
        "example and the Equivalence Principle named explicitly.",
    )
    direct_vm.sender = direct_alice
    return contract, bounty_id


def _install_comparative_hook(direct_vm, agree: bool):
    """Emulate EqComparative deterministically.

    ``agree`` is the NLP comparison verdict: with agree=True the comparison
    says the two answers are equivalent, which is exactly the permissive
    behaviour that let v1 store opposite outcomes.
    """
    def hook(vm, request):
        if "ExecPromptTemplate" in request:
            tpl = request["ExecPromptTemplate"]
            if tpl.get("template") == "EqComparative":
                # genlayer.nondet._decode_nondet expects {"ok": <result>}.
                return {"ok": agree}
        return None

    direct_vm._gl_call_hook = hook


def test_v1_accepts_opposite_outcome_when_comparative_agrees(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    """BUG REPRO (v1): leader 70 accepted, validator 69 rejected -> stored
    'accepted' even though validator's own computation says rejected."""
    contract, bounty_id = setup_bounty(
        direct_vm, direct_deploy, direct_alice, direct_bob, V1_CONTRACT
    )
    _install_comparative_hook(direct_vm, agree=True)

    mock_eval(direct_vm, 70, True)
    status = contract.judge(bounty_id)
    assert status == "accepted"

    # Validator sees 69 with min_score 70 -> its own outcome is "rejected",
    # but v1's validator_fn returns True (NLP says equivalent) and the
    # leader's stored decision stands.
    mock_eval(direct_vm, 69, True)
    agreed = direct_vm.run_validator()
    assert agreed is True

    bounty = json.loads(contract.get_bounty(bounty_id))
    assert bounty["status"] == "accepted"
    assert bounty["score"] == 70


def test_v2_rejects_the_same_opposite_outcome(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    """FIX (v2): identical inputs never reach consensus."""
    contract, bounty_id = setup_bounty(
        direct_vm, direct_deploy, direct_alice, direct_bob, V2_CONTRACT
    )
    mock_eval(direct_vm, 70, True)
    status = contract.judge(bounty_id)
    assert status == "accepted"

    mock_eval(direct_vm, 69, True)
    agreed = direct_vm.run_validator()
    assert agreed is False


def test_v2_agrees_when_outcomes_are_truly_equivalent(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    """The v2 guard is not 'always disagree': same side of the threshold and
    a small score gap still reach consensus."""
    contract, bounty_id = setup_bounty(
        direct_vm, direct_deploy, direct_alice, direct_bob, V2_CONTRACT
    )
    mock_eval(direct_vm, 80, True)
    contract.judge(bounty_id)
    mock_eval(direct_vm, 78, True)
    assert direct_vm.run_validator() is True

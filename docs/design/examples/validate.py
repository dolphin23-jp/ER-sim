#!/usr/bin/env python3
"""設計見本の構造・時刻・識別子を検証。医学的妥当性は評価しない。"""
import argparse
import json
from copy import deepcopy
from pathlib import Path

from jsonschema import Draft202012Validator, ValidationError

HERE = Path(__file__).resolve().parent
SCHEMA = json.loads((HERE / "case.schema.json").read_text(encoding="utf-8"))
Draft202012Validator.check_schema(SCHEMA)
VALIDATOR = Draft202012Validator(SCHEMA)


def validate(cases):
    seen = set()
    if not cases:
        raise ValueError("症例なし")
    for case in cases:
        VALIDATOR.validate(case)
        identity = case["caseId"], case["episodeId"]
        if identity in seen:
            raise ValueError(f"{identity} の重複")
        seen.add(identity)
        if case["shift"] != cases[0]["shift"]:
            raise ValueError("同一場面内の当直条件が不一致")
        end = case["shift"]["asOfSec"]
        arrival = case["presentation"]["arrivalSec"]
        if arrival > end:
            raise ValueError("来院前の患者を入室済みとしている")
        for obs in case["observations"]:
            source = obs["source"]
            start, report = obs["observedSec"], obs["reportedSec"]
            if not start <= report <= end:
                raise ValueError("観測前の報告、または未公開の結果を含む")
            if source == "過去カルテ":
                if not start < 0 <= arrival <= report:
                    raise ValueError("過去値の時刻が不正")
            elif source == "救急隊":
                if not 0 <= start <= report <= arrival or case["presentation"]["mode"] != "救急搬送":
                    raise ValueError("搬送予告と来院情報が不整合")
            elif start < arrival:
                raise ValueError("来院前に院内で測定")
            if source == "検査室" and "sbp_mmHg" in obs["values"]:
                raise ValueError("検体と観測値の種別が不一致")
        if any(not arrival <= task["requestedSec"] <= end for task in case["tasks"]):
            raise ValueError("依頼時刻が場面外")
        actions = [x["action"] for x in case["hidden"]["findings"]]
        if len(set(actions)) != len(actions):
            raise ValueError("同じ操作に複数の回答")


def test(cases):
    first = next(c for c in cases if c["caseId"] == "ER-001")
    lab = next(n for n, obs in enumerate(first["observations"]) if obs["source"] == "検査室")
    early = first["observations"][lab]["observedSec"] - 1
    late = first["shift"]["asOfSec"] + 1
    failures = [
        ("監修済みへの変更", lambda c: c.update(review="approved")),
        ("未取得の情報が露出", lambda c: c["presentation"].update(findings=[])),
        ("採取より前に報告", lambda c: c["observations"][lab].update(reportedSec=early)),
        ("未報告の結果が露出", lambda c: c["observations"][lab].update(reportedSec=late)),
        ("単位不明", lambda c: c["observations"][lab].update(values={"Cr": 1.84})),
        ("重複する操作", lambda c: c["hidden"]["findings"].append(c["hidden"]["findings"][0])),
        ("同じ診療の重複", None),
    ]
    for label, change in failures:
        copy = deepcopy(first)
        if change:
            change(copy)
        try:
            validate([copy] if change else [first, copy])
        except (ValidationError, ValueError):
            print(f"OK　拒否　{label}")
        else:
            raise AssertionError(f"見逃し　{label}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--test", action="store_true", help="不正な例を拒否することも確認")
    args = parser.parse_args()
    examples = [json.loads(path.read_text(encoding="utf-8")) for path in sorted(HERE.glob("ER-*.json"))]
    validate(examples)
    print("OK　症例　" + "、".join(c["caseId"] for c in examples))
    if args.test:
        test(examples)
